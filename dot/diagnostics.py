"""Read local metadata only. Never probe a peer, open SQLite or echo raw errors."""
from importlib.metadata import version, PackageNotFoundError
from datetime import datetime, timezone
import re
import os
import sqlite3
import sys
import time

from link_rules import read_locked
from relay import endpoint, site_origin, validate
from rule_store import JOURNAL

BAD = (ValueError, KeyError, TypeError, RecursionError, OSError)
RECOVERY_NOTICE = "断线期间可能漏消息。网关不会主动拉取历史，重连后即使收到补发，也无法确认消息已全部恢复。"
REASONS = {
    "ws_handshake_invalid": ("WS 握手响应异常","确认端口提供正向 WebSocket，握手响应须符合 HTTP/1.1。"),
    "adapter_refused": ("适配器未连接","本机拒绝连接。确认适配器已启动，核对端口。"),
    "adapter_timeout": ("适配器超时","核对握手、动作响应与本机负载。"),
    "adapter_closed": ("适配器掉线","连接已关闭，检查适配器和网关重连记录。"),
    "stream_timeout": ("事件流超时","长时间未收到 SSE 数据，检查心跳。"),
    "site_timeout": ("站点超时","检查网络和站点是否休眠。超时不能确认休眠或送达。"),
    "site_unreachable": ("站点不可达","检查网络、证书和站点运行情况。"),
    "invalid_event": ("事件格式异常","检查 SSE 数据是否为 OneBot 事件。"),
    "invalid_onebot": ("适配器响应异常","检查 WebSocket 返回的数据格式。"),
    "frame_limit": ("事件超限","事件超过本地读取限制。"),
    "response_limit": ("响应超限","动作返回内容超过本地读取限制。"),
    "action_rejected": ("动作请求被拒绝","旧记录未保留 HTTP 状态码。"),
    "action_unavailable": ("动作不可用","核对适配器连接及动作支持。"),
    "site_health_invalid": ("站点响应异常","无法确认多账号隔离，请核对健康检查字段和站点版本。"),
    "wrong_account": ("账号不匹配","保持停用，核对客户端登录账号与配置。"),
    "qq_offline": ("客户端离线","在受信任的客户端核对在线状态。"),
    "subscription_missing": ("缺少订阅","在原站点确认收件订阅是否有效。"),
    "connection_error": ("连接失败","记录未指明原因。核对本机端口、路径和适配器状态。"),
    "stream_closed": ("事件流中断","检查适配器是否仍提供 SSE 事件流。"),
    "stream_rejected": ("事件流被拒绝","核对 SSE 地址及授权范围。"),
    "onebot_rejected": ("动作被拒绝","核对 OneBot 支持的动作与授权范围。"),
    "onebot_busy": ("事件积压","先检查本机负载和适配器队列。"),
    "stopped": ("已停止","如需重新运行，先确认没有其他实例。"),
}


def item(label, state, value, hint=""):
    return dict(label=label, state=state, value=value, hint=hint)


HTTP = re.compile(r"(site|stream|action|ws)_http_([3-5][0-9]{2})")
LOCATIONS = {"site":"站点","stream":"SSE 事件流","action":"OneBot 动作","ws":"WS 握手"}


def reason(state):
    if state in REASONS:
        return REASONS[state]
    match=HTTP.fullmatch(state)
    if not match:
        return None
    scope,code=match.groups()
    label=LOCATIONS[scope]
    if code in ("401","403"):
        tip="核对站点设备授权和访问权限。" if scope=="site" else "核对本机适配器令牌和权限。"
        return label+"拒绝访问","HTTP "+code+" · "+tip+"勿分享令牌。"
    if code=="404":
        tip={"stream":"检查 SSE 根路径与 /_events，不要填写 HTTP 上报地址。",
             "action":"核对动作根路径和适配器支持的 OneBot 动作。",
             "ws":"核对正向 WebSocket 路径，勿使用 HTTP 推送地址。",
             "site":"检查站点桥接路由和已部署版本。"}[scope]
    elif code in ("408","504","524"):
        tip="请求或上游响应超时。请先核对送达状态，避免重复发送。"
    elif code=="429":
        tip="请求受到限流，请稍后再检查。"
    elif scope=="site" and code in ("502","503"):
        tip="检查站点是否休眠或上游不可用。仅凭此状态码无法确认休眠。"
    else:
        tip="核对接口配置及服务状态。"
    return label+" HTTP "+code,tip


def connection(record):
    def row(status,code,value,hint):
        level={"ready":"ok","idle":"info"}.get(status,"warn")
        return dict(item("连接记录",level,value,hint),status=status,code=code)
    if record is None:
        return row("idle","no_record","暂无记录","尚未确认连接，无法判断在线状态。")
    try:
        checked=record["checked"]
        state=record["state"]
        if type(checked) is not int or checked<0 or not isinstance(state,str):
            raise ValueError()
        age=int(time.time())-checked
        if age<0:
            return row("invalid","clock","时间异常","核对本机时间，再查看新记录。")
        detail=reason(state)
        code=state if detail or state=="ready" else "unknown"
        if age>90 and state!="stopped":
            hint=("上次记录为"+detail[0]+"。"+detail[1]) if detail else "核对网关进程和云电脑是否休眠，无法据此判断站点状态。"
            return row("stale",code,"记录过期",f"{age} 秒前更新。"+hint)
        if state=="ready":
            return row("ready",code,"上次正常",f"{age} 秒前更新，未验证实际送达。")
        value,hint=detail or ("原因未明","请在本机检查适配器和站点状态。")
        return row("stopped" if state=="stopped" else "error",code,value,hint)
    except BAD:
        return row("invalid","invalid_record","格式异常","检查本机状态文件是否完整。")


def safe_download(sample,accounts):
    # Only use enums produced above. Never serialize account rows or original records.
    states=set()
    for account in accounts:
        last=account["checks"][-1]
        status,code=last.get("status"),last.get("code")
        if status not in ("invalid","ready","idle","stale","stopped","error"):
            status="invalid"
        if not isinstance(code,str) or not (code in ("no_record","clock","ready","unknown","invalid_record")
                                           or reason(code)):
            code="unavailable"
        states.add((status,code))
    return dict(version="1.0.0-rc.17",generated_utc=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                mode="sample" if sample else "local",
                connections=[dict(status=status,code=code) for status,code in sorted(states)])


def isolation(record, mode):
    label = "多账号隔离"
    if mode == "ids":
        return item(label, "warn", "仅编号不隔离", "请求不含机器人号。共用站点时同编号可能漏收。")
    unknown = item(label, "info", "尚未确认", "无有效能力记录。可用 check 核对站点，面板只读运行记录。")
    if not isinstance(record, dict) or record.get("state") != "ready":
        return unknown
    checked, health = record.get("checked"), record.get("health_at")
    if (type(checked) is not int or type(health) is not int
            or not 0 <= health <= checked <= int(time.time()) <= health + 90):
        return unknown
    flag = record.get("accountReceipts")
    if flag is False:
        return item(label, "warn", "未声明支持", "旧站点或未启用补丁。文字回复仅按设备领取，请为各账号独立初始化。")
    if flag is True:
        hint = "确认模式按账号领取文字草稿并核对回执。" if mode == "confirm" else "只读模式不领取草稿。"
        return item(label, "ok", "站点声明支持", hint + "此项不验证实际投递或去重效果。")
    return unknown


def private(path):
    return (not path.is_symlink() and path.is_dir() and
            (os.name=="nt" or not path.stat().st_mode & 0o077) and os.access(path,os.R_OK|os.X_OK))


def inspect_account(app,root):
    rows=[]
    if not private(root):
        return [item("账号目录","warn","目录不可用","检查目录访问权限，勿使用符号链接。")]
    try:
        cfg=validate(app.read(root,"profile.json"))
        if cfg["bot"]!=root.name:
            raise ValueError()
    except BAD:
        return [item("账号配置","warn","配置无效","核对账号归属、授权字段及文件完整性。")]
    try:
        endpoint(cfg["protocol"],cfg["port"],cfg["path"])
        site_origin(cfg.get("origin"))
        rows.append(item("账号配置","ok",cfg["protocol"].upper()+" · 格式通过","未验证凭据有效性。"))
    except BAD:
        rows.append(item("账号配置","warn","地址配置无效","核对协议、端口、本机路径及 HTTPS 站点根地址。"))
    try:
        if (root/JOURNAL).is_symlink() or (root/"editor.sqlite3").is_symlink():
            raise ValueError()
        if (root/JOURNAL).exists():
            rows.append(item("规则文件","warn","待恢复","保留原目录。进入规则实验室读取对应账号，切勿删除恢复记录。"))
        else:
            rows.append(item("规则文件","ok",str(len(read_locked(root)))+" 条规则"))
    except BAD:
        rows.append(item("规则文件","warn","无法校验","保留原文件，检查权限、链接和 JSON 格式。"))
    if (root/"pause-inbox").exists():
        rows.append(item("收件","info","已暂停","如需恢复，在账号总览确认后操作。"))
    try:
        status=None
        if (root/"status.json").exists():
            status=app.read(root,"status.json")
            if not isinstance(status,dict):
                raise ValueError()
            if status.get("adapter_revision")!=cfg.get("adapter_revision"):
                status=None
        rows.append(isolation(status, cfg["mode"]))
        rows.append(connection(status))
    except BAD:
        rows.append(item("连接记录","warn","读取失败","检查状态文件格式和权限。"))
    return rows


def report(app):
    checks=[item("Python","ok",sys.version.split()[0]),item("SQLite","ok",sqlite3.sqlite_version)]
    try:
        ws=version("websockets")
    except (PackageNotFoundError,OSError,ValueError):
        ws=None
    checks.append(item("WebSocket","ok","16.0") if ws=="16.0" else
                  item("WebSocket","warn","依赖缺失或版本不符","WS 模式需要 websockets 16.0。请使用离线包的虚拟环境。"))
    checks.append(item("断线恢复","info","消息完整性未知",RECOVERY_NOTICE))
    accounts=[]
    if app.sample:
        checks.append(item("数据目录","info","演示内存","未访问账号目录。"))
        for row in app.snapshot()["accounts"]:
            rows=[item("账号配置","ok",row["transport"].upper()+" · 模拟"),
                  item("规则文件","ok",str(row["rules"])+" 条规则")]
            if row["paused"]:
                rows.append(item("收件","info","已暂停"))
            checked = int(time.time()) - row["age"]
            record = dict(checked=checked, health_at=checked, state="stream_http_404" if row["state"]=="stale" else row["state"], accountReceipts=True)
            rows.append(isolation(record, "confirm"))
            rows.append(connection(record))
            accounts.append(dict(id=row["id"],checks=rows))
    else:
        try:
            if not app.home.exists() and not app.home.is_symlink():
                checks.append(item("数据目录","info","尚未创建","首次使用可先运行离线演示。"))
            elif not private(app.home):
                checks.append(item("数据目录","warn","权限或路径异常","仅允许本人访问，勿使用符号链接。"))
            else:
                roots=app.roots()
                checks.append(item("数据目录","ok" if roots else "info","可读取" if roots else "未发现账号配置"))
                for key,root in roots.items():
                    accounts.append(dict(id=key,checks=inspect_account(app,root)))
        except BAD:
            checks.append(item("数据目录","warn","读取失败","检查目录权限和磁盘状态。"))
    return dict(sample=app.sample,checks=checks,accounts=accounts,download=safe_download(app.sample,accounts))
