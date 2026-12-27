import io
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sqlite3
import tempfile
import threading
import time
import unittest


from gateway import Offline, LIMIT, connect, endpoint, frames, exclusive, save
from relay import Relay
from test_relay import CFG, MockSite, event, DRAFT, REF


class GatewayTests(unittest.TestCase):
    def test_http_diagnostic_sources(self):
        from gateway import StreamPeer
        class Handler(BaseHTTPRequestHandler):
            protocol_version="HTTP/1.1"
            def log_message(self,*args):
                pass
            def do_GET(self):
                self.send_error(401 if self.path.startswith("/auth") else 404)
            def do_POST(self):
                self.send_error(403)
        with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
            threading.Thread(target=server.serve_forever,kwargs=dict(poll_interval=.02),daemon=True).start()
            try:
                cfg=dict(CFG,port=server.server_port,protocol="sse",path="/missing")
                for path,protocol,code in [("/missing","sse","stream_http_404"),("/auth","sse","stream_http_401"),
                                           ("/auth","ws","ws_http_401"),("/missing","ws","ws_http_404")]:
                    with self.assertRaisesRegex(Offline,"^"+code+"$"),connect(dict(cfg,protocol=protocol,path=path)):
                        self.fail()
                Handler.protocol_version="HTTP/1.0"
                with self.assertRaisesRegex(Offline,"ws_handshake_invalid"),connect(dict(cfg,protocol="ws")):
                    self.fail()
                with self.assertRaisesRegex(Offline,"action_http_403"):
                    StreamPeer(cfg).call("get_status")
            finally:
                server.shutdown()

    def test_queue_overflow_and_stream_idle(self):
        from gateway import StreamPeer
        from unittest.mock import Mock
        cfg=dict(CFG,port=12345,path="")
        for stream,code in [(io.BytesIO(b'data: {"post_type":"message"}\n\n'*101),"onebot_busy"),
                            (io.BytesIO(b""),"stream_closed")]:
            peer=StreamPeer(cfg)
            peer.pump(stream)
            for operation in (lambda:peer.read(0),lambda:peer.call("get_status")):
                with self.assertRaisesRegex(Offline,code):
                    operation()
        peer=StreamPeer(cfg)
        stream=Mock()
        stream.readline.side_effect=TimeoutError()
        peer.pump(stream)
        with self.assertRaisesRegex(Offline,"stream_timeout"):
            peer.read(0)

    def test_adapter_and_site_network_errors(self):
        from unittest.mock import patch
        from urllib.error import URLError, HTTPError
        from relay import Site
        cfg=dict(CFG,port=12345,protocol="sse",path="",origin="https://demo.invalid")
        for err,code in [(ConnectionRefusedError(),"adapter_refused"),(TimeoutError(),"adapter_timeout"),
                         (ConnectionResetError(),"adapter_closed")]:
            with patch("http.client.HTTPConnection.request",side_effect=err), self.assertRaisesRegex(Offline,code),connect(cfg):
                self.fail()
        site=Site(cfg)
        for err,code in [(TimeoutError(),"site_timeout"),(URLError(TimeoutError()),"site_timeout"),
                         (URLError("private"),"site_unreachable"),
                         (HTTPError(cfg["origin"],502,"private",{},io.BytesIO(b'bad gateway')),"site_http_502")]:
            with patch.object(site.opener,"open",side_effect=err), self.assertRaisesRegex(Offline,code):
                site("v2/inbox",{})

    def test_parser(self):
        sample = b': ping\r\n\r\nid: 13\ndata: {"post_type":"message",\ndata: "x":1}\n\ndata: {"post_type":"notice"}'
        self.assertEqual(list(frames(io.BytesIO(sample))), [{"post_type":"message","x":1}])
        for data in [b"data: []\n\n", b"a"*(LIMIT+1)]:
            with self.assertRaises(Offline):
                list(frames(io.BytesIO(data)))

    def test_destinations(self):
        for bad in ["//example.org", "/../", "/hello?x", "https://example.org", "/a\nb", "/%2F"]:
            with self.assertRaises(ValueError):
                endpoint("sse",3000,bad)
        for port in (0,-1,65536,True):
            with self.assertRaises(ValueError):
                endpoint("ws",port,"/")
        self.assertEqual(endpoint("sse",3000,"/api/")["path"],"/api")

    def test_isolation(self):
        with tempfile.TemporaryDirectory() as d:
            a,b = Path(d)/"a",Path(d)/"b"
            a.mkdir()
            b.mkdir()
            with exclusive(a), exclusive(b):
                with self.assertRaises(Offline), exclusive(a):
                    self.fail()
            with exclusive(a):
                save(a,{**CFG,**endpoint("ws",3001,"")})
                self.assertFalse((b/"profile.json").exists())
                with self.assertRaises(ValueError):
                    save(a,{**CFG, "token":"no"})
                self.assertEqual(json.loads((a/"profile.json").read_text())["device"],CFG["device"])

    def server(self):
        self.msg=event()
        self.sent=[]
        self.paths=[]
        self.stop=threading.Event()
        self.notice=threading.Event()
        case=self

        class Handler(BaseHTTPRequestHandler):
            protocol_version="HTTP/1.1"

            def log_message(self,*a):
                pass

            def auth(self):
                case.paths.append(self.path)
                if self.headers.get("Authorization") != "Bearer "+CFG["token"]:
                    self.send_error(401)
                    return False
                return True

            def do_GET(self):
                if not self.auth():
                    return
                if self.path != "/api/_events":
                    self.send_response(302)
                    self.send_header("Location","/leak")
                    self.send_header("Content-Length","0")
                    self.end_headers()
                    return
                self.send_response(200)
                self.send_header("Content-Type","text/event-stream; charset=utf-8")
                self.end_headers()
                self.wfile.write(b": ping\n\nid: 12\ndata: "+json.dumps(case.msg).encode()+b"\n\n")
                while not case.stop.wait(.01):
                    if case.notice.is_set():
                        msg=dict(case.msg,post_type="notice",notice_type="friend_recall")
                        self.wfile.write(b"data: "+json.dumps(msg).encode()+b"\n\n")
                        case.notice.clear()
                self.close_connection=True

            def do_POST(self):
                if not self.auth():
                    return
                args=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                action=self.path.split("/")[-1]
                if action.startswith("send_"):
                    case.sent.append(args)
                data={"get_login_info":{"user_id":100},"get_status":{"online":True},
                      "get_msg":case.msg,"send_private_msg":{"message_id":-42}}[action]
                body=json.dumps(dict(status="ok",retcode=0,data=data)).encode()
                self.send_response(200)
                self.send_header("Content-Length",str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
        threading.Thread(target=server.serve_forever,kwargs=dict(poll_interval=.03),daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.addCleanup(self.stop.set)
        return {**CFG, **endpoint("sse",server.server_port,"/api")}

    def test_auth_and_redirect(self):
        cfg=self.server()
        for change in (dict(token="a"*40),dict(path="/other")):
            with self.assertRaises(Offline),connect({**cfg,**change}):
                self.fail()
        self.assertEqual(self.paths,["/api/_events","/other/_events"])

    def test_ws_adapter(self):
        from websockets.sync.server import serve
        def fake(ws):
            if ws.request.headers["Authorization"] != "Bearer "+CFG["token"]:
                return
            for raw in ws:
                cmd=json.loads(raw)
                data={"get_login_info":{"user_id":100},"get_status":{"online":True}}[cmd["action"]]
                ws.send(json.dumps(dict(echo=cmd["echo"],status="ok",retcode=0,data=data)))
        with serve(fake,"127.0.0.1",0) as server:
            thread=threading.Thread(target=server.serve_forever,daemon=True)
            thread.start()
            try:
                target=endpoint("ws",server.socket.getsockname()[1],"/")
                with connect(dict(target,token=CFG["token"])) as peer:
                    peer.online("100")
                    with self.assertRaises(Offline):
                        peer.call("delete_msg")
            finally:
                server.shutdown()
                thread.join(2)

    def test_closed(self):
        with connect(self.server()) as peer:
            peer.read(1)
            self.stop.set()
            self.assertTrue(peer.closed.wait(2))
            with self.assertRaises(Offline):
                peer.call("get_status")

    def test_sse(self):
        self.exercise(False)

    def test_recalled(self):
        self.exercise(True)

    def exercise(self,recall):
        cfg=self.server()
        site=MockSite()
        db=sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        with connect(cfg) as peer:
            with self.assertRaisesRegex(Offline,"wrong_account"):
                peer.online("111")
            with self.assertRaises(Offline):
                peer.call("delete_msg")
            runner=Relay(cfg,db,site,peer)
            runner.ready()
            runner.receive(peer.events.popleft() if peer.events else peer.read(2))
            runner.poll()
            self.assertEqual(self.sent,[])
            site.reply=dict(draft=DRAFT,ref=REF,room="private:100:200",message_id="-41",body="合成样例")
            if recall:
                self.notice.set()
                for _ in range(100):
                    if not peer.incoming.empty():
                        break
                    time.sleep(.01)
                self.assertFalse(peer.incoming.empty())
            runner.poll()
            runner.poll()
            self.assertEqual(len(self.sent),0 if recall else 1)
            self.assertEqual(site.calls[-1][1]["state"],"failed" if recall else "sent")
            if self.sent:
                self.assertEqual(self.sent[0]["user_id"],200)
                self.assertEqual(self.sent[0]["message"][1]["data"]["text"],"合成样例")
            self.assertFalse(any("?" in path for path in self.paths))


if __name__=="__main__":
    unittest.main()
