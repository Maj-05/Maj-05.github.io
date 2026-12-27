"""Synthetic sessions, no network. A ready connection cannot prove continuity."""
from pathlib import Path
import json
import sqlite3
import sys
import tempfile
import time
from contextlib import closing

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'dot'))
from diagnostics import RECOVERY_NOTICE
from link_console import Console
from relay import Relay
from test_relay import CFG, MockPeer, MockSite, event


def exercise(replay):
    with tempfile.TemporaryDirectory() as folder, closing(sqlite3.connect(':memory:')) as db:
        root=Path(folder)/CFG['bot']
        root.mkdir(mode=0o700)
        cfg=dict(CFG,mode='read',protocol='ws',port=7001,path='/',origin='https://demo.invalid')
        (root/'profile.json').write_text(json.dumps(cfg))
        app=Console(Path(folder))
        site=MockSite()
        def check(state):
            (root/'status.json').write_text(json.dumps(dict(state=state,checked=int(time.time()))))
            report=app.dispatch('diagnostics',{})
            assert report['accounts'][0]['checks'][-1]['code']==state
            assert any(row['value']=='消息完整性未知' and row['hint']==RECOVERY_NOTICE
                       for row in report['checks'])
        first=Relay(cfg,db,site,MockPeer(event()))
        original=event()
        first.receive(original)
        first.receive(original)
        check('adapter_closed')
        gap=dict(event(),message_id=-42)
        second=Relay(cfg,db,site,MockPeer(event()))
        second.receive(original)
        if replay:
            second.receive(gap)
        second.receive(dict(event(),message_id=-43))
        check('ready')
        seen=[item['messageId'] for path,item in site.calls if path=='v2/inbox']
        assert seen==['-41','-41']+(['-42'] if replay else [])+['-43']
        print('PASS replay=',replay,'forwarded=',seen,'completeness unknown')


exercise(False)
exercise(True)
