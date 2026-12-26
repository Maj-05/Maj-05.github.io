"""Luce Link v1 declarative extensions. Only restrict already-authorized messages."""
import json
import re
from pathlib import Path

EXAMPLE = [
    {"name":"本地留存", "scope":"all", "action":"block", "match":"/local "},
    {"name":"隐藏测试编号", "scope":"group", "action":"mask", "match":"DEMO-7788"}
]


def validate_rules(rules):
    if not isinstance(rules, list) or len(rules)>24:
        raise ValueError("规则需要数组，最多 24 条")
    names = set()
    for r in rules:
        if type(r) is not dict or set(r) != {"name","scope","action","match"}:
            raise ValueError("规则需要 name、scope、action 和 match")
        for field, limit in (("name",32),("match",80)):
            v = r[field]
            if not isinstance(v,str) or not v.strip() or len(v)>limit or re.search(r"[\x00-\x1f\ud800-\udfff]",v):
                raise ValueError("名称或匹配文字无效")
        if r["scope"] not in ("all","private","group") or r["action"] not in ("block","mask"):
            raise ValueError("规则范围或操作无效")
        if r["name"] in names:
            raise ValueError("规则名重复")
        names.add(r["name"])
    return rules


def load_rules(root, *, readonly=False):
    from rule_store import read_consistent
    return read_consistent(root, read_locked, readonly=readonly)


def read_locked(root):
    path = root/"rules.json"
    if path.is_symlink():
        raise ValueError("规则不能使用符号链接")
    try:
        with path.open("rb") as f:
            raw = f.read(32769)
    except FileNotFoundError:
        return []
    if len(raw)>32768:
        raise ValueError("规则文件太大")
    return validate_rules(json.loads(raw.decode("utf-8-sig")))


def apply(rules, scene, text):
    if scene not in ("private","group") or not isinstance(text,str) or not text.strip() or len(text)>2000:
        raise ValueError("请输入 1 至 2000 字的模拟文字")
    text.encode("utf-8")
    hits = [r for r in validate_rules(rules) if r["scope"] in (scene,"all") and r["match"] in text]
    blocked = any(r["action"]=="block" for r in hits)
    if not blocked and hits:
        # Mask the union of all matching spans, including overlapping matches.
        spans = []
        for r in hits:
            token = r["match"]
            start = text.find(token)
            while start >= 0:
                spans.append((start,start+len(token)))
                start = text.find(token,start+1)
        merged = []
        for start,end in sorted(spans):
            if merged and start <= merged[-1][1]:
                merged[-1][1] = max(merged[-1][1],end)
            else:
                merged.append([start,end])
        for start,end in reversed(merged):
            text = text[:start]+"＊"+text[end:]
    return {"action":"block" if blocked else "mask" if hits else "pass",
            "text":None if blocked else text, "hits":[r["name"] for r in hits]}


def intake(root, item):
    if (root/"pause-inbox").exists():
        return None
    try:
        result = apply(load_rules(root), item["room"].split(":")[0], item["text"])
    except (ValueError,OSError,RecursionError):
        return None
    return None if result["text"] is None else {**item,"text":result["text"]}


def trace(scene, mode, rules, text):
    """Run authorization and policy on a fictional event, stopping before transport."""
    import time
    from bridge import authorized
    if (scene not in ("group","private","unmentioned","stranger") or mode not in ("ids","read")
            or not isinstance(text,str) or not text.strip() or "\0" in text or len(text.encode("utf-16-le"))>4000):
        raise ValueError()
    validate_rules(rules)
    group=scene in ("group","unmentioned")
    parts=[{"type":"text","data":{"text":text}}]
    if scene=="group":
        parts.insert(0,{"type":"at","data":{"qq":"100"}})
    channel="group" if group else "private"
    event=dict(post_type="message",message_type=channel,sub_type="friend",self_id=100,
               user_id=200 if scene=="private" else 400,group_id=300,message_id=1,
               time=int(time.time()),message=parts)
    item=authorized(event,"100","200",["300"])
    if item is None:
        return dict(action="deny",hits=[],text=None,payload="none")
    result=apply(rules,channel,item["text"])
    result["payload"]="none" if result["action"]=="block" else mode
    return result
