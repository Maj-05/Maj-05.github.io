import http.client
import io
import json
from pathlib import Path
import sqlite3
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

from link_console import Console, server, rpc
from link_rules import EXAMPLE, apply, intake
from relay import Relay
from test_relay import CFG, MockSite, MockPeer, event


class ConsoleTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home=Path(temp.name)
        self.root=self.home/CFG["bot"]
        self.root.mkdir(mode=0o700)
        (self.root/"profile.json").write_text(json.dumps(dict(CFG,protocol="ws")))
        self.app=Console(self.home)

    def test_snapshot(self):
        (self.root/"status.json").write_text(json.dumps(dict(state="ready",checked=time.time()-100)))
        row=self.app.snapshot()["accounts"][0]
        self.assertEqual(row["state"],"stale")
        for key in ("sites","credential","device","token"):
            self.assertNotIn(CFG[key],json.dumps(row))
        self.assertNotIn("bot",row)

    def test_pause_and_resume(self):
        site=MockSite()
        db=sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        runner=Relay(CFG,db,site,MockPeer(event()),lambda msg:intake(self.root,msg))
        key=self.app.snapshot()["accounts"][0]["id"]
        self.app.dispatch("pause",dict(id=key,paused=True))
        runner.receive(event())
        self.assertFalse(site.calls)
        self.app.dispatch("pause",dict(id=key,paused=False))
        runner.receive(event())
        self.assertEqual(site.calls[-1][0],"v2/inbox")

    def test_rules(self):
        self.assertEqual(apply(EXAMPLE,"group","DEMO-7788")["text"],"＊")
        self.assertEqual(apply(EXAMPLE,"private","DEMO-7788")["action"],"pass")
        self.assertIsNone(apply(EXAMPLE,"group","/local DEMO-7788")["text"])
        r=[dict(name="a",action="mask",scope="all",match="aba")]
        self.assertEqual(apply(r,"group","ababax")["text"],"＊x")
        for bad in [r*2,[dict(r[0],action="send")],[dict(r[0],url="bad")]]:
            with self.assertRaises(ValueError):
                apply(bad,"group","abc")

    def test_live_mask_and_invalid(self):
        file=self.root/"rules.json"
        file.write_text("broken")
        msg={"text":"DEMO-7788","room":"group:1:2"}
        self.assertIsNone(intake(self.root,msg))
        self.assertEqual(self.app.snapshot()["accounts"][0]["rules"],-1)
        file.write_text(json.dumps(EXAMPLE))
        self.assertEqual(intake(self.root,msg)["text"],"＊")
        self.assertEqual(msg["text"],"DEMO-7788")

    def test_mcp(self):
        def call(method,**params):
            return rpc(self.app,dict(jsonrpc="2.0",id=7,method=method,params=params))
        self.assertIsNone(rpc(self.app,dict(jsonrpc="2.0",method="notifications/initialized")))
        self.assertEqual(len(call("tools/list")["result"]["tools"]),3)
        self.assertIn("error",call("tools/call",name="luce_pause"))
        self.assertIn("error",call("tools/call",name="luce_accounts",arguments={"bad":True}))
        r=call("tools/call",name="luce_simulate",arguments=dict(scene="private",rules=[],text="hello"))
        self.assertEqual(r["result"]["structuredContent"]["action"],"pass")

    def test_loopback(self):
        srv,key=server(self.app)
        thread=threading.Thread(target=srv.serve_forever,kwargs={"poll_interval":.03},daemon=True)
        thread.start()
        self.addCleanup(srv.server_close)
        self.addCleanup(srv.shutdown)
        def post(path='/accounts',**headers):
            c=http.client.HTTPConnection("127.0.0.1",srv.server_port,timeout=2)
            try:
                h={"Content-Type":"application/json","Authorization":"Bearer "+key,
                   "Origin":f"http://127.0.0.1:{srv.server_port}"}
                c.request("POST",path,b"{}",{**h,**headers})
                return c.getresponse().status
            finally:
                c.close()
        self.assertEqual(post(),200)
        self.assertEqual(post('/diagnostics'),200)
        self.assertEqual(post('/diagnostics',Authorization=''),403)
        self.assertEqual(post('/diagnostics',Origin="null"),403)
        self.assertEqual(post(Host="elsewhere"),403)
        self.assertEqual(post(Origin="null"),403)
        self.assertEqual(post(Authorization=""),403)

    def test_demo_isolated(self):
        app=Console(self.home,True)
        app.dispatch("pause",{"id":"demo-01","paused":True})
        self.assertTrue(app.snapshot()["accounts"][0]["paused"])
        self.assertFalse(self.app.snapshot()["accounts"][0]["paused"])

    def diagnose(self):
        with patch("socket.socket.connect",side_effect=AssertionError("network access")), \
             patch("sqlite3.connect",side_effect=AssertionError("database opened")):
            return self.app.dispatch("diagnostics",{})

    def configure(self):
        profile=dict(CFG,protocol="sse",port=7001,path="/demo",origin="https://demo.invalid")
        (self.root/"profile.json").write_text(json.dumps(profile))
        return profile

    def test_diagnostic_redaction_and_no_writes(self):
        profile=self.configure()
        (self.root/"status.json").write_text(json.dumps(dict(checked=int(time.time()),state="private-code")))
        (self.root/".rules-undo").write_bytes(b"fixture")
        before={p:p.read_bytes() for p in self.root.iterdir()}
        report=self.diagnose()
        body=json.dumps(report,ensure_ascii=False)
        for field in ("device","token","credential","origin","sites","path"):
            self.assertNotIn(profile[field],body)
        for text in (str(self.root),"private-code"):
            self.assertNotIn(text,body)
        self.assertIn("待恢复",body)
        self.assertIn("原因未明",body)
        self.assertEqual(before,{p:p.read_bytes() for p in self.root.iterdir()})

    def test_diagnostic_no_profile(self):
        self.app=Console(self.home/"absent")
        self.assertEqual(self.diagnose()["checks"][-1]["value"],"尚未创建")
        self.assertFalse(self.app.home.exists())
        self.app=Console(self.root)
        self.assertFalse(self.diagnose()["accounts"])

    def test_diagnostic_configuration(self):
        self.assertEqual(self.diagnose()["accounts"][0]["checks"][0]["state"],"warn")
        self.configure()
        self.assertEqual(self.diagnose()["accounts"][0]["checks"][0]["state"],"ok")
        (self.root/"profile.json").write_text("{")
        self.assertEqual(self.diagnose()["accounts"][0]["checks"][0]["value"],"配置无效")
        with self.assertRaises(ValueError):
            self.app.dispatch("diagnostics",{"id":"other"})

    def test_diagnostic_records(self):
        self.configure()
        for age,state,expected in [(2,"ready","上次正常"),(100,"ready","记录过期"),
                                   (-9,"ready","时间异常"),(1,"wrong_account","账号不匹配"),
                                   (1,"subscription_missing","缺少订阅"),(1,"qq_offline","客户端离线"),
                                   (1,"site_http_403","站点拒绝访问"),(1,"stopped","已停止")]:
            with self.subTest(state=state,age=age):
                (self.root/"status.json").write_text(json.dumps(dict(checked=int(time.time())-age,state=state)))
                self.assertEqual(self.diagnose()["accounts"][0]["checks"][-1]["value"],expected)
        (self.root/"status.json").write_text("bad")
        self.assertEqual(self.diagnose()["accounts"][0]["checks"][-1]["value"],"读取失败")

    def test_diagnostic_component(self):
        from importlib.metadata import PackageNotFoundError
        with patch("diagnostics.version",side_effect=PackageNotFoundError):
            self.assertEqual(self.diagnose()["checks"][2]["state"],"warn")
        self.app=Console(self.home,True)
        with patch.object(self.app,"read",side_effect=AssertionError("read profile")):
            self.assertEqual(len(self.diagnose()["accounts"]),2)

    def test_synthetic_trace(self):
        with patch("socket.socket.connect",side_effect=AssertionError("network access")):
            for scene in ("stranger","unmentioned"):
                result=self.app.dispatch("trace",dict(scene=scene,mode="read",text="secret",rules=EXAMPLE))
                self.assertEqual(result,dict(action="deny",hits=[],text=None,payload="none"))
            for mode in ("ids","read"):
                result=self.app.dispatch("trace",dict(scene="group",mode=mode,text="DEMO-7788",rules=EXAMPLE))
                self.assertEqual((result["text"],result["payload"]),("＊",mode))
                result=self.app.dispatch("trace",dict(scene="private",mode=mode,text="/local test",rules=EXAMPLE))
                self.assertEqual((result["text"],result["payload"]),(None,"none"))
