"""Synthetic one-shot wizard tests. No real account directory or adapter."""
import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch, Mock

from relay import Offline
from test_relay import CFG
from wizard import Wizard, complete, plan

LOCAL=dict(bot=CFG["bot"],owner=CFG["owner"],groups=CFG["groups"],protocol="ws",
           port=3001,path="/",origin="https://demo.example.org",kind="local")


class SetupTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory(prefix="初次 配置 ")
        self.addCleanup(temp.cleanup)
        self.home=Path(temp.name)/"data"
        self.app=Wizard(self.home,False)
        self.cfg=plan(self.home,False,LOCAL)
        self.peer=Mock()

    def apply(self,answer="TRUST"):
        with contextlib.redirect_stdout(io.StringIO()),patch("builtins.input",return_value=answer), \
             patch("getpass.getpass",side_effect=[CFG["credential"],CFG["sites"],CFG["token"]]):
            return complete(self.home,self.cfg,lambda cfg:contextlib.nullcontext(self.peer))

    def test_preview_validation(self):
        for edit in ({"token":"no"},{"path":"//host"},{"port":False},{"port":65536},
                     {"origin":"http://demo.example.org"},{"origin":"https://demo.invalid"},
                     {"bot":"../"},{"groups":["300","300"]},{"owner":LOCAL["bot"]},
                     {"protocol":"udp"},{"kind":"other"}):
            self.assertIn("error",self.app.dispatch("review",dict(LOCAL,**edit)))
        self.assertFalse(self.home.exists())

    def test_sample_only(self):
        app=Wizard(self.home,True)
        self.assertIn("error",app.dispatch("review",LOCAL))
        data=dict(LOCAL,kind="sample",protocol="sse",path="/api/")
        with patch("wizard.available",side_effect=AssertionError()):
            result=app.dispatch("review",data)
            self.assertEqual(result["path"],"/api")
            self.assertEqual(app.dispatch("finish",dict(data,receipt=result["receipt"]))["result"],"simulated")
        self.assertIsNone(app.pending)
        self.assertFalse(self.home.exists())

    def test_receipt_bound_to_session_and_parameters(self):
        proof=self.app.dispatch("review",LOCAL)["receipt"]
        data=dict(LOCAL,receipt=proof)
        self.assertIn("error",Wizard(self.home,False).dispatch("finish",data))
        self.assertIn("error",self.app.dispatch("finish",dict(data,port=3002)))
        self.assertEqual(self.app.dispatch("finish",data)["result"],"terminal")
        self.assertEqual(self.app.pending,self.cfg)
        with self.assertRaises(ValueError):
            self.app.dispatch("finish",data)
        self.assertFalse(self.home.exists())

    def test_expired(self):
        proof=self.app.dispatch("review",LOCAL)["receipt"]
        self.app.deadline=0
        with self.assertRaises(ValueError):
            self.app.dispatch("finish",dict(LOCAL,receipt=proof))
        self.assertIsNone(self.app.pending)

    def test_cancel(self):
        self.app.dispatch("review",LOCAL)
        self.app.dispatch("exit",{})
        self.assertIsNone(self.app.pending)
        self.assertFalse(self.apply("no"))
        self.peer.online.assert_not_called()
        self.assertFalse(self.home.exists())

    def test_conflict_after_review(self):
        proof=self.app.dispatch("review",LOCAL)["receipt"]
        root=self.home/LOCAL["bot"]
        self.home.mkdir(mode=0o700)
        root.mkdir()
        old=root/"profile.json"
        old.write_bytes(b"keep")
        self.assertIn("error",self.app.dispatch("finish",dict(LOCAL,receipt=proof)))
        with self.assertRaises(ValueError):
            self.apply()
        self.assertEqual(old.read_bytes(),b"keep")
        self.peer.online.assert_not_called()

    def test_wrong_identity(self):
        self.peer.online.side_effect=Offline("wrong_account")
        with self.assertRaises(Offline):
            self.apply()
        self.assertFalse(self.home.exists())

    def test_write_and_race(self):
        self.assertTrue(self.apply())
        self.peer.online.assert_called_once_with(LOCAL["bot"])
        profile=self.home/LOCAL["bot"]/"profile.json"
        first=profile.read_bytes()
        self.assertEqual(json.loads(first)["mode"],"ids")
        with self.assertRaises(ValueError):
            self.apply()
        self.assertEqual(profile.read_bytes(),first)

    def test_publish_error(self):
        with patch("wizard.os.link",side_effect=OSError),self.assertRaises(OSError):
            self.apply()
        self.assertFalse((self.home/LOCAL["bot"]).exists())
