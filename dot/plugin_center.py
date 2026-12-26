"""Account-scoped plugin summaries and pure change plans, without match or test text."""
import hashlib
import hmac
import json
from link_sdk import compile_plugin, parse, revision


def digest(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True).encode()).hexdigest()


def stamp(key,generation,rules,sources):
    return generation+"."+digest([key,revision(rules),sources])


def summary(entries,rules):
    names={r["name"] for r in rules}
    items=[]
    for plugin in entries:
        match=all(r in rules for r in plugin["rules"])
        partial=any(r["name"] in names for r in plugin["rules"])
        state="on" if match else "partial" if partial else "off"
        items.append(dict(name=plugin["plugin"],state=state,count=len(plugin["rules"]),tests=plugin["passed"]))
    return dict(rules=len(rules),items=items,enabled=sum(p["state"]=="on" for p in items))


def change(data,entries,rules,sources):
    op=data["action"]
    if op=="install":
        plugin=compile_plugin(parse(data["source"]))
        if not plugin["plugin"] or any(p["plugin"].split("@")[0]==plugin["plugin"].split("@")[0] for p in entries):
            raise ValueError()
        if any(r["name"]==x["name"] for r in rules for x in plugin["rules"]):
            raise ValueError()
        return rules+plugin["rules"],sources+[data["source"]],plugin["plugin"]
    if op not in ("enable","disable"):
        raise ValueError()
    matches=[p for p in entries if p["plugin"]==data["name"]]
    if len(matches)!=1:
        raise ValueError()
    plugin=matches[0]
    status=summary([plugin],rules)["items"][0]["state"]
    affected={r["name"] for r in plugin["rules"]}
    if any(r["name"] in affected for other in entries if other is not plugin for r in other["rules"]):
        raise ValueError("共享规则请在实验室检查")
    if op=="enable" and status=="off":
        proposed=rules+plugin["rules"]
    elif op=="disable" and status=="on":
        proposed=[r for r in rules if r not in plugin["rules"]]
    else:
        raise ValueError()
    return proposed,sources,plugin["plugin"]


def check_others(before,after,name):
    # A quick toggle must not silently activate or deactivate another plugin.
    states={p["name"]:p["state"] for p in before["items"]}
    for item in after["items"]:
        if item["name"]!=name and states.get(item["name"])!=item["state"]:
            raise ValueError("插件规则重叠")


def proof(secret,version,action,name,rules,sources):
    return hmac.digest(secret,digest([version,action,name,revision(rules),sources]).encode(),"sha256").hex()
