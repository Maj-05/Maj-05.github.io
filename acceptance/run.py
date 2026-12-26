"""Run against trusted, unpatched Luce site source. No live configuration needed."""
import io
import json
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
BASE = "https://fixture.invalid"


def run(site):
    for version in ("legacy", "patched"):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            for name in ("worker", "drizzle"):
                shutil.copytree(site / name, work / name)
            (work / "scripts").mkdir()
            shutil.copy(site / "scripts/bundle.mjs", work / "scripts")
            shutil.copy(HERE / "worker.mjs", work)
            (work / "package.json").write_text('{"type":"module"}')
            (work / "dist/server").mkdir(parents=True)
            if version == "patched":
                subprocess.run([sys.executable, "-B", ROOT / "compat/apply.py", work, "--write"], check=True)
            subprocess.run(["node", "scripts/bundle.mjs"], cwd=work, check=True)
            for phase in ("start", "restart"):
                subprocess.run([sys.executable, "-I", "-B", HERE / "run.py", version, phase],
                               cwd=work, check=True, timeout=25)
                print("PASS", version, phase, flush=True)


class Pipe:
    def __init__(self, proc):
        self.proc = proc
        self.takes = []

    def request(self, url, headers, body):
        line = json.dumps(dict(url=url, headers=headers, body=body))
        self.proc.stdin.write(line + "\n")
        self.proc.stdin.flush()
        status, result = json.loads(self.proc.stdout.readline())
        if url.endswith("/v2/take"):
            self.takes.append((json.loads(body), json.loads(result).get("reply")))
        return status, result.encode()

    def open(self, req, timeout):
        status, raw = self.request(req.full_url, dict(req.header_items()), req.data.decode())
        if status >= 400:
            raise HTTPError(req.full_url, status, "fixture", {}, io.BytesIO(raw))
        return io.BytesIO(raw)

    def tool(self, name, **args):
        payload = dict(jsonrpc="2.0", id=1, method="tools/call", params=dict(name=name, arguments=args))
        status, raw = self.request(BASE+"/mcp", {"oai-authenticated-user-id":"fixture",
                                   "content-type":"application/json"}, json.dumps(payload))
        assert status == 200
        result = json.loads(raw)["result"]
        assert not result.get("isError"), name
        return result["structuredContent"]


class Peer:
    def __init__(self, bot):
        self.bot, self.events, self.messages, self.sent = bot, [], {}, []

    def online(self, bot):
        assert bot == self.bot

    def call(self, action, **args):
        if action == "get_msg":
            return self.messages[args["message_id"]]
        assert action == "send_private_msg" and args["user_id"] == 200
        self.sent.append(args["message"][1]["data"]["text"])
        if self.bot == "101":
            raise TimeoutError("synthetic delivery uncertainty")
        return {"message_id": 900}


def exercise(pipe, patched, restart):
    sys.path.insert(0, str(ROOT / "dot"))
    from relay import Relay, Site
    bots = ("100", "101")
    relays = {}
    for bot in bots:
        # Reuse a device on purpose only for the patched worker.
        cfg = dict(bot=bot, owner="200", groups=[], mode="confirm", origin=BASE,
                   device=("a" if patched or bot=="100" else "b")*40,
                   token="T"*40, sites="fixture", credential="Z"*32)
        site = Site(cfg)
        site.opener = pipe
        r = Relay(cfg, sqlite3.connect(bot+".sqlite"), site, Peer(bot))
        r.ready()
        assert r.scoped is patched
        relays[bot] = r
    a, b = relays.values()

    def receive(r, mid):
        event = dict(self_id=int(r.bot), user_id=200, message_id=mid, time=int(time.time()),
                     message_type="private", sub_type="friend", post_type="message",
                     message=[{"type":"text","data":{"text":"fixture "+r.bot}}])
        r.peer.messages[mid] = event
        r.receive(event)
        return event

    def inbox(mid):
        return {m["room"]:m for m in pipe.tool("qq_inbox", message_id=str(mid))["messages"]}

    def queue(r, mid):
        ref = inbox(mid)["private:"+r.bot+":200"]["ref"]
        draft = pipe.tool("qq_draft", ref=ref, text="reply "+r.bot)["draft"]
        assert pipe.tool("qq_confirm_reply", draft=draft, confirm="SEND")["state"] == "queued"

    def check():
        assert inbox(-41)["private:100:200"]["state"] == "sent"
        assert inbox(second)["private:101:200"]["state"] == "unknown"
        assert set(inbox(-43)) == ({"private:101:200"} if patched else set())

    second = -41 if patched else -42
    if not restart:
        for r in (a,b):
            receive(r,-41)
        assert len(inbox(-41)) == (2 if patched else 1)
        if not patched:
            assert b.wake == "unconfirmed"
            receive(b,second)
        assert a.wake == b.wake == "accepted"
        queue(a,-41)
        queue(b,second)
        b.poll()  # Deliberately poll the second account first.
        a.poll()
        assert a.peer.sent == ["reply 100"] and b.peer.sent == ["reply 101"]
        notice = dict(receive(a,-43), post_type="notice", notice_type="friend_recall")
        queue(a,-43)
        if patched:
            receive(b,-43)
        b.receive(notice)
        assert "private:100:200" in inbox(-43)
        a.receive(notice)
        # Persist live routes so both clients really poll again after restart.
        receive(a,-44)
        receive(b,-45)
    else:
        check()
        for r, mid in ((a,-41),(b,second)):
            receive(r,mid)
            assert r.wake == "unconfirmed"
            r.poll()
            assert not r.peer.sent
        assert all(reply is None for _,reply in pipe.takes)
    check()
    assert len(pipe.takes) == 2
    for request, _ in pipe.takes:
        assert ("bot" in request) is patched
    for r in relays.values():
        r.db.close()


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Assertions must be enabled")
    if len(sys.argv) == 2:
        run(Path(sys.argv[1]).resolve())
    elif len(sys.argv) == 3 and sys.argv[1] in ("legacy","patched") and sys.argv[2] in ("start","restart"):
        with subprocess.Popen(["node","worker.mjs"], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                              text=True, encoding="utf8") as node:
            try:
                exercise(Pipe(node), sys.argv[1]=="patched", sys.argv[2]=="restart")
            finally:
                node.stdin.close()
        assert node.returncode == 0
    else:
        raise SystemExit("Usage: python3 -B acceptance/run.py PATH_TO_UNPATCHED_SITE")
