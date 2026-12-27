"""Local console and read-only stdio MCP. No chat, secrets or outbound network."""
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, HTTPServer, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import sys
import time
import sqlite3
from contextlib import closing
import threading
import plugin_center as hub
from link_sdk import atomic, compile_plugin, parse, revision
from link_rules import EXAMPLE, apply, load_rules, read_locked
from rule_store import prepare, recover, JOURNAL, upgrade_editor
from relay import QQ_ID, validate

TIPS = {
    "ready":"连接检查正常。仍需单独核对每次回复的回执。",
    "wrong_account":"登录账号不匹配。请核对 QQ 客户端与当前配置。",
    "subscription_missing":"请检查原站点的收件订阅是否过期。",
    "connection_error":"请检查本机端口、路径和 OneBot 令牌。",
    "invalid":"配置读取失败。请在私人终端核对账号和目录权限。",
    "stopped":"网关已停止，可在私人终端重新启动。",
    "stale":"超过 90 秒没有新记录。请检查网关进程。",
    "idle":"没有运行记录。可先用 check 核对连接。",
    "error":"连接异常。请使用 check 核对站点和接入端。"
}


def alias(root):
    # Use random local device identity, never a digest of the QQ number.
    try:
        device = Console.read(root, "profile.json")["device"]
        return hashlib.sha256(("link:"+device).encode()).hexdigest()[:12]
    except (TypeError,KeyError,ValueError,OSError,RecursionError):
        return "invalid-" + str(root.stat().st_ino)


class Conflict(ValueError):
    pass


class Console:
    def __init__(self, home, sample=False):
        self.home, self.sample = home, sample
        self.pauses = set()
        self.lock = threading.Lock()
        self.samples = {}
        self.generations = {}
        self.catalogs = {}
        self.audit = {}
        self.hub_key=secrets.token_bytes(32)
        self.backups = {}

    def roots(self):
        if self.sample:
            return {"demo-01":None, "demo-02":None}
        if self.home.is_symlink() or not self.home.is_dir():
            return {}
        result={}
        duplicates=set()
        for p in sorted(self.home.iterdir()):
            if (QQ_ID.fullmatch(p.name) and not p.is_symlink() and p.is_dir()
                    and (p/"profile.json").is_file()):
                key=alias(p)
                if key in result:
                    duplicates.add(key)
                    previous=result.pop(key)
                    result["invalid-"+str(previous.stat().st_ino)]=previous
                if key in duplicates:
                    key="invalid-"+str(p.stat().st_ino)
                result[key]=p
        return result

    @staticmethod
    def read(root, name):
        path = root/name
        if path.is_symlink() or path.stat().st_size > 65536:
            raise ValueError()
        return json.loads(path.read_text(encoding="utf8"))

    def snapshot(self):
        rows = []
        for key,root in self.roots().items():
            state,age,wake = "idle",None,"idle"
            detail=None
            mode,transport,groups,count = "-", "-",0,0
            if self.sample:
                ok = key=="demo-01"
                state,age = ("ready",4) if ok else ("stale",152)
                mode,transport,groups = ("confirm","ws",2) if ok else ("read","sse",1)
                count,paused = len(self.samples.get(key,EXAMPLE)),key in self.pauses
            else:
                paused = (root/"pause-inbox").exists()
                try:
                    if os.name != "nt" and any(p.stat().st_mode & 0o077 for p in (self.home,root)):
                        raise ValueError()
                    cfg = validate(self.read(root,"profile.json"))
                    if cfg["bot"]!=root.name or cfg["protocol"] not in ("ws","sse"):
                        raise ValueError()
                    mode,transport,groups = cfg["mode"],cfg["protocol"],len(cfg["groups"])
                    if (root/"status.json").exists():
                        record = self.read(root,"status.json")
                        if not isinstance(record,dict):
                            raise ValueError()
                        age = int(time.time())-int(record["checked"])
                        from diagnostics import reason
                        state = record["state"] if record["state"] in TIPS else "error"
                        if state=="error" and isinstance(record["state"],str):
                            detail=reason(record["state"])
                        if age<0 or age>90 and state!="stopped":
                            state="stale"
                        if record.get("wake") in ("accepted","unconfirmed"):
                            wake=record["wake"]
                        if record.get("adapter_revision")!=cfg.get("adapter_revision"):
                            state,age,wake="idle",None,"idle"
                except (TypeError,ValueError,OSError,KeyError,RecursionError,OverflowError):
                    state="invalid"
                try:
                    count=len(load_rules(root,readonly=True))
                except (OSError,ValueError,RecursionError):
                    count=-1
            if key.startswith("invalid-"):
                state="invalid"
            rows.append(dict(id=key,mode=mode,transport=transport,groups=groups,rules=count,
                             state=state,age=age,wake=wake,paused=paused,tip=" · ".join(detail) if state=="error" and detail else TIPS[state]))
        return {"sample":self.sample,"accounts":rows}

    def validate_catalog(self, sources, rules):
        if (not isinstance(sources,list) or len(sources)>24 or
                len(json.dumps(sources,ensure_ascii=False).encode())>65536):
            raise ValueError()
        ids=set()
        entries=[]
        active=[]
        for source in sources:
            if not isinstance(source,str):
                raise ValueError()
            doc=parse(source)
            result=compile_plugin(doc)
            if not result["plugin"] or doc["id"] in ids:
                raise ValueError()
            ids.add(doc["id"])
            entries.append(dict(result,source=source))
            if all(rule in rules for rule in result["rules"]):
                active.append(source)
        if active:
            self.dispatch("preview",dict(source=json.dumps(rules,ensure_ascii=False),plugins=active))
        return entries

    def settings(self, op, data):
        key=data["id"]
        root=self.roots()[key]
        if not self.sample and (key.startswith("invalid-") or
                (os.name!="nt" and any(p.stat().st_mode & 0o077 for p in (self.home,root)))):
            raise ValueError()
        if root:
            cfg=validate(self.read(root,"profile.json"))
            if cfg["bot"]!=root.name or (root/"editor.sqlite3").is_symlink():
                raise ValueError()
            if ((root/JOURNAL).exists() or (root/"rules.previous.json").exists()) and not (root/"editor.sqlite3").exists():
                raise ValueError("缺少恢复数据库")
        with self.lock, closing(sqlite3.connect(root/"editor.sqlite3" if root else ":memory:",timeout=2)) as db:
            db.execute("BEGIN IMMEDIATE")
            if root:
                upgrading=upgrade_editor(db)
                recover(root,db)
            current=read_locked(root) if root else self.samples.get(key,EXAMPLE)
            backup=(root/"rules.previous.json").is_file() if root else key in self.backups
            if root:
                row=db.execute("SELECT value FROM generation WHERE id=1").fetchone()
                generation=row[0] if row else "initial"
                pair=db.execute("SELECT current,previous FROM catalogs WHERE id=1").fetchone()
                if bool(row)!=bool(pair) or (backup and not pair) or (pair and not (root/"rules.json").is_file()):
                    raise ValueError("规则与插件目录不完整")
                sources,previous=map(json.loads,pair) if pair else ([],[])
                if upgrading and pair:
                    if not backup:
                        raise ValueError("升级前请找回上一版规则")
                    prior_rules=self.read(root,"rules.previous.json")
                    revision(prior_rules)
                    self.validate_catalog(previous,prior_rules)
            else:
                generation=self.generations.get(key,"initial")
                sources,previous=self.catalogs.get(key,([],[]))
            entries=self.validate_catalog(sources,current)
            scope=[key,root.name if root else None]
            version=hub.stamp(scope,generation,current,sources)
            center=op=="center"
            action=data.get("action") if center else op
            name=""
            if center:
                fields={"id","action"}
                if action!="list":
                    fields.add("revision")
                    if action=="install":
                        fields.add("source")
                    elif action in ("enable","disable"):
                        fields.add("name")
                    elif action!="restore":
                        raise ValueError()
                    if "receipt" in data:
                        fields.add("receipt")
                if set(data)!=fields:
                    raise ValueError()
            if action not in ("config","list"):
                if not center and (set(data)-({"plugins"} if op=="save" else set())!={"id","revision","confirm","source"} or data["confirm"]!="SAVE"):
                    raise ValueError()
                if data["revision"]!=version:
                    raise Conflict()
                if action=="restore":
                    if not backup or (not center and data["source"]!=""):
                        raise ValueError()
                    rules=self.read(root,"rules.previous.json") if root else self.backups[key]
                    revision(rules)
                    candidate=previous
                elif center:
                    rules,candidate,name=hub.change(data,entries,current,sources)
                else:
                    rules=compile_plugin(parse(data["source"]))["rules"]
                    candidate=data.get("plugins",sources)
                before_state=hub.summary(entries,current)
                entries=self.validate_catalog(candidate,rules)
                after_state=hub.summary(entries,rules)
                if center:
                    if action!="restore":
                        hub.check_others(before_state,after_state,name)
                    proof=hub.proof(self.hub_key,version,action,name,rules,candidate)
                    if "receipt" not in data:
                        return dict(id=key,receipt=proof,before=before_state,after=after_state,name=name,
                                    added=sum(r not in current for r in rules),
                                    removed=sum(r not in rules for r in current),
                                    reordered=rules!=current and all(r in current for r in rules) and len(rules)==len(current),
                                    catalogChanged=sources!=candidate)
                    if data["receipt"]!=proof:
                        raise Conflict()
                if rules!=current or candidate!=sources:
                    before=generation
                    generation=secrets.token_hex(16)
                    record=dict(at=int(time.time()),action=action,name=name,
                                total=len(entries),enabled=after_state["enabled"])
                    if root:
                        db.execute("INSERT INTO plugin_history(at,action,name,total,enabled) VALUES(:at,:action,:name,:total,:enabled)",record)
                        db.execute("DELETE FROM plugin_history WHERE seq NOT IN (SELECT seq FROM plugin_history ORDER BY seq DESC LIMIT 12)")
                    else:
                        self.audit[key]=([record]+self.audit.get(key,[]))[:12]
                    if root:
                        db.execute("INSERT OR REPLACE INTO generation VALUES(1,?)",(generation,))
                        db.execute("INSERT OR REPLACE INTO catalogs VALUES(1,?,?)",
                                   (json.dumps(candidate),json.dumps(sources)))
                        prepare(root,before,generation)
                        atomic(root,"rules.previous.json",current)
                        atomic(root,"rules.json",rules)
                    else:
                        self.catalogs[key]=(candidate,sources)
                        self.generations[key]=generation
                        self.backups[key]=current
                        self.samples[key]=rules
                    backup=True
                    current=rules
                    sources=candidate
            if center:
                if root:
                    history=[dict(zip(("at","action","name","total","enabled"),row)) for row in
                             db.execute("SELECT at,action,name,total,enabled FROM plugin_history ORDER BY seq DESC LIMIT 12")]
                else:
                    history=self.audit.get(key,[])
            db.commit()
            if root and (root/JOURNAL).exists():
                # Another writer may have acquired the lock after our commit.
                db.execute("BEGIN IMMEDIATE")
                recover(root,db)
            version=hub.stamp(scope,generation,current,sources)
            if center:
                return dict(id=key,revision=version,backup=backup,history=history,**hub.summary(entries,current))
            return dict(id=key,revision=version,rules=current,backup=backup,plugins=entries)

    def dispatch(self, op, data):
        if not isinstance(data,dict):
            raise ValueError()
        if op=="diagnostics" and not data:
            from diagnostics import report
            return report(self)
        if op in ("config","save","restore","center"):
            return self.settings(op,data)
        if op=="preview" and set(data)=={"source","plugins"}:
            rules=compile_plugin(parse(data["source"]))["rules"]
            plugins=data["plugins"]
            if not isinstance(plugins,list) or len(plugins)>24:
                raise ValueError()
            ids=set()
            for source in plugins:
                doc=parse(source)
                result=compile_plugin(doc)
                if not result["plugin"] or doc["id"] in ids:
                    raise ValueError()
                ids.add(doc["id"])
                if any(rule not in rules for rule in result["rules"]):
                    raise ValueError()
                for case in doc["tests"]:
                    out=apply(rules,case["scene"],case["text"])
                    if (out["action"],out["text"])!=(case["action"],case["output"]):
                        raise ValueError()
            return dict(rules=rules)
        if op=="compile" and set(data)=={"source"}:
            return compile_plugin(parse(data["source"]))
        if op=="accounts" and not data:
            return self.snapshot()
        if op=="example" and not data:
            return {"rules":EXAMPLE}
        if op=="trace" and set(data)=={"rules","scene","mode","text"}:
            from link_rules import trace
            return trace(**data)
        if op=="simulate" and set(data)=={"rules","scene","text"}:
            return apply(data["rules"],data["scene"],data["text"])
        if op=="pause" and set(data)=={"id","paused"} and type(data["paused"]) is bool:
            key=data["id"]
            root=self.roots()[key]
            if key.startswith("invalid-"):
                raise ValueError()
            if self.sample:
                (self.pauses.add if data["paused"] else self.pauses.discard)(key)
            elif data["paused"]:
                (root/"pause-inbox").touch(mode=0o600,exist_ok=False)
            else:
                (root/"pause-inbox").unlink(missing_ok=True)
            return self.snapshot()
        raise ValueError()


def server(app,port=0):
    token=secrets.token_hex(32)
    base=Path(__file__).resolve().parent

    wizard=getattr(app,"wizard",False)
    routes=("/options","/review","/finish","/exit") if wizard else (
        "/accounts","/center","/diagnostics","/pause","/config","/save","/restore","/preview","/compile","/trace","/simulate","/example")
    class Handler(BaseHTTPRequestHandler):
        timeout=4
        def log_message(self,*a):
            pass

        def reply(self,code,body=b"",kind="application/json"):
            self.send_response(code)
            self.send_header("Content-Type",kind+"; charset=utf-8")
            self.send_header("Cache-Control","no-store")
            self.send_header("Referrer-Policy","no-referrer")
            self.send_header("X-Content-Type-Options","nosniff")
            self.send_header("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src blob:; media-src blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
            self.send_header("Content-Length",str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.headers.get("Host")!=host:
                return self.reply(403)
            files={"/":("panel.html","text/html"),"/panel.js":("panel.js","text/javascript"),"/media.js":("media.js","text/javascript"),"/reference.js":("reference.js","text/javascript"),
                   "/stickers.js":("stickers.js","text/javascript"),"/follow.js":("follow.js","text/javascript"),"/gif-maker.js":("gif-maker.js","text/javascript"),"/panel.css":("panel.css","text/css")}
            if wizard:
                files={"/":("setup.html","text/html"),"/setup.js":("setup.js","text/javascript"),
                       "/panel.css":("panel.css","text/css")}
            if getattr(app,"adapters",False):
                files={"/":("adapters.html","text/html"),"/adapters.js":("adapters.js","text/javascript"),
                       "/panel.css":("panel.css","text/css")}
            if self.path not in files:
                return self.reply(404)
            name,kind=files[self.path]
            body=(base/name).read_bytes()
            if name=="panel.html" and getattr(app,"sample",False):
                body=body.replace(b"<body>",b"<body data-sample>",1)
            self.reply(200,body,kind)

        def do_POST(self):
            if (self.headers.get("Host")!=host or self.headers.get("Origin")!="http://"+host
                    or not hmac.compare_digest(self.headers.get("Authorization","").encode(),("Bearer "+token).encode())):
                return self.reply(403)
            try:
                n=int(self.headers.get("Content-Length","0"))
                if (not 0<n<=262144 or self.headers.get_content_type()!="application/json"
                        or self.headers.get("Transfer-Encoding") or self.path not in routes):
                    return self.reply(400)
                self.connection.settimeout(4)
                result=app.dispatch(self.path[1:],json.loads(self.rfile.read(n)))
            except Conflict:
                return self.reply(409)
            except (ValueError,OSError,TypeError,KeyError,RecursionError,AttributeError,sqlite3.Error):
                return self.reply(400)
            self.reply(200,json.dumps(result).encode())

    srv=(HTTPServer if wizard else ThreadingHTTPServer)(("127.0.0.1",port),Handler)
    host="127.0.0.1:"+str(srv.server_port)
    return srv,token


def serve(app,port):
    srv,key=server(app,port)
    with srv:
        print("请在同一台电脑的私人浏览器打开，勿分享此临时地址",flush=True)
        print(f"http://127.0.0.1:{srv.server_port}/#{key}",flush=True)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass


def tool(name,description,props):
    return dict(name="luce_"+name,description=description,
                annotations={"readOnlyHint":True,"openWorldHint":False},
                inputSchema=dict(type="object",properties=props,required=list(props),additionalProperties=False))


TOOLS=[tool("accounts","读取匿名账号、上次连接检查和入箱暂停状态，不读取聊天。",{}),
       tool("example","返回扩展规则样例。",{}),
       tool("simulate","只在内存中试运行传入规则。请使用合成文字。",{
           "scene":{"type":"string","enum":["private","group"]},
           "text":{"type":"string","maxLength":2000},
           "rules":{"type":"array","items":{"type":"object"},"maxItems":24}})]


def rpc(app,msg):
    reply={"jsonrpc":"2.0","id":msg.get("id") if isinstance(msg,dict) else None}
    if not isinstance(msg,dict) or msg.get("jsonrpc")!="2.0" or not isinstance(msg.get("method"),str):
        return {**reply,"error":{"code":-32600,"message":"Invalid request"}}
    if "id" not in msg:
        return None
    method=msg["method"]
    params=msg.get("params",{})
    try:
        if not isinstance(params,dict):
            raise ValueError()
        if method=="initialize":
            v=params.get("protocolVersion")
            result=dict(protocolVersion=v if v in ("2024-11-05","2025-03-26","2025-06-18","2025-11-25") else "2025-06-18",
                        capabilities={"tools":{}},serverInfo=dict(name="luce-link",version="1.0.0-rc.14"))
        elif method=="ping":
            result={}
        elif method=="tools/list":
            result={"tools":TOOLS}
        elif method=="tools/call":
            name=params["name"]
            if name not in [t["name"] for t in TOOLS]:
                raise ValueError()
            data=app.dispatch(name[5:],params.get("arguments",{}))
            result={"content":[{"type":"text","text":json.dumps(data,ensure_ascii=False)}],"structuredContent":data}
        else:
            return {**reply,"error":{"code":-32601,"message":"Method not found"}}
    except (ValueError,TypeError,KeyError,OSError,RecursionError):
        return {**reply,"error":{"code":-32602,"message":"Invalid parameters"}}
    return {**reply,"result":result}


def stdio(app):
    for line in sys.stdin.buffer:
        try:
            if len(line)>65536:
                raise ValueError()
            response=rpc(app,json.loads(line))
        except (ValueError,RecursionError):
            response={"jsonrpc":"2.0","id":None,"error":{"code":-32700,"message":"Parse error"}}
        if response is not None:
            print(json.dumps(response),flush=True)
