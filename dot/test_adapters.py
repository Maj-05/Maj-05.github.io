import contextlib
import io
import json
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import Mock,patch

from adapters import Adapters, read
from gateway import exclusive
from link_console import Conflict
from relay import Offline
from test_relay import CFG

DEST=dict(protocol="sse",port=3000,path="/api")


class AdapterTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home=Path(tmp.name)
        self.root=self.home/CFG["bot"]
        self.root.mkdir(mode=0o700)
        self.path=self.root/"profile.json"
        self.initial=dict(CFG,protocol="ws",port=3001,path="/privatePath",origin="https://example.invalid")
        self.path.write_text(json.dumps(self.initial))
        self.old=self.path.read_bytes()
        self.peer=Mock()

    def request(self,app,op="switch",dest=DEST):
        view=app.dispatch("options",{})["items"][0]
        req=dict(id=view["id"],revision=view["revision"],op=op)
        if op=="switch":
            req.update(dest)
        return req

    def stage(self,op="switch"):
        app=Adapters(self.home,False)
        data=self.request(app,op)
        result=app.dispatch("review",data)
        self.assertEqual(app.dispatch("finish",dict(data,receipt=result["receipt"]))["result"],"terminal")
        return app

    def commit(self,app,answer="SWITCH"):
        with contextlib.redirect_stdout(io.StringIO()),patch("builtins.input",return_value=answer), \
             patch("getpass.getpass",side_effect=lambda text:"/privatePath" if "路径" in text else "Z"*40):
            return app.commit(exclusive,lambda cfg:contextlib.nullcontext(self.peer))

    def test_masked_preview_and_cancel(self):
        app=Adapters(self.home,False)
        request=self.request(app)
        response=app.dispatch("review",request)
        text=json.dumps([app.dispatch("options",{}),response])
        for key in ("credential","token","device","sites","origin","path"):
            self.assertNotIn(self.initial[key],text)
        app.dispatch("exit",{})
        self.assertIsNone(app.pending)
        self.assertFalse(self.commit(self.stage(),answer="no"))
        self.peer.online.assert_not_called()
        self.assertEqual(self.path.read_bytes(),self.old)

    def test_tampered(self):
        app=Adapters(self.home,False)
        req=self.request(app)
        proof=app.dispatch("review",req)["receipt"]
        for edit in (dict(token="x"),dict(path="//host"),dict(port=0),dict(protocol="udp")):
            with self.assertRaises(ValueError):
                app.dispatch("review",dict(req,**edit))
        with self.assertRaises(Conflict):
            app.dispatch("finish",dict(req,port=3005,receipt=proof))
        self.assertEqual(self.old,self.path.read_bytes())

    def test_failed_verification(self):
        self.peer.online.side_effect=Offline("wrong_account")
        with self.assertRaises(Offline):
            self.commit(self.stage())
        self.assertEqual(self.path.read_bytes(),self.old)

    def test_locked_and_failed_replace(self):
        app=self.stage()
        with exclusive(self.root),self.assertRaises(Offline):
            self.commit(app)
        self.peer.online.assert_not_called()
        with patch("pathlib.Path.replace",side_effect=PermissionError),self.assertRaises(PermissionError):
            self.commit(app)
        self.assertEqual(self.old,self.path.read_bytes())
        self.assertFalse(list(self.root.glob(".rules-tmp-*")))

    def test_concurrent_write_during_check(self):
        app=self.stage()
        other=json.dumps(dict(self.initial,mode="read")).encode()
        self.peer.online.side_effect=lambda bot:self.path.write_bytes(other)
        with self.assertRaises(Conflict):
            self.commit(app)
        self.assertEqual(self.path.read_bytes(),other)

    def test_rollback_and_old_window(self):
        stale=self.stage()
        self.assertTrue(self.commit(self.stage()))
        switched=read(self.root)
        self.assertEqual(switched["protocol"],"sse")
        self.assertNotIn(self.initial["token"],self.path.read_text())
        self.assertTrue(self.commit(self.stage("undo")))
        restored=read(self.root)
        for key in self.initial.keys()-{"token"}:
            self.assertEqual(self.initial[key],restored[key])
        self.assertEqual([r["op"] for r in restored["adapter_log"]],["switch","undo"])
        with self.assertRaises(Conflict):
            self.commit(stale)
        self.assertEqual(restored,read(self.root))
        self.assertEqual(self.peer.online.call_count,2)

    def test_damaged_profile(self):
        self.path.write_bytes(b"{")
        self.assertEqual(Adapters(self.home,False).dispatch("options",{})["invalid"],1)
        self.assertEqual(self.path.read_bytes(),b"{")

    def test_sample_audit_limit_and_isolation(self):
        app=Adapters(self.home,True)
        for n in range(15):
            req=self.request(app,"undo" if n else "switch")
            proof=app.dispatch("review",req)["receipt"]
            app.dispatch("finish",dict(req,receipt=proof))
        a,b=app.dispatch("options",{})["items"]
        self.assertEqual(len(a["history"]),12)
        self.assertFalse(b["history"])
        self.assertEqual(self.path.read_bytes(),self.old)

    def test_ignore_status_from_old_adapter(self):
        app=self.stage()
        status=self.root/"status.json"
        record=dict(checked=int(time.time()),state="ready",wake="accepted")
        status.write_text(json.dumps(record))
        self.assertTrue(self.commit(app))
        row=app.console.snapshot()["accounts"][0]
        self.assertEqual((row["state"],row["wake"]),("idle","idle"))
        self.assertEqual(app.console.dispatch("diagnostics",{})["accounts"][0]["checks"][-1]["value"],"暂无记录")
        status.write_text(json.dumps(dict(record,adapter_revision=read(self.root)["adapter_revision"])))
        self.assertEqual(app.console.snapshot()["accounts"][0]["state"],"ready")
