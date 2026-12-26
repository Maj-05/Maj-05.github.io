"""Process-exit tests, using only a synthetic account in a temporary folder."""
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from link_console import Console, Conflict
from link_rules import EXAMPLE, intake, load_rules
from rule_store import JOURNAL
from test_relay import CFG

SAMPLE = Path(__file__).with_name("sample.link.json").read_text(encoding="utf8")
PLUGIN = json.loads(SAMPLE)["rules"]


def change(app,key,op,revision):
    return app.dispatch(op,dict(id=key,revision=revision,confirm="SAVE",
                                **(dict(source=json.dumps(PLUGIN),plugins=[SAMPLE])
                                   if op=="save" else dict(source=""))))


def crash(home,op,point):
    profile=home/CFG["bot"]/"profile.json"
    if not (home/".test-fixture").is_file() or json.loads(profile.read_text())!=dict(CFG,protocol="ws"):
        raise ValueError("Expected synthetic fixture")
    app=Console(home)
    key,=app.roots()
    cfg=app.dispatch("config",dict(id=key)) if op!="recover" else None
    replace=Path.replace
    connect=sqlite3.connect

    def interrupt(path,target):
        result=replace(path,target)
        if target.name==point:
            os._exit(77)
        return result

    class Connection(sqlite3.Connection):
        def commit(self):
            if point=="before":
                os._exit(77)
            super().commit()
            if point=="after":
                os._exit(77)

    with patch.object(Path,"replace",interrupt), patch.object(
            sqlite3,"connect",lambda *a,**kw: connect(*a,**kw,factory=Connection)):
        if op=="recover":
            app.dispatch("config",dict(id=key))
        else:
            change(app,key,op,cfg["revision"])


class RecoveryTests(unittest.TestCase):
    def setup_account(self):
        temp=tempfile.TemporaryDirectory(prefix="规则 测试 ")
        self.addCleanup(temp.cleanup)
        self.home=Path(temp.name)
        (self.home/".test-fixture").touch()
        self.root=self.home/CFG["bot"]
        self.root.mkdir(mode=0o700)
        (self.root/"profile.json").write_text(json.dumps(dict(CFG,protocol="ws")))
        self.app=Console(self.home)
        self.key=next(iter(self.app.roots()))
        self.first=self.read()

    def read(self):
        return Console(self.home).dispatch("config",dict(id=self.key))

    def stop(self,op,point):
        result=subprocess.run([sys.executable,"-B",__file__,str(self.home),op,point],timeout=10)
        self.assertEqual(result.returncode,77)

    def seed(self):
        return self.app.dispatch("save",dict(id=self.key,revision=self.first["revision"],
                                            confirm="SAVE",source=json.dumps(EXAMPLE)))

    def check(self,cfg,rules):
        self.assertEqual(cfg["rules"],rules)
        self.assertEqual([p["source"] for p in cfg["plugins"]],[SAMPLE] if rules==PLUGIN else [])
        self.assertEqual(load_rules(self.root),rules)
        self.assertFalse((self.root/JOURNAL).exists())
        self.assertEqual(self.read(),cfg)
        with sqlite3.connect(self.root/"editor.sqlite3") as db:
            version=db.execute("SELECT value FROM generation WHERE id=1").fetchone()
            pair=db.execute("SELECT current,previous FROM catalogs WHERE id=1").fetchone()
        db.close()
        self.assertEqual(cfg["revision"].split(".")[0],version[0])
        self.assertEqual(json.loads(pair[0]),[p["source"] for p in cfg["plugins"]])
        prior=json.loads((self.root/"rules.previous.json").read_bytes())
        self.assertEqual(json.loads(pair[1]),[SAMPLE] if prior==PLUGIN else [])

    def test_denied_second_replace(self):
        self.setup_account()
        before=self.seed()
        replace=Path.replace
        def deny(path,target):
            if target==self.root/"rules.json":
                raise PermissionError("synthetic sharing violation")
            return replace(path,target)
        with patch.object(Path,"replace",deny), self.assertRaises(PermissionError):
            change(self.app,self.key,"save",before["revision"])
        self.assertTrue((self.root/JOURNAL).is_file())
        self.assertIsNone(intake(self.root,dict(room="group:1:2",text="/local demo")))
        self.check(self.read(),EXAMPLE)
        self.assertEqual(self.read(),before)
        self.check(change(self.app,self.key,"save",before["revision"]),PLUGIN)

    def test_save_and_restore_exit_matrix(self):
        for op in ("save","restore"):
            for point in (JOURNAL,"rules.previous.json","rules.json","before","after"):
                with self.subTest(op=op,point=point):
                    self.setup_account()
                    old=self.seed()
                    if op=="restore":
                        old=change(self.app,self.key,"save",old["revision"])
                    self.stop(op,point)
                    committed=point=="after"
                    expected=(PLUGIN if op=="save" else EXAMPLE) if committed else old["rules"]
                    self.assertEqual(load_rules(self.root),expected)
                    cfg=self.read()
                    self.check(cfg,expected)
                    if committed:
                        with self.assertRaises(Conflict):
                            change(self.app,self.key,"restore",old["revision"])
                    else:
                        self.assertEqual(cfg,old)
                    prior=old["rules"] if committed else ([] if op=="save" else EXAMPLE)
                    restored=change(self.app,self.key,"restore",cfg["revision"])
                    self.check(restored,prior)
                    self.check(change(self.app,self.key,"restore",restored["revision"]),expected)

    def test_first_write_and_interrupted_recovery(self):
        self.setup_account()
        self.stop("save","rules.json")
        self.assertEqual(self.read(),self.first)
        for name in ("rules.json","rules.previous.json"):
            self.assertFalse((self.root/name).exists())
        old=self.seed()
        self.stop("save","before")
        self.stop("recover","rules.previous.json")
        self.assertEqual(self.read(),old)
        self.check(self.read(),EXAMPLE)

    def test_readonly_and_missing_db(self):
        self.setup_account()
        self.stop("save","after")
        self.assertEqual(self.app.snapshot()["accounts"][0]["rules"],-1)
        self.assertTrue((self.root/JOURNAL).exists())
        (self.root/"editor.sqlite3").rename(self.root/"unavailable")
        with self.assertRaises(ValueError):
            self.read()
        self.assertFalse((self.root/"editor.sqlite3").exists())
        self.assertIsNone(intake(self.root,dict(room="group:1:2",text="demo")))

    def test_corrupt_log_blocks_intake(self):
        self.setup_account()
        self.stop("save","before")
        (self.root/JOURNAL).write_bytes(b"broken")
        self.assertIsNone(intake(self.root,dict(room="group:1:2",text="demo")))
        with self.assertRaises(ValueError):
            self.read()
        self.assertTrue((self.root/JOURNAL).exists())


if __name__=="__main__":
    crash(Path(sys.argv[1]),*sys.argv[2:])
