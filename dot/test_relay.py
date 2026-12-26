"""Synthetic testing only. Never read a real deployment configuration."""
import json
from pathlib import Path
import sqlite3
import tempfile
import threading
import time
import unittest
from unittest.mock import patch
from relay import Offline, Peer, Relay, Site, validate

CFG = dict(bot="100", owner="200", groups=["300"], mode="confirm",
           device="a"*40, credential="X"*36, sites="fixture", token="T"*40)
REF = "qqmsg_00000000-1111-2222-3333-444444444444"
DRAFT = "55555555-1111-2222-3333-444444444444"


def event():
    return dict(self_id=100, user_id=200, message_id=-41, time=int(time.time()),
                message_type="private", sub_type="friend", post_type="message",
                message=[{"type": "text", "data": {"text": "原文不应落盘"}}])


class MockSite:
    def __init__(self):
        self.calls = []
        self.reply = None

    def __call__(self, path, item):
        self.calls.append((path, item))
        if path == "health":
            return dict(authenticated=True, inboxReady=True)
        if path == "v2/take":
            reply, self.reply = self.reply, None
            return dict(reply=reply)
        return dict(ref=REF, accepted=True)


class MockPeer:
    def __init__(self, msg):
        self.msg = msg
        self.sent, self.events = [], []

    def online(self, bot):
        assert bot == "100"

    def call(self, action, **args):
        if action == "get_msg":
            return self.msg
        self.sent.append((action, args))
        return {"message_id": 2}


class Case(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "routes.sqlite3"
        self.msg = event()
        self.peer, self.site = MockPeer(self.msg), MockSite()
        self.site.reply = dict(draft=DRAFT, ref=REF, room="private:100:200", message_id="-41", body="确认回复")
        self.start()

    def start(self, **kwargs):
        self.db = sqlite3.connect(self.path)
        self.addCleanup(self.db.close)
        self.worker = Relay({**CFG, **kwargs}, self.db, self.site, self.peer)

    def test_restart_rebind_once_without_text_on_disk(self):
        self.worker.receive(self.msg)
        self.db.close()
        self.assertNotIn("原文".encode(), self.path.read_bytes())
        self.start()
        self.worker.poll()
        self.start()
        self.worker.poll()
        self.assertEqual(len(self.peer.sent), 1)
        self.assertEqual(self.peer.sent[0][1]["user_id"], 200)
        self.assertEqual(self.site.calls[-1][1]["state"], "sent")

    def test_recall_before_send(self):
        self.worker.receive(self.msg)
        self.peer.events.append(dict(self.msg, post_type="notice", notice_type="friend_recall"))
        self.worker.poll()
        self.assertFalse(self.peer.sent)
        self.assertEqual(self.site.calls[-1][1]["state"], "failed")

    def test_group_allowlist(self):
        group = dict(self.msg, message_type="group", group_id=300, user_id=233)
        self.worker.receive(group)
        self.assertEqual(self.site.calls, [])
        group["message"] = [{"type":"at","data":{"qq":100}}, *group["message"]]
        self.worker.receive(group)
        self.assertEqual(self.site.calls[-1][1]["role"], "guest")
        self.start(groups=[])
        self.site.reply["room"] = "group:100:300"
        self.peer.msg = group
        self.worker.poll()
        self.assertEqual(self.site.calls[-1][1]["state"], "failed")
        self.assertFalse(self.peer.sent)

    def test_old_stale_or_duplicate(self):
        self.worker.receive(dict(self.msg, time=self.msg["time"]-42))
        self.assertEqual(self.site.calls, [])
        self.worker.receive(self.msg)
        self.worker.receive(self.msg)
        self.assertEqual(len(self.site.calls), 1)
        self.db.execute("UPDATE routes SET expires=0")
        self.worker.poll()
        self.assertFalse(self.peer.sent)

    def test_modes_and_scope(self):
        self.start(mode="ids")
        self.worker.receive(self.msg)
        self.assertEqual(set(self.site.calls[-1][1]), {"messageId", "receivedAt"})
        self.start(mode="read")
        self.worker.receive(self.msg)
        self.assertNotIn("device", self.site.calls[-1][1])
        self.worker.poll()
        self.assertFalse(self.peer.sent)
        self.start()
        self.worker.receive(self.msg)
        self.start(owner="201")
        self.worker.poll()
        self.assertFalse(self.peer.sent)

    def test_wrong_actor(self):
        self.worker.receive(self.msg)
        self.peer.msg = dict(self.msg, user_id=201)
        self.worker.poll()
        self.assertFalse(self.peer.sent)

    def test_uncertain_no_retry(self):
        self.worker.receive(self.msg)
        original = self.peer.call
        def timeout(action, **args):
            value = original(action, **args)
            if action.startswith("send_"):
                raise TimeoutError()
            return value
        self.peer.call = timeout
        self.worker.poll()
        self.assertEqual(self.site.calls[-1][1]["state"], "unknown")
        self.start()
        self.worker.poll()
        self.assertEqual(len(self.peer.sent), 1)

    def test_scoped_restart_unknown_and_replayed_draft(self):
        reply = self.site.reply.copy()
        self.worker.receive(self.msg)
        self.db.close()
        self.start()
        def site(path, data):
            response = self.site(path, data)
            if path == "health":
                response["accountReceipts"] = True
            return response
        self.worker.site = site
        self.worker.ready()
        original = self.peer.call
        def timeout(action, **args):
            result = original(action, **args)
            if action.startswith("send_"):
                raise TimeoutError()
            return result
        self.peer.call = timeout
        self.worker.poll()
        self.assertEqual(self.site.calls[-2], ("v2/take", dict(device=CFG["device"], bot="100")))
        self.assertEqual(self.site.calls[-1], ("v2/ack", dict(device=CFG["device"], bot="100",
                                                               draft=DRAFT, state="unknown")))
        self.db.close()
        self.start()
        self.worker.site = site
        self.worker.ready()
        # A second live route forces polling even after the first route was consumed.
        with self.db:
            self.db.execute("INSERT INTO routes VALUES (?,?,?,?,?,?,?,?)",
                            (REF.replace("00000000", "11111111"), "-42", reply["room"], "200",
                             self.msg["time"], CFG["device"], "200", self.msg["time"]+3600))
        self.site.reply = reply
        self.worker.poll()
        self.assertEqual(len(self.peer.sent), 1)
        self.assertEqual(self.db.execute("SELECT mid FROM routes").fetchall(), [("-42",)])

    def test_old_site_and_foreign_recall(self):
        self.worker.ready()
        self.worker.receive(self.msg)
        self.worker.receive(dict(self.msg, self_id=101, post_type="notice", notice_type="friend_recall"))
        self.worker.poll()
        self.assertEqual(self.site.calls[-2], ("v2/take", {"device": CFG["device"]}))
        self.assertEqual(self.site.calls[-1], ("v2/ack", dict(device=CFG["device"], draft=DRAFT, state="sent")))

    def test_invalid_and_disconnected(self):
        for values in [dict(owner="100"), dict(groups=["-1"]), dict(mode="auto"), dict(token="short")]:
            with self.assertRaises(ValueError):
                validate({**CFG, **values})
        self.worker.site = lambda *_: {"authenticated": True, "inboxReady": False}
        with self.assertRaisesRegex(Offline, "subscription_missing"):
            self.worker.ready()
        with patch.object(Peer, "call", return_value={"user_id": 999}), self.assertRaises(Offline):
            Peer(None).online("100")

    def test_real_socket_mock_onebot(self):
        from websockets.sync.client import connect
        from websockets.sync.server import serve
        from websockets.exceptions import ConnectionClosed
        sent = []
        def fake(ws):
            if ws.request.headers["Authorization"] != "Bearer " + CFG["token"]:
                return
            ws.send(json.dumps(self.msg))
            try:
                for raw in ws:
                    cmd = json.loads(raw)
                    answer = {"get_login_info":{"user_id":100}, "get_status":{"online":True},
                              "get_msg":self.msg,"send_private_msg":{"message_id":14}}[cmd["action"]]
                    if cmd["action"] == "send_private_msg":
                        sent.append(cmd["params"])
                    ws.send(json.dumps(dict(status="ok", retcode=0, echo=cmd["echo"], data=answer)))
            except ConnectionClosed:
                pass
        with serve(fake, "127.0.0.1", 0) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            addr = "ws://127.0.0.1:" + str(server.socket.getsockname()[1])
            try:
                with connect(addr, proxy=None, additional_headers={"Authorization":"Bearer " + CFG["token"]}) as ws:
                    peer = Peer(ws)
                    runner = Relay(CFG, self.db, self.site, peer)
                    runner.ready()
                    runner.receive(peer.events.popleft())
                    self.assertFalse(sent)
                    runner.poll()
                    self.assertEqual(sent[0]["message"][0]["data"]["id"], "-41")
                    self.assertEqual(self.site.calls[-1][1]["state"], "sent")
            finally:
                server.shutdown()
                thread.join(3)


if __name__ == "__main__":
    unittest.main()
