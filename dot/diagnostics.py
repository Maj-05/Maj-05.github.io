"""Read local metadata only. Never probe a peer, open SQLite or echo raw errors."""
from importlib.metadata import version, PackageNotFoundError
import os
import sqlite3
import sys
import time

from link_rules import read_locked
from relay import endpoint, site_origin, validate
from rule_store import JOURNAL

BAD = (ValueError, KeyError, TypeError, RecursionError, OSError)
REASONS = {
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


def connection(record):
    if record is None:
        return item("连接记录","info","暂无记录","无法判断在线状态。")
    try:
        checked=record["checked"]
        state=record["state"]
        if type(checked) is not int or checked<0 or not isinstance(state,str):
            raise ValueError()
        age=int(time.time())-checked
        if age<0:
            return item("连接记录","warn","时间异常","核对本机时间，再查看新记录。")
        if age>90 and state!="stopped":
            prev=REASONS.get(state)
            hint=("上次记录为"+prev[0]+"。"+prev[1]) if prev else "检查休眠和网关运行状态。"
            return item("连接记录","warn","记录过期",f"{age} 秒前更新。"+hint)
        if state=="ready":
            return item("连接记录","ok","上次正常",f"{age} 秒前更新，未验证实际送达。")
        if state in ("site_http_401","site_http_403"):
            return item("连接记录","warn","站点拒绝访问","在站点核对设备授权，勿分享令牌。")
        value,hint=REASONS.get(state,("原因未明","请在本机检查适配器和站点状态。"))
        return item("连接记录","warn",value,hint)
    except BAD:
        return item("连接记录","warn","格式异常","检查本机状态文件是否完整。")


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
    accounts=[]
    if app.sample:
        checks.append(item("数据目录","info","演示内存","未访问账号目录。"))
        for row in app.snapshot()["accounts"]:
            rows=[item("账号配置","ok",row["transport"].upper()+" · 模拟"),
                  item("规则文件","ok",str(row["rules"])+" 条规则")]
            if row["paused"]:
                rows.append(item("收件","info","已暂停"))
            checked = int(time.time()) - row["age"]
            record = dict(checked=checked, health_at=checked, state=row["state"], accountReceipts=True)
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
    return dict(sample=app.sample,checks=checks,accounts=accounts)
