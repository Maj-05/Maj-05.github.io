"""Offline regression against exact, previously published source archives."""
from contextlib import closing
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest
import zipfile
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"dot"))
from link_console import Console
from rule_store import schema_version

ARCHIVES={
    "0.5.0-rc.1":"ec8f183f65a868aad060e9e6676d7873abbf8b02fe9e37734dd99a24aec69f41",
    "0.5.0-rc.2":"f1550d1f4a7b0f10303fe5d2965b10813e6ad58b01e78d24b5c57ece215284df",
    "0.7.0-rc.1":"a99427bca27905aac6e5113f986bd6ef9afe218b568822637e92a830dced6ff9",
    "0.9.0-rc.1":"6c8b26b68f7b2097f2d116be3fdfe0abf521c80a851c23c295d06371108f1ae5",
}

# Each subprocess runs one copy of the old code, isolated from the new imports.
BOOT=r"""
import json,sys,sqlite3,os,time
from pathlib import Path
sys.path.insert(0,sys.argv[1])
from link_console import Console
from test_relay import CFG
from relay import Relay
home=Path.cwd()/"accounts"
root=home/"100"
"""
SEED=BOOT+r"""
home.mkdir(mode=0o700)
root.mkdir(mode=0o700)
cfg=dict(CFG,protocol="ws",port=3001,path="",origin="https://upgrade.invalid")
(root/"profile.json").write_text(json.dumps(cfg))
(root/"pause-inbox").touch()
db=sqlite3.connect(root/"routes.sqlite3")
Relay(cfg,db,None,None)
db.execute("INSERT INTO routes VALUES(?,?,?,?,?,?,?,?)",("ref","1","room","200",1,cfg["device"],"200",int(time.time())+3600))
db.commit()
db.close()
app=Console(home)
key,=app.roots()
old=app.dispatch("config",dict(id=key))
source=(Path(sys.argv[1])/"sample.link.json").read_text(encoding="utf8")
for suffix in ("before","current"):
    plugin=json.loads(source)
    plugin["id"]="fixture."+suffix
    rules=plugin["rules"]+[dict(scope="all",name=suffix,match="demo-"+suffix,action="mask")]
    old=app.dispatch("save",dict(id=key,source=json.dumps(rules),plugins=[json.dumps(plugin)],
                                  confirm="SAVE",revision=old["revision"]))
"""
CRASH=BOOT+r"""
import rule_store
real=rule_store.upgrade_editor
def interrupted(db):
    real(db)
    os._exit(77)
import link_console
link_console.upgrade_editor=interrupted
app=Console(home)
app.dispatch("config",dict(id=next(iter(app.roots()))))
"""
OLD_READ=BOOT+r"""
app=Console(home)
cfg=app.dispatch("config",dict(id=next(iter(app.roots()))))
if cfg["plugins"][0]["plugin"]!="fixture.current@1.0.0" or cfg["rules"][-1]["name"]!="current":
    sys.exit(9)
"""


def snapshot(root):
    files={p.name:p.read_bytes() for p in root.iterdir() if not p.name.startswith("editor.sqlite3")}
    with closing(sqlite3.connect(root/"editor.sqlite3")) as db:
        tables={k:db.execute(f"SELECT * FROM {k}").fetchall() for k in ("catalogs","generation")}
        if db.execute("SELECT 1 FROM sqlite_master WHERE name='plugin_history'").fetchone():
            tables["history"]=db.execute("SELECT * FROM plugin_history ORDER BY seq").fetchall()
        return files,tables,schema_version(db)


class Upgrade(unittest.TestCase):
    def check_release(self,version,archive):
        with tempfile.TemporaryDirectory(prefix="升级 演练 ") as tmp:
            base=Path(tmp)
            data=archive.read_bytes()
            self.assertEqual(hashlib.sha256(data).hexdigest(),ARCHIVES[version])
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                z.extractall(base)
            legacy=base/("Luce-Link-"+version)/"dot"
            home=base/"accounts"
            root=home/"100"

            def run(code,path,rc=0):
                p=subprocess.run([sys.executable,"-I","-B","-c",code,str(path)],cwd=base,timeout=20,
                                 env=dict(os.environ,HOME=tmp,USERPROFILE=tmp))
                self.assertEqual(p.returncode,rc)

            run(SEED,legacy)
            original=snapshot(root)
            self.assertEqual(original[2],0)
            shutil.copytree(home,base/"backup")
            run(CRASH,ROOT/"dot",77)
            self.assertEqual(snapshot(root),original)
            app=Console(home)
            key,=app.roots()
            with patch.object(app,"validate_catalog",side_effect=ValueError),self.assertRaises(ValueError):
                app.dispatch("config",dict(id=key))
            self.assertEqual(snapshot(root),original)
            cfg=app.dispatch("config",dict(id=key))
            self.assertEqual(cfg["rules"][-1]["name"],"current")
            self.assertEqual(cfg["plugins"][0]["plugin"],"fixture.current@1.0.0")
            upgraded=snapshot(root)
            self.assertEqual(upgraded[2],1)
            self.assertEqual(upgraded[0],original[0])
            self.assertEqual(upgraded[1],dict({"history":[]},**original[1]))
            self.assertEqual(Console(home).dispatch("config",dict(id=key)),cfg)
            self.assertEqual(snapshot(root),upgraded)
            for expected in ("before","current"):
                cfg=app.dispatch("restore",dict(id=key,revision=cfg["revision"],confirm="SAVE",source=""))
                self.assertEqual(cfg["rules"][-1]["name"],expected)
                self.assertEqual(cfg["plugins"][0]["plugin"],"fixture."+expected+"@1.0.0")
            self.assertEqual(snapshot(root)[0],original[0])
            saved=app.dispatch("save",dict(id=key,source="[]",plugins=[],confirm="SAVE",revision=cfg["revision"]))
            back=app.dispatch("restore",dict(id=key,source="",confirm="SAVE",revision=saved["revision"]))
            for field in ("plugins","rules"):
                self.assertEqual(back[field],cfg[field])
            expected_files=dict(original[0])
            expected_files["rules.previous.json"]=b"[]\n"
            self.assertEqual(snapshot(root)[0],expected_files)
            self.assertEqual(snapshot(root)[1]["catalogs"][0][2],"[]")
            home.rename(base/"new-copy")
            shutil.copytree(base/"backup",home)
            run(OLD_READ,legacy)
            self.assertEqual(snapshot(root),original)
            print("PASS",version,"legacy seed, interrupted upgrade, rollback, retry, data parity, restore, downgrade")


if __name__=="__main__":
    archives=Path(sys.argv[1])
    for version in ARCHIVES:
        Upgrade().check_release(version,archives/f"Luce-Link-{version}-source.zip")
