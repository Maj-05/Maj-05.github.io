"""Two isolated synthetic accounts with identical initial rules."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from link_console import Console, Conflict
from test_relay import CFG

SOURCE=Path(__file__).with_name("sample.link.json").read_text(encoding="utf8")
NAME="demo.privacy@1.0.0"


class CenterTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home=Path(temp.name)
        for bot,char in [("100","a"),("101","b")]:
            root=self.home/bot
            root.mkdir(mode=0o700)
            (root/"profile.json").write_text(json.dumps(dict(CFG,bot=bot,device=char*40,protocol="ws")))
        self.app=Console(self.home)
        self.a,self.b=self.app.roots()

    def view(self,key=None):
        return self.app.dispatch("center",dict(id=key or self.a,action="list"))

    def preview(self,action="install",source=SOURCE):
        req=dict(action=action,id=self.a,revision=self.view()["revision"])
        if action=="install":
            req["source"]=source
        elif action!="restore":
            req["name"]=NAME
        response=self.app.dispatch("center",req)
        self.assertNotIn("DEMO-7788",json.dumps(response))
        return dict(req,receipt=response["receipt"])

    def commit(self,action):
        return self.app.dispatch("center",self.preview(action))

    def test_cross_account_and_preview(self):
        a,b=self.view(),self.view(self.b)
        self.assertNotEqual(a["revision"],b["revision"])
        request=self.preview()
        self.assertEqual(a,self.view())
        for edit in [dict(id=self.b),dict(id=self.b,revision=b["revision"]),
                     dict(source=SOURCE+" "),dict(receipt="invalid")]:
            with self.assertRaises(Conflict):
                self.app.dispatch("center",dict(request,**edit))
        with self.assertRaises(Conflict):
            self.app.dispatch("save",dict(id=self.b,source="[]",revision=a["revision"],confirm="SAVE"))
        self.assertEqual(a,self.view())
        self.assertEqual(b,self.view(self.b))

    def test_persistence_and_rollback(self):
        other=self.view(self.b)
        saved=self.commit("install")
        self.assertEqual(saved["enabled"],1)
        self.assertEqual(self.commit("disable")["rules"],0)
        self.assertEqual(self.commit("restore")["enabled"],1)
        self.app=Console(self.home)
        view=self.view()
        self.assertEqual([r["action"] for r in view["history"]],["restore","disable","install"])
        self.assertEqual(other,self.view(self.b))
        for private in ("DEMO-7788","/local",CFG["device"],CFG["token"],str(self.home)):
            self.assertNotIn(private,json.dumps(view))

    def test_failed_write_rolls_back_audit(self):
        saved=self.commit("install")
        req=self.preview("disable")
        real=Path.replace
        def deny(path,target):
            if target.name=="rules.json":
                raise PermissionError()
            return real(path,target)
        with patch.object(Path,"replace",deny),self.assertRaises(PermissionError):
            self.app.dispatch("center",req)
        self.app=Console(self.home)
        self.assertEqual(saved,self.view())

    def test_parallel_windows(self):
        self.commit("install")
        other=Console(self.home)
        req=self.preview("disable")
        second=dict(req)
        second.pop("receipt")
        second["receipt"]=other.dispatch("center",second)["receipt"]
        def write(pair):
            try:
                pair[0].dispatch("center",pair[1])
                return True
            except Conflict:
                return False
        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(sum(pool.map(write,[(self.app,req),(other,second)])),1)
        self.assertEqual(len(self.view()["history"]),2)

    def test_reject_overlap_and_failed_tests(self):
        before=self.commit("install")
        for source in (SOURCE, SOURCE.replace("demo.privacy","duplicate"),SOURCE.replace("查 ＊","wrong")):
            with self.assertRaises(ValueError):
                self.preview(source=source)
        self.assertEqual(before,self.view())
        disabled=self.commit("disable")
        with self.assertRaises(ValueError):
            self.preview(source=SOURCE.replace("demo.privacy","overlap"))
        self.assertEqual(disabled,self.view())

    def test_audit_limit(self):
        self.commit("install")
        for _ in range(7):
            self.commit("disable")
            self.commit("enable")
        self.assertEqual(len(self.view()["history"]),12)
        self.assertEqual(self.view(self.b)["history"],[])

    def test_preview_replay_after_undo(self):
        original=self.preview()
        self.app.dispatch("center",original)
        self.commit("restore")
        with self.assertRaises(Conflict):
            self.app.dispatch("center",original)
        self.assertEqual(self.view()["items"],[])

    def test_duplicate_device_does_not_hide_valid_accounts(self):
        root=self.home/"102"
        root.mkdir(mode=0o700)
        (root/"profile.json").write_text(json.dumps(dict(CFG,bot="102",device="a"*40,protocol="ws")))
        ids=list(self.app.roots())
        self.assertEqual(sum(key.startswith("invalid-") for key in ids),2)
        valid=next(key for key in ids if not key.startswith("invalid-"))
        self.assertEqual(self.view(valid)["enabled"],0)
        for key in ids:
            if key!=valid:
                with self.assertRaises(ValueError):
                    self.view(key)
                with self.assertRaises(ValueError):
                    self.app.dispatch("pause",dict(id=key,paused=True))
