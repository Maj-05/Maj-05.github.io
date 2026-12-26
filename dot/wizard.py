"""One-shot first-run flow. No secrets in browser requests, no live mode in sample."""
import getpass
import hmac
import json
import os
from pathlib import Path
import secrets
import stat
import sys
import tempfile
import time

from relay import QQ_ID, endpoint, site_origin, validate


def available(home, bot):
    try:
        info=home.lstat()
    except FileNotFoundError:
        return True
    if (not stat.S_ISDIR(info.st_mode) or getattr(info,"st_file_attributes",0)&0x400
            or (os.name!="nt" and info.st_mode & 0o077) or not os.access(home,os.W_OK|os.X_OK)):
        raise ValueError("请检查数据目录权限，勿使用链接或共享目录。")
    if os.path.lexists(home/bot):
        raise ValueError("账号目录已存在。请保留原配置，使用连接诊断检查。")
    return True


def plan(home, sample_only, data):
    if set(data)!={"kind","protocol","port","path","bot","owner","groups","origin"}:
        raise ValueError("字段不完整或包含额外参数。")
    local=data["kind"]=="local"
    if (not local and data["kind"]!="sample") or (local and sample_only):
        raise ValueError("当前会话仅允许模拟。")
    target=endpoint(data["protocol"],data["port"],data["path"])
    bot,owner,groups=data["bot"],data["owner"],data["groups"]
    if (not isinstance(groups,list) or len(groups)>100 or
            not all(isinstance(x,str) and QQ_ID.fullmatch(x) for x in [bot,owner,*groups])):
        raise ValueError("账号和群号应为 1 至 12 位正整数，最多授权 100 个群。")
    if bot==owner or len(set(groups))!=len(groups):
        raise ValueError("机器人和主人账号不能相同，群号不能重复。")
    origin=site_origin(data["origin"])
    if local:
        if origin.endswith(".invalid"):
            raise ValueError("请使用自己管理的 HTTPS 站点，不能使用演示地址。")
        available(home,bot)
    return dict(**target,bot=bot,owner=owner,groups=groups,origin=origin,mode="ids")


class Wizard:
    wizard=True

    def __init__(self,home,sample_only):
        self.home=home
        self.sample_only=sample_only
        self.key=secrets.token_bytes(32)
        self.deadline=time.monotonic()+600
        self.done=False
        self.pending=None

    def dispatch(self,op,data):
        if self.done or time.monotonic()>=self.deadline or not isinstance(data,dict):
            raise ValueError()
        if op=="options" and not data:
            return dict(sampleOnly=self.sample_only)
        if op=="exit" and not data:
            self.done=True
            return dict(result="cancelled")
        if op not in ("review","finish"):
            raise ValueError()
        fields=dict(data)
        receipt=fields.pop("receipt",None) if op=="finish" else None
        try:
            cfg=plan(self.home,self.sample_only,fields)
        except ValueError as error:
            return dict(error=str(error))
        except OSError:
            return dict(error="无法访问数据目录，请检查权限。")
        local=fields["kind"]=="local"
        message=json.dumps([local,cfg],sort_keys=True).encode()
        proof=hmac.digest(self.key,message,"sha256").hex()
        if op=="review":
            return dict(receipt=proof,groups=len(cfg["groups"]),protocol=cfg["protocol"],
                        port=cfg["port"],path=cfg["path"] or "/",origin=cfg["origin"],local=local)
        if not isinstance(receipt,str) or not hmac.compare_digest(receipt.encode(),proof.encode()):
            return dict(error="参数已变化，请重新预览。")
        self.done=True
        if local:
            self.pending=cfg
        return dict(result="terminal" if local else "simulated")


def create_profile(home,cfg):
    """Publish a complete new file without replacing any existing entry."""
    home.mkdir(mode=0o700,exist_ok=True)
    available(home,cfg["bot"])
    folder=home/cfg["bot"]
    folder.mkdir(mode=0o700)
    try:
        with tempfile.NamedTemporaryFile(dir=folder,mode="w",encoding="utf8",delete=False) as tmp:
            path=Path(tmp.name)
            try:
                json.dump(cfg,tmp)
                tmp.flush()
                os.fsync(tmp.fileno())
                tmp.close()
                os.link(path,folder/"profile.json")
            finally:
                tmp.close()
                path.unlink(missing_ok=True)
    except BaseException:
        try:
            folder.rmdir()  # Only remove our own empty directory.
        except OSError:
            pass
        raise


def complete(home,cfg,connect):
    available(home,cfg["bot"])
    print("核对机器人、主人、授权群和站点",cfg["bot"],cfg["owner"],cfg["groups"],cfg["origin"])
    print("本机接口",cfg["protocol"],"127.0.0.1",cfg["port"],cfg["path"] or "/")
    if input("仅编号模式。确认以上目的地可信后输入 TRUST，其他输入取消：")!="TRUST":
        return False
    cfg=dict(cfg,device=secrets.token_hex(20),
             credential=getpass.getpass("设备密钥 "),
             sites=getpass.getpass("站点令牌，不含 Bearer 前缀 "),
             token=getpass.getpass("本机 OneBot 令牌，至少 32 字符 "))
    validate(cfg)
    available(home,cfg["bot"])
    with connect(cfg) as peer:
        peer.online(cfg["bot"])
    create_profile(home,cfg)
    return True


def run(home,sample_only,connect):
    from link_console import server
    app=Wizard(home,sample_only or not (sys.stdin.isatty() and sys.stderr.isatty()))
    srv,key=server(app)
    with srv:
        print("在同一台电脑打开一次性向导，10 分钟有效。勿分享地址。Ctrl+C 取消。",flush=True)
        print(f"http://127.0.0.1:{srv.server_port}/#{key}",flush=True)
        srv.timeout=0.5
        while not app.done and time.monotonic()<app.deadline:
            srv.handle_request()
    if not app.pending:
        print("向导已结束，没有写入配置。")
    elif complete(home,app.pending,connect):
        print("已创建仅编号配置，未启动转发。可打开本机面板查看连接诊断。")
        print("如需撤回，请保持网关关闭，将刚创建的账号目录移至私人备份位置。")
    else:
        print("已取消，未创建配置。")
