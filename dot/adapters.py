"""Preview local adapter changes. Only the private terminal can commit a live change."""
import getpass
import hmac
import json
import os
import secrets
import stat
import sys
import time

from link_console import Console, Conflict, server
from relay import endpoint, validate, Offline
from rule_store import replace_bytes


def target(cfg):
    return endpoint(cfg["protocol"],cfg["port"],cfg["path"])


def public(cfg):
    dest=target(cfg)
    return dict(protocol=dest["protocol"],port=dest["port"],
                path=dest["path"] if dest["path"] in ("","/api") else "自定义路径（隐藏）")


def history(cfg):
    rows=cfg.get("adapter_log",[])
    if not isinstance(rows,list) or len(rows)>12:
        raise ValueError()
    result=[]
    for row in rows:
        if (row["op"] not in ("switch","undo") or type(row["at"]) is not int
                or not 0<=row["at"]<10**11 or row["from"] not in ("ws","sse")
                or row["to"] not in ("ws","sse")):
            raise ValueError()
        result.append({key:row[key] for key in ("op","at","from","to")})
    return result


def updated(cfg,dest,op):
    previous=target(cfg)
    record={"at":int(time.time()),"op":op,"from":previous["protocol"],"to":dest["protocol"]}
    return dict(cfg,**dest,adapter_previous=previous,adapter_log=(history(cfg)+[record])[-12:],
                adapter_revision=secrets.token_hex(16))


def private(path):
    info=path.lstat()
    if (not stat.S_ISDIR(info.st_mode) or getattr(info,"st_file_attributes",0)&0x400
            or os.name!="nt" and info.st_mode & 0o077):
        raise ValueError()


def read(root):
    private(root.parent)
    private(root)
    if (root/"instance.sqlite3").is_symlink():
        raise ValueError()
    cfg=validate(Console.read(root,"profile.json"))
    if cfg["bot"]!=root.name:
        raise ValueError()
    target(cfg)
    return cfg


def switch_locked(root,old,dest,op,token,connect):
    # Called under the same account lock as run, init and CLI switch.
    if read(root)!=old:
        raise Conflict()
    candidate=validate(dict(updated(old,target(dest),op),token=token))
    data=json.dumps(candidate,allow_nan=False).encode()
    if len(data)>65536:
        raise ValueError()
    with connect(candidate) as peer:
        peer.online(old["bot"])
    if read(root)!=old:
        raise Conflict()
    replace_bytes(root,"profile.json",data)


class Adapters:
    wizard=True
    adapters=True

    def __init__(self,home,sample):
        self.console=Console(home,sample)
        self.key=secrets.token_bytes(32)
        self.deadline=time.monotonic()+600
        self.pending=None
        self.done=False
        self.samples={"demo-01":endpoint("ws",3001,""),"demo-02":endpoint("sse",3000,"/api")}

    def revision(self,obj):
        return hmac.digest(self.key,json.dumps(obj,sort_keys=True).encode(),"sha256").hex()

    def view(self,key,cfg):
        return dict(id=key,revision=self.revision([key,cfg]),current=public(cfg),
                    previous=public(cfg["adapter_previous"]) if "adapter_previous" in cfg else None,
                    history=history(cfg))

    def roots(self):
        if not self.console.sample and self.console.home.exists():
            private(self.console.home)
        return self.console.roots()

    def dispatch(self,op,data):
        if self.done or time.monotonic()>=self.deadline or not isinstance(data,dict):
            raise ValueError()
        if op=="exit" and not data:
            self.done=True
            return {}
        roots=self.roots()
        if op=="options" and not data:
            items=[]
            invalid=0
            for key,root in roots.items():
                try:
                    if key.startswith("invalid-"):
                        raise ValueError()
                    items.append(self.view(key,read(root) if root else self.samples[key]))
                except (OSError,ValueError,KeyError,TypeError,RecursionError):
                    invalid+=1
            return dict(sample=self.console.sample,items=items,invalid=invalid)
        if op not in ("review","finish") or data.get("op") not in ("switch","undo"):
            raise ValueError()
        undo=data["op"]=="undo"
        fields={"id","revision","op"}
        if not undo:
            fields.update(("protocol","port","path"))
        if op=="finish":
            fields.add("receipt")
        if set(data)!=fields:
            raise ValueError()
        key=data["id"]
        if key not in roots or key.startswith("invalid-"):
            raise Conflict()
        root=roots[key]
        cfg=read(root) if root else self.samples[key]
        if self.revision([key,cfg])!=data["revision"]:
            raise Conflict()
        dest=target(cfg["adapter_previous"] if undo else data)
        if dest==target(cfg):
            return dict(error="目标与当前连接相同，无需切换。")
        proof=self.revision([key,data["revision"],data["op"],dest])
        if op=="review":
            return dict(receipt=proof,current=public(cfg),destination=public(dest))
        if data["receipt"]!=proof:
            raise Conflict()
        if self.console.sample:
            self.samples[key]=updated(cfg,dest,data["op"])
            return dict(result="sample")
        self.pending=(root,key,data["revision"],dest,data["op"])
        self.done=True
        return dict(result="terminal")

    def commit(self,exclusive,connect):
        root,key,revision,dest,op=self.pending
        if self.revision([key,read(root)])!=revision:
            raise Conflict()
        with exclusive(root):
            cfg=read(root)
            if self.revision([key,cfg])!=revision:
                raise Conflict()
            print("面板编号",key,"目标",dest["protocol"],"127.0.0.1",dest["port"])
            if dest["path"] not in ("","/api"):
                if getpass.getpass("请重新输入目标自定义路径以确认 ").rstrip("/")!=dest["path"]:
                    return False
            else:
                print("接口路径",dest["path"] or "/")
            if input("确认目标适配器可信并切换，输入 SWITCH，其他输入取消 ")!="SWITCH":
                return False
            token=getpass.getpass("目标 OneBot 令牌（隐藏输入） ")
            switch_locked(root,cfg,dest,op,token,connect)
            return True


def run(home,sample,exclusive,connect):
    app=Adapters(home,sample or not(sys.stdin.isatty() and sys.stderr.isatty()))
    srv,key=server(app)
    with srv:
        print("本机适配器管理，10 分钟有效。请勿分享临时地址。",flush=True)
        print(f"http://127.0.0.1:{srv.server_port}/#{key}",flush=True)
        srv.timeout=.5
        while not app.done and time.monotonic()<app.deadline:
            srv.handle_request()
    if app.pending:
        try:
            if app.commit(exclusive,connect):
                print("账号核验通过，已保存并记录变更。未启动转发。")
                return
        except Conflict:
            raise Offline("配置已变化，请重新读取。") from None
    print("未写入账号配置。")
