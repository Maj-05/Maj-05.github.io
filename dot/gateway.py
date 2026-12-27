"""Luce Link. Standalone local OneBot gateway. No QQ client injection or auto-login."""
import argparse
import contextlib
from collections import deque
from contextlib import closing, contextmanager
import getpass
import http.client
import json
import logging
import os
from pathlib import Path
import queue
import re
import secrets
import sqlite3
import sys
import threading
import time

from link_rules import intake
from relay import endpoint, site_origin, Offline, Peer, Site, session, validate, QQ_ID, site_capability

HOME = Path.home() / ".luce-link"
LIMIT = 262144
ACTIONS = {"get_login_info", "get_status", "get_msg", "send_private_msg", "send_group_msg"}


def frames(stream):
    parts, size = [], 0
    while True:
        line = stream.readline(LIMIT + 1)
        if not line:
            return
        size += len(line)
        if size > LIMIT:
            raise Offline("frame_limit")
        line = line.rstrip(b"\r\n")
        if not line:
            if parts:
                event = json.loads(b"\n".join(parts).decode("utf-8"))
                if not isinstance(event, dict):
                    raise Offline("invalid_event")
                if event.get("post_type") in ("message", "notice"):
                    yield event
            parts, size = [], 0
        elif line.startswith(b"data:"):
            parts.append(line[5:].lstrip(b" "))


class SocketPeer(Peer):
    def call(self, action, **params):
        if action not in ACTIONS:
            raise Offline("action_unavailable")
        return super().call(action, **params)


class StreamPeer:
    """SnowLuma HTTP SSE, live events only. No credentials in URLs or redirects."""
    online = Peer.online

    def __init__(self, cfg):
        self.port, self.path = cfg["port"], cfg["path"]
        self.headers = {"Authorization": "Bearer " + cfg["token"]}
        self.events = deque()
        self.incoming = queue.Queue(100)
        self.closed = threading.Event()
        self.failure = "stream_closed"

    def pump(self, response):
        try:
            for item in frames(response):
                if self.closed.is_set():
                    break
                self.incoming.put_nowait(item)
        except queue.Full:
            self.failure = "onebot_busy"
        except TimeoutError:
            self.failure = "stream_timeout"
        except Offline as err:
            self.failure = str(err)
        except (ValueError, RecursionError):
            self.failure = "invalid_event"
        except Exception:
            pass
        finally:
            self.closed.set()

    @contextmanager
    def open(self):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=8)
        try:
            conn.request("GET", self.path + "/_events", headers={**self.headers, "Accept": "text/event-stream"})
            sock = conn.sock
            with conn.getresponse() as response:
                if response.status != 200:
                    raise Offline(f"stream_http_{response.status}")
                if response.headers.get_content_type() != "text/event-stream":
                    raise Offline("stream_rejected")
                sock.settimeout(45)
                reader = threading.Thread(target=self.pump, args=(response,), daemon=True)
                reader.start()
                try:
                    yield self
                finally:
                    self.closed.set()
                    with contextlib.suppress(OSError):
                        sock.shutdown(2)
                    reader.join(2)
        finally:
            conn.close()

    def read(self, timeout):
        if self.closed.is_set():
            raise Offline(self.failure)
        try:
            return self.incoming.get(timeout=timeout)
        except queue.Empty:
            raise TimeoutError from None

    def call(self, action, **params):
        if self.closed.is_set():
            raise Offline(self.failure)
        if action not in ACTIONS:
            raise Offline("action_unavailable")
        with closing(http.client.HTTPConnection("127.0.0.1", self.port, timeout=8)) as conn:
            conn.request("POST", self.path + "/" + action, json.dumps(params).encode(),
                         {**self.headers, "Content-Type":"application/json"})
            with conn.getresponse() as response:
                if response.status != 200:
                    raise Offline(f"action_http_{response.status}")
                raw = response.read(LIMIT + 1)
                if len(raw) > LIMIT:
                    raise Offline("response_limit")
                item = json.loads(raw)
        if item.get("status") != "ok" or type(item.get("retcode")) is not int or item["retcode"] != 0:
            raise Offline("onebot_rejected")
        # Include notices that arrived during identity and get_msg checks.
        while not self.incoming.empty():
            if len(self.events) >= 100:
                raise Offline("onebot_busy")
            self.events.append(self.incoming.get_nowait())
        if self.closed.is_set():
            raise Offline(self.failure)
        return item.get("data") or {}


@contextmanager
def connect(cfg):
    try:
        with adapter(cfg) as peer:
            yield peer
    except ConnectionRefusedError:
        raise Offline("adapter_refused") from None
    except TimeoutError:
        raise Offline("adapter_timeout") from None
    except (ConnectionResetError, BrokenPipeError, http.client.RemoteDisconnected):
        raise Offline("adapter_closed") from None


@contextmanager
def adapter(cfg):
    token = cfg["token"]
    if not isinstance(token, str) or not re.fullmatch(r"[!-~]{32,10000}", token):
        raise ValueError("需要至少 32 位本机令牌")
    target = endpoint(cfg["protocol"], cfg["port"], cfg["path"])
    if target["protocol"] == "sse":
        with StreamPeer({**cfg, **target}).open() as peer:
            yield peer
    else:
        from websockets.sync.client import connect as websocket
        url = "ws://127.0.0.1:" + str(target["port"]) + (target["path"] or "/")
        from websockets.exceptions import InvalidStatus, ConnectionClosed, InvalidHandshake
        try:
            with websocket(url, proxy=None, compression=None, max_size=LIMIT, open_timeout=6, close_timeout=3,
                           additional_headers={"Authorization":"Bearer "+cfg["token"]}) as ws:
                yield SocketPeer(ws)
        except InvalidStatus as err:
            raise Offline(f"ws_http_{err.response.status_code}") from None
        except InvalidHandshake:
            raise Offline("ws_handshake_invalid") from None
        except ConnectionClosed:
            raise Offline("adapter_closed") from None


@contextmanager
def exclusive(root):
    with closing(sqlite3.connect(root / "instance.sqlite3", timeout=0)) as lock:
        try:
            lock.execute("BEGIN EXCLUSIVE")
        except sqlite3.OperationalError:
            raise Offline("account_locked") from None
        yield


def save(root, cfg):
    validate(cfg)
    endpoint(cfg["protocol"], cfg["port"], cfg["path"])
    tmp = root / ("profile-" + secrets.token_hex(8))
    try:
        with tmp.open("x", encoding="utf8") as f:
            json.dump(cfg, f)
        tmp.replace(root / "profile.json")
    finally:
        tmp.unlink(missing_ok=True)


def target_for(args):
    sse = args.protocol == "sse"
    return endpoint(args.protocol, args.port if args.port is not None else (3000 if sse else 3001),
                    args.path if args.path is not None else ("/api" if sse else ""))


def configure(root, args):
    if not sys.stdin.isatty() or not sys.stderr.isatty():
        raise Offline("private_terminal_required")
    path = root / "profile.json"
    cfg = json.loads(path.read_text()) if path.exists() else None
    if args.action == "switch" and cfg:
        if cfg["bot"] != args.bot:
            raise Offline("wrong_account")
        from adapters import switch_locked
        switch_locked(root,cfg,target_for(args),"switch",getpass.getpass("目标 OneBot 令牌 "),connect)
        print("已核对账号并保存，尚未开始转发。")
        return
    elif args.action == "init" and not cfg:
        origin = site_origin(input("你管理的 Luce HTTPS 站点根地址 ").strip().rstrip("/"))
        if input("仅将站点凭据和授权消息提交给 "+origin+"，输入 TRUST 确认 ") != "TRUST":
            raise Offline("site_not_confirmed")
        cfg = dict(origin=origin, bot=args.bot, owner=input("主人 QQ 号 ").strip(),
                   groups=[g.strip() for g in input("授权群号，逗号分隔，留空禁用群 ").split(",") if g.strip()],
                   mode=input("ids 仅编号 / read 只读 / confirm 确认回复 [ids] ").strip() or "ids",
                   credential=getpass.getpass("设备密钥 "), sites=getpass.getpass("站点令牌，不含 Bearer 前缀 "),
                   device=secrets.token_hex(20))
    else:
        raise Offline("profile_conflict")
    cfg.update(target_for(args))
    cfg["token"] = getpass.getpass("本机 OneBot 令牌，至少 32 字符 ")
    validate(cfg)
    with connect(cfg) as peer:
        peer.online(args.bot)
    save(root, cfg)
    print("已核对账号并保存，尚未开始转发。")


def print_isolation(record, mode):
    from diagnostics import isolation, RECOVERY_NOTICE
    print(RECOVERY_NOTICE)
    row = isolation(record, mode)
    print(row["label"], row["value"], row["hint"])


def run(root, cfg):
    def health(state, wake="idle", scoped=None, health_at=None):
        tmp = root / "status.tmp"
        record = dict(state=state, wake=wake, checked=int(time.time()), adapter_revision=cfg.get("adapter_revision"))
        if state == "ready":
            record.update(accountReceipts=scoped, health_at=health_at)
        tmp.write_text(json.dumps(record))
        tmp.replace(root / "status.json")

    delay = 2
    site = Site(cfg)
    try:
        while True:
            started = time.monotonic()
            try:
                with connect(cfg) as peer, closing(sqlite3.connect(root / "routes.sqlite3")) as db:
                    session(cfg, peer, site, db, notify=health, intake=lambda item: intake(root,item))
            except Offline as err:
                health(str(err))
                if str(err) == "wrong_account":
                    raise
            except Exception:
                health("connection_error")
            if time.monotonic() - started > 60:
                delay = 2
            time.sleep(delay)
            delay = min(60, delay * 2)
    except KeyboardInterrupt:
        health("stopped")


def demo():
    import unittest
    import test_gateway
    import test_relay
    import test_console
    import test_link03
    import test_recovery
    import test_setup
    import test_adapters
    import test_center
    tests = unittest.TestSuite(unittest.defaultTestLoader.loadTestsFromModule(module)
                               for module in (test_gateway, test_relay, test_console, test_link03, test_recovery, test_setup, test_adapters, test_center))
    if not unittest.TextTestRunner().run(tests).wasSuccessful():
        raise SystemExit(1)
    print("本机演练通过。只使用虚构账号和本机模拟服务，未登录或发送 QQ 消息。")


def main():
    os.umask(0o077)
    logging.disable(logging.CRITICAL)
    parser = argparse.ArgumentParser(description="Luce Link 1.0.0-rc.17 · 本机 QQ 接入")
    parser.add_argument("action", choices=["init","switch","probe","check","run","status","demo","panel","mcp","setup","adapters"])
    parser.add_argument("bot", nargs="?", help="机器人 QQ 号")
    parser.add_argument("--protocol", choices=["ws","sse"], default="ws")
    parser.add_argument("--port", type=int)
    parser.add_argument("--path")
    parser.add_argument("--sample",action="store_true",help="面板或 MCP 使用虚构账号")
    args = parser.parse_args()
    if args.action=="adapters":
        from adapters import run as manage
        return manage(HOME,args.sample,exclusive,connect)
    if args.action=="setup":
        from wizard import run as setup
        return setup(HOME,args.sample,connect)
    if args.action in ("panel","mcp"):
        from link_console import Console, serve, stdio
        app = Console(HOME, args.sample)
        if args.action == "mcp":
            return stdio(app)
        # Browser storage is scoped to the origin, including the port.
        if args.sample and args.port is None:
            try:
                return serve(app, 47631)
            except OSError as exc:
                parser.error(f"样例端口 47631 不可用，请关闭已有面板或指定固定 --port（素材按端口隔离） {exc}")
        return serve(app, args.port or 0)
    if args.sample:
        parser.error("--sample 仅用于 adapters、setup、panel 和 mcp")
    if args.action == "demo":
        return demo()
    if not QQ_ID.fullmatch(args.bot or ""):
        parser.error("账号格式无效")
    if args.action == "probe":
        if not sys.stdin.isatty() or not sys.stderr.isatty():
            raise Offline("private_terminal_required")
        params = target_for(args)
        with connect({**params, "token": getpass.getpass("OneBot 令牌 ")}) as peer:
            peer.online(args.bot)
        print("已核对本机 OneBot 连接和登录账号。未连接站点或保存配置。")
        return
    root = HOME / args.bot
    for folder in (HOME, root):
        folder.mkdir(mode=0o700, exist_ok=True)
        if folder.is_symlink() or (os.name != "nt" and folder.stat().st_mode & 0o077):
            raise Offline("private_directory_required")
    if args.action == "status":
        from link_console import alias
        if (root/"profile.json").is_file():
            print("面板编号", alias(root))
        entry = root/"status.json"
        if not entry.is_file():
            print("暂无运行记录")
            return
        info = json.loads(entry.read_text())
        profile = json.loads((root/"profile.json").read_bytes())
        if profile.get("adapter_revision")!=info.get("adapter_revision"):
            print("切换后暂无新记录")
            return
        age = int(time.time())-info["checked"]
        print("上次记录", info["state"], info["wake"], age, "秒前", "记录已过期" if age>90 else "")
        print_isolation(info, profile.get("mode"))
        return
    with exclusive(root):
        if args.action in ("init","switch"):
            configure(root, args)
            return
        cfg = validate(json.loads((root/"profile.json").read_text()))
        if cfg["bot"] != args.bot:
            raise Offline("wrong_account")
        if args.action == "check":
            with connect(cfg) as peer:
                peer.online(args.bot)
                scoped = site_capability(Site(cfg))
            now = int(time.time())
            print("账号、连接、站点和订阅正常。未转发消息。")
            print_isolation(dict(state="ready", checked=now, health_at=now, accountReceipts=scoped), cfg["mode"])
        else:
            run(root, cfg)


if __name__ == "__main__":
    try:
        main()
    except Offline as err:
        sys.exit("站点健康响应异常，无法确认多账号隔离。" if str(err) == "site_health_invalid" else str(err))
    except (Exception, KeyboardInterrupt) as err:
        sys.exit("未完成，请检查连接及配置。错误类型 " + type(err).__name__)
