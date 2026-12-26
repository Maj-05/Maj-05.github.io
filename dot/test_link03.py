import contextlib
import json
from pathlib import Path
import sqlite3
import tempfile
import time
import unittest
from unittest.mock import patch

import gateway
from link_console import Console, rpc
from link_sdk import compile_plugin, parse, build
from link_rules import EXAMPLE, load_rules
from relay import Offline
from test_relay import CFG, MockSite, MockPeer, event, REF, DRAFT

SAMPLE=Path(__file__).with_name("sample.link.json")


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name)/CFG["bot"]
        self.root.mkdir(mode=0o700)
        (self.root/"profile.json").write_text(json.dumps(dict(CFG,protocol="ws")))
        self.app=Console(self.root.parent)
        self.key=next(iter(self.app.roots()))

    def test_future_editor_is_untouched(self):
        dbfile=self.root/"editor.sqlite3"
        with contextlib.closing(sqlite3.connect(dbfile)) as db:
            db.execute("PRAGMA user_version=77")
        before=dbfile.read_bytes()
        with self.assertRaises(ValueError):
            self.app.dispatch("config",dict(id=self.key))
        with self.assertRaises(ValueError):
            load_rules(self.root)
        self.assertEqual(dbfile.read_bytes(),before)

    def test_incomplete_schema_is_not_rebuilt(self):
        dbfile=self.root/"editor.sqlite3"
        with contextlib.closing(sqlite3.connect(dbfile)) as db:
            db.execute("CREATE TABLE generation (id INTEGER PRIMARY KEY, value TEXT)")
        before=dbfile.read_bytes()
        with self.assertRaises(ValueError):
            self.app.dispatch("config",dict(id=self.key))
        self.assertEqual(dbfile.read_bytes(),before)

    def test_missing_catalog_database(self):
        (self.root/"rules.previous.json").write_text("[]")
        with self.assertRaises(ValueError):
            self.app.dispatch("config",dict(id=self.key))
        self.assertFalse((self.root/"editor.sqlite3").exists())

    def test_invalid_previous_rules_abort_upgrade(self):
        cfg=self.app.dispatch("config",dict(id=self.key))
        self.app.dispatch("save",dict(id=self.key,revision=cfg["revision"],source=json.dumps(EXAMPLE),confirm="SAVE"))
        dbfile=self.root/"editor.sqlite3"
        with contextlib.closing(sqlite3.connect(dbfile)) as db:
            db.execute("PRAGMA user_version=0")
            db.execute("DROP TABLE plugin_history")
        (self.root/"rules.previous.json").write_text("{}")
        with self.assertRaises(ValueError):
            self.app.dispatch("config",dict(id=self.key))
        with contextlib.closing(sqlite3.connect(dbfile)) as db:
            self.assertEqual(db.execute("PRAGMA user_version").fetchone(),(0,))
            self.assertIsNone(db.execute("SELECT 1 FROM sqlite_master WHERE name='plugin_history'").fetchone())
        self.assertEqual(load_rules(self.root),EXAMPLE)

    def test_sdk(self):
        self.assertEqual(compile_plugin(parse(SAMPLE.read_text(encoding="utf8")))["passed"],3)
        self.assertEqual(len(build([SAMPLE])),2)
        with self.assertRaises(ValueError):
            build([SAMPLE,SAMPLE])
        with self.assertRaises(ValueError):
            parse('{"rules":[],"rules":[]}')
        with self.assertRaises(ValueError):
            compile_plugin([dict(EXAMPLE[0],command="exec")])

    def test_conflict(self):
        extra=self.root/"extra.json"
        extra.write_text(json.dumps([dict(EXAMPLE[0],match="DEMO")]))
        with self.assertRaisesRegex(ValueError,"冲突"):
            build([SAMPLE,extra])

    def test_sdk_requires_tests(self):
        doc=parse(SAMPLE.read_text(encoding="utf8"))
        doc["tests"].pop()
        with self.assertRaises(ValueError):
            compile_plugin(doc)
        doc["tests"][0]["output"]="invalid"
        with self.assertRaises(ValueError):
            compile_plugin(doc)

    def test_revision_and_restore(self):
        current=self.app.dispatch("config",{"id":self.key})
        args=dict(id=self.key,source=json.dumps(EXAMPLE),revision=current["revision"],confirm="SAVE")
        saved=self.app.dispatch("save",args)
        self.assertEqual(load_rules(self.root),EXAMPLE)
        with self.assertRaises(ValueError):
            self.app.dispatch("save",args)
        with self.assertRaises(ValueError):
            self.app.dispatch("save",dict(args,revision=saved["revision"],source="broken"))
        self.assertEqual(load_rules(self.root),EXAMPLE)
        self.app.dispatch("restore",dict(args,revision=saved["revision"],source=""))
        self.assertEqual(load_rules(self.root),[])

    def test_stale_after_restore(self):
        other=Console(self.root.parent)
        old=other.dispatch("config",{"id":self.key})
        request=dict(id=self.key,source=json.dumps(EXAMPLE),revision=old["revision"],confirm="SAVE")
        saved=self.app.dispatch("save",request)
        restored=self.app.dispatch("restore",dict(request,revision=saved["revision"],source=""))
        self.assertEqual(old["rules"],restored["rules"])
        self.assertNotEqual(old["revision"],restored["revision"])
        for op in ("restore","save"):
            with self.assertRaises(ValueError):
                other.dispatch(op,dict(request,source="" if op=="restore" else request["source"]))
        self.assertEqual(load_rules(self.root),[])

    def test_plugin_combination_preview(self):
        source=SAMPLE.read_text(encoding="utf8")
        rules=parse(source)["rules"]
        args=dict(source=json.dumps(rules),plugins=[source])
        self.assertEqual(self.app.dispatch("preview",args)["rules"],rules)
        extra=dict(name="collision",scope="all",match="查",action="block")
        for bad in [dict(args,plugins=[source,source]),dict(args,source="[]"),
                    dict(args,source=json.dumps(rules+[extra]))]:
            with self.assertRaises(ValueError):
                self.app.dispatch("preview",bad)
        self.assertFalse((self.root/"rules.json").exists())

    def test_plugin_executable_rejected(self):
        payload=parse(SAMPLE.read_text(encoding="utf8"))
        for field in ("script","entrypoint","url"):
            with self.assertRaises(ValueError):
                self.app.dispatch("compile",{"source":json.dumps(dict(payload,**{field:"x"}))})

    def test_catalog_restart_and_undo(self):
        source=SAMPLE.read_text(encoding="utf8")
        old=self.app.dispatch("config",dict(id=self.key))
        req=dict(id=self.key,revision=old["revision"],confirm="SAVE",source="[]",plugins=[source])
        self.app.dispatch("save",req)
        reopened=Console(self.root.parent)
        cfg=reopened.dispatch("config",dict(id=self.key))
        self.assertEqual(cfg["plugins"][0]["source"],source)
        self.assertEqual(cfg["rules"],[])
        with self.assertRaises(ValueError):
            reopened.dispatch("save",dict(req,plugins=[]))
        restored=reopened.dispatch("restore",dict(id=self.key,revision=cfg["revision"],source="",confirm="SAVE"))
        self.assertEqual(restored["plugins"],[])
        self.assertEqual(restored["rules"],[])

    def test_catalog_rejects_invalid_save(self):
        source=SAMPLE.read_text(encoding="utf8")
        old=self.app.dispatch("config",dict(id=self.key))
        for files in [[source,source],["x"*65536],["[]"],["{}"],[None]]:
            with self.assertRaises(ValueError):
                self.app.dispatch("save",dict(id=self.key,revision=old["revision"],confirm="SAVE",
                                              source=json.dumps(EXAMPLE),plugins=files))
            self.assertEqual(old,self.app.dispatch("config",dict(id=self.key)))

    def test_catalog_retests_on_save(self):
        source=SAMPLE.read_text(encoding="utf8")
        old=self.app.dispatch("config",dict(id=self.key))
        rules=parse(source)["rules"]+[dict(name="conflict",match="查",scope="all",action="block")]
        with self.assertRaises(ValueError):
            self.app.dispatch("save",dict(id=self.key,revision=old["revision"],confirm="SAVE",
                                          source=json.dumps(rules),plugins=[source]))
        self.assertEqual(load_rules(self.root),[])

    def test_write_failure(self):
        cfg=self.app.dispatch("config",{"id":self.key})
        args=dict(id=self.key,source=json.dumps(EXAMPLE),revision=cfg["revision"],confirm="SAVE")
        with patch("pathlib.Path.replace",side_effect=OSError), self.assertRaises(OSError):
            self.app.dispatch("save",args)
        self.assertFalse((self.root/"rules.json").exists())

    def test_sample_isolation_and_mcp(self):
        app=Console(self.root.parent,True)
        cfg=app.dispatch("config",{"id":"demo-01"})
        app.dispatch("save",dict(id=cfg["id"],revision=cfg["revision"],source="[]",confirm="SAVE"))
        self.assertEqual(app.dispatch("config",{"id":"demo-02"})["rules"],EXAMPLE)
        for name in ("config","save","restore","compile"):
            self.assertIn("error",rpc(app,{"id":1,"jsonrpc":"2.0","method":"tools/call",
                                        "params":{"name":"luce_"+name}}))

    def test_reconnect_poll_recovered(self):
        site=MockSite()
        msg=event()
        peer=MockPeer(msg)
        attempts=[]
        @contextlib.contextmanager
        def fake_connect(config):
            attempts.append(1)
            if len(attempts)==1:
                def read(_):
                    if not site.calls or site.calls[-1][0]!="v2/inbox":
                        return msg
                    raise ConnectionError()
                peer.read=read
            else:
                site.reply=dict(draft=DRAFT,ref=REF,room="private:100:200",message_id="-41",body="fixture")
                def stop(_):
                    raise KeyboardInterrupt()
                peer.read=stop
            yield peer
        with patch.object(gateway,"connect",fake_connect),patch.object(gateway,"Site",return_value=site), \
             patch.object(gateway.time,"sleep") as sleep:
            gateway.run(self.root,dict(CFG,origin="https://one.invalid"))
        self.assertEqual(len(attempts),2)
        sleep.assert_called_once_with(2)
        self.assertEqual(len(peer.sent),1)
        self.assertEqual(site.calls[-1][1]["state"],"sent")

    def test_backoff_limit_and_wrong_account(self):
        with patch.object(gateway,"connect",side_effect=[ConnectionError() for _ in range(7)]+[Offline("wrong_account")]), \
             patch.object(gateway.time,"sleep") as sleep, self.assertRaises(Offline):
            gateway.run(self.root,dict(CFG,origin="https://one.invalid"))
        self.assertEqual([v.args[0] for v in sleep.call_args_list],[2,4,8,16,32,60,60])

    def test_no_default_or_unsafe_origin(self):
        from relay import Site
        for url in (None, "http://one.invalid","https://one.invalid/to","https://a@one.invalid",
                    "https://one.invalid?token", "https://one.invalid:9000"):
            with self.assertRaises(ValueError):
                Site(dict(CFG, origin=url))
        self.assertEqual(Site(dict(CFG, origin="https://one.invalid")).origin,"https://one.invalid")
