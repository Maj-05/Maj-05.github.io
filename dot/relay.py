"""Single-account Luce transport for the Dot computer. Never run filters or /fish."""
import collections
import json
import re
import secrets
import time
import urllib.error
import urllib.request

from bridge import QQ_ID, MESSAGE_ID, NoRedirect, authorized

REF = re.compile(r"qqmsg_[0-9a-f-]{36}")
DRAFT = re.compile(r"[0-9a-f-]{36}")


class Offline(Exception):
    pass


def endpoint(protocol, port, path):
    if protocol not in ("ws", "sse") or type(port) != int or not 1 <= port <= 65535:
        raise ValueError("连接参数无效")
    if not isinstance(path, str) or len(path) > 128 or not re.fullmatch(r"(?:/[A-Za-z0-9_-]+)*/?", path):
        raise ValueError("只允许本机路径")
    return dict(protocol=protocol, port=port, path=path.rstrip("/"))


def validate(cfg):
    bot, owner, groups = cfg["bot"], cfg["owner"], cfg["groups"]
    if (bot == owner or not isinstance(groups, list) or len(groups) > 100
            or not all(isinstance(s, str) and QQ_ID.fullmatch(s) for s in [bot, owner, *groups])
            or cfg["mode"] not in ("ids", "read", "confirm")
            or not re.fullmatch("[0-9a-f]{40}", cfg["device"])):
        raise ValueError("Invalid account, mode or device")
    for key in ("token", "credential", "sites"):
        v = cfg[key]
        if not isinstance(v, str) or not 1 <= len(v) <= 10000 or not v.isascii() or not v.isprintable() or " " in v:
            raise ValueError("Invalid secret")
    if len(cfg["token"]) < 32 or len(cfg["credential"]) < 28:
        raise ValueError("Invalid key length")
    return cfg


def site_origin(value):
    if not isinstance(value,str) or not re.fullmatch(
            r"https://(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}", value):
        raise ValueError("需要可信 HTTPS 站点根地址，不含路径、端口或凭据")
    return value


class Site:
    def __init__(self, cfg):
        # Use the environment's HTTPS proxy and certificate store only for Sites.
        self.origin = site_origin(cfg.get("origin"))
        self.opener = urllib.request.build_opener(NoRedirect)
        self.headers = {"Content-Type": "application/json", "x-luce-device-key": cfg["credential"],
                        "OAI-Sites-Authorization": "Bearer " + cfg["sites"]}

    def __call__(self, path, data):
        request = urllib.request.Request(self.origin + "/bridge/" + path,
                                         json.dumps(data, ensure_ascii=False).encode(), self.headers)
        try:
            with self.opener.open(request, timeout=15) as response:
                result = json.loads(response.read(65536))
        except urllib.error.HTTPError as e:
            with e:
                if path == "v2/inbox" and e.code == 502:
                    try:
                        result = json.loads(e.read(1024))
                    except (ValueError, RecursionError, OSError):
                        result = None
                    if isinstance(result, dict) and result.get("ref"):
                        return result
                if e.code == 409 and path in ("v2/inbox", "qq-inbox", "v2/retract"):
                    return {}
                raise Offline("site_http_" + str(e.code)) from None
        except urllib.error.URLError as e:
            raise Offline("site_timeout" if isinstance(e.reason, TimeoutError) else "site_unreachable") from None
        except TimeoutError:
            raise Offline("site_timeout") from None
        except OSError:
            raise Offline("site_unreachable") from None
        return result


def site_capability(site):
    """Only an authenticated, ready site can advertise scoped text receipts."""
    try:
        info = site("health", {})
    except (ValueError, RecursionError):
        raise Offline("site_health_invalid") from None
    if (not isinstance(info, dict) or "error" in info
            or any(type(info.get(key)) is not bool for key in ("authenticated", "inboxReady"))
            or type(info.get("accountReceipts", False)) is not bool):
        raise Offline("site_health_invalid")
    if not info["authenticated"] or not info["inboxReady"]:
        raise Offline("subscription_missing")
    return info.get("accountReceipts", False)


class Peer:
    def __init__(self, ws):
        self.ws = ws
        self.events = collections.deque()

    def read(self, timeout):
        item = json.loads(self.ws.recv(timeout=timeout))
        if not isinstance(item, dict):
            raise Offline("invalid_onebot")
        return item

    def call(self, action, **params):
        echo = secrets.token_hex(16)
        self.ws.send(json.dumps(dict(action=action, params=params, echo=echo)))
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            item = self.read(max(0, deadline-time.monotonic()))
            if item.get("echo") == echo and "post_type" not in item:
                if item.get("status") == "ok" and type(item.get("retcode")) is int and item["retcode"] == 0:
                    return item.get("data") or {}
                raise Offline("onebot_rejected")
            if item.get("post_type") in ("message", "notice"):
                if len(self.events) >= 100:
                    raise Offline("onebot_busy")
                self.events.append(item)
        raise TimeoutError()

    def online(self, bot):
        if str(self.call("get_login_info").get("user_id")) != bot:
            raise Offline("wrong_account")
        status = self.call("get_status")
        if status.get("online") is not True or status.get("good") is False:
            raise Offline("qq_offline")


class Relay:
    def __init__(self, cfg, db, site, peer, intake=None):
        self.intake = intake
        self.cfg = validate(cfg)
        self.db, self.site, self.peer = db, site, peer
        self.bot, self.owner, self.groups = cfg["bot"], cfg["owner"], set(cfg["groups"])
        self.device = cfg["device"]
        self.replies = cfg["mode"] == "confirm"
        self.seen = {}
        self.scoped = False
        self.wake = "idle"
        # Persist only enough metadata to recheck the sender after a process restart.
        with db:
            db.execute("""CREATE TABLE IF NOT EXISTS routes (
               ref TEXT PRIMARY KEY, mid TEXT, room TEXT, actor TEXT, at INTEGER,
               device TEXT, owner TEXT, expires INTEGER)""")
        self.clean()

    def clean(self):
        now = int(time.time())
        with self.db:
            self.db.execute("DELETE FROM routes WHERE expires<=? OR device!=? OR owner!=?",
                            (now, self.device, self.owner))
        self.seen = {k: v for k, v in self.seen.items() if v > now}

    def ready(self):
        self.scoped = False
        self.peer.online(self.bot)
        self.scoped = site_capability(self.site)
        self.health_at = int(time.time())

    def recall(self, event):
        mid = str(event.get("message_id"))
        if (not self.replies or str(event.get("self_id")) != self.bot or
                type(event.get("time")) is not int or not -10 <= time.time()-event["time"] <= 40):
            return
        group = str(event.get("group_id"))
        if event.get("notice_type") == "group_recall" and group in self.groups:
            room = f"group:{self.bot}:{group}"
        elif event.get("notice_type") == "friend_recall" and str(event.get("user_id")) == self.owner:
            room = f"private:{self.bot}:{self.owner}"
        else:
            return
        with self.db:
            hit = self.db.execute("DELETE FROM routes WHERE mid=? AND room=? RETURNING ref", (mid, room)).fetchone()
        if hit:
            self.site("v2/retract", dict(ref=hit[0], room=room, device=self.device, message_id=mid))

    def receive(self, event):
        if event.get("post_type") == "notice":
            return self.recall(event)
        item = authorized(event, self.bot, self.owner, self.groups)
        if item is not None and self.intake is not None:
            item = self.intake(item)
        if item is None:
            return
        self.clean()
        mid, at = item["messageId"], item["receivedAt"]
        if mid in self.seen or len(self.seen) >= 20:
            return
        self.seen[mid] = time.time() + 60
        if self.cfg["mode"] == "ids":
            response = self.site("qq-inbox", dict(messageId=mid, receivedAt=at))
        else:
            if self.replies:
                item["device"] = self.device
            response = self.site("v2/inbox", item)
            ref = response.get("ref")
            if self.replies and isinstance(ref, str) and REF.fullmatch(ref):
                with self.db:
                    self.db.execute("INSERT OR IGNORE INTO routes VALUES (?,?,?,?,?,?,?,?)",
                                    (ref, mid, item["room"], item["actor"], at, self.device, self.owner, at+3600))
        self.wake = "accepted" if response.get("accepted") is True else "unconfirmed"

    def send(self, reply):
        ref, text = reply["ref"], reply["body"]
        row = self.db.execute("SELECT mid,room,actor,at,expires FROM routes WHERE ref=?", (ref,)).fetchone()
        if not row or not isinstance(text, str) or not text.strip() or "\0" in text or len(text) > 2000:
            return "failed"
        mid, room, actor, at, expires = row
        if (mid, room) != (reply["message_id"], reply["room"]) or time.time() >= expires:
            return "failed"
        scene, bot, target = room.split(":")
        if bot != self.bot or not ((scene == "private" and actor == target == self.owner)
                                   or (scene == "group" and target in self.groups)):
            return "failed"
        self.peer.online(bot)
        original = self.peer.call("get_msg", message_id=int(mid))
        actual = str(original.get("user_id", (original.get("sender") or {}).get("user_id")))
        if (actual != actor or str(original.get("message_id")) != mid or original.get("message_type") != scene
                or original.get("time") != at or (scene == "group" and str(original.get("group_id")) != target)
                or str(original.get("self_id", bot)) != bot):
            return "failed"
        for event in list(self.peer.events):
            if event.get("post_type") == "notice":
                self.recall(event)
        with self.db:
            claimed = self.db.execute("DELETE FROM routes WHERE ref=? AND expires>?", (ref, time.time())).rowcount
        if claimed != 1:
            return "failed"
        params = {"user_id" if scene == "private" else "group_id": int(target),
                  "message": [{"type": "reply", "data": {"id": mid}}, {"type": "text", "data": {"text": text}}]}
        try:
            result = self.peer.call("send_" + scene + "_msg", **params)
            return "sent" if MESSAGE_ID.fullmatch(str(result.get("message_id"))) else "unknown"
        except Exception:
            return "unknown"

    def poll(self):
        self.clean()
        if not self.replies or not self.db.execute("SELECT 1 FROM routes LIMIT 1").fetchone():
            return
        self.peer.online(self.bot)
        route = {"device": self.device}
        if self.scoped:
            route["bot"] = self.bot
        reply = self.site("v2/take", route).get("reply")
        if not reply or not DRAFT.fullmatch(reply["draft"]):
            return
        state = "failed"
        try:
            state = self.send(reply)
        finally:
            self.site("v2/ack", dict(route, draft=reply["draft"], state=state))


def session(cfg, peer, site, db, notify, intake=None):
    runner = Relay(cfg, db, site, peer, intake)
    runner.ready()
    next_poll = 0
    next_check = time.monotonic()+60
    notify("ready", "idle", runner.scoped, runner.health_at)
    while True:
        now = time.monotonic()
        if now >= next_check:
            runner.ready()
            next_check = now + 60
        if now >= next_poll:
            runner.poll()
            notify("ready", runner.wake, runner.scoped, runner.health_at)
            next_poll = now + 5
        try:
            item = peer.events.popleft() if peer.events else peer.read(1)
        except TimeoutError:
            continue
        runner.receive(item)
