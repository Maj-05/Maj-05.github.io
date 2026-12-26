"""Luce Link SDK v1. Compile and test data-only policy plugins."""
import argparse
import hashlib
import json
from pathlib import Path
import re
from rule_store import replace_bytes
from link_rules import apply, validate_rules

FORMAT = "luce.link/v1"


def unique(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("JSON 字段重复")
    return obj


def parse(raw):
    if len(raw.encode("utf8")) > 32768:
        raise ValueError("文件超过 32 KiB")
    return json.loads(raw.lstrip("\ufeff"), object_pairs_hook=unique)


def encode(rules):
    data = json.dumps(validate_rules(rules), ensure_ascii=False, indent=2) + "\n"
    if len(data.encode("utf8")) > 32768:
        raise ValueError("规则太大")
    return data


def revision(rules):
    return hashlib.sha256(encode(rules).encode()).hexdigest()


def compile_plugin(doc):
    if isinstance(doc,list):
        return {"rules":validate_rules(doc),"plugin":None,"passed":0}
    if not isinstance(doc,dict) or set(doc)!={"format","id","version","rules","tests"}:
        raise ValueError("插件字段不完整")
    if (doc["format"]!=FORMAT or not isinstance(doc["id"],str)
            or not re.fullmatch(r"[a-z][a-z0-9.-]{0,47}",doc["id"])
            or not isinstance(doc["version"],str) or not re.fullmatch(r"\d{1,4}\.\d{1,4}\.\d{1,4}",doc["version"],re.ASCII)):
        raise ValueError("插件格式、名称或版本不符")
    rules = validate_rules(doc["rules"])
    cases = doc["tests"]
    if not rules or not isinstance(cases,list) or not 1<=len(cases)<=32:
        raise ValueError("需要规则与 1 至 32 个测试")
    hit = set()
    for i,c in enumerate(cases,1):
        if not isinstance(c,dict) or set(c)!={"scene","text","action","output"}:
            raise ValueError("测试字段不符")
        result = apply(rules,c["scene"],c["text"])
        if (result["action"],result["text"])!=(c["action"],c["output"]):
            raise ValueError(f"测试 {i} 未通过")
        hit.update(result["hits"])
    if hit!={r["name"] for r in rules}:
        raise ValueError("存在没有测试覆盖的规则")
    return {"plugin":doc["id"]+"@"+doc["version"],"rules":rules,"passed":len(cases)}


def build(paths):
    seen, docs, rules = set(), [], []
    if not 1<=len(paths)<=24:
        raise ValueError("最多 24 个文件")
    for path in paths:
        with path.open("rb") as f:
            doc=parse(f.read(32769).decode("utf8"))
        result=compile_plugin(doc)
        if result["plugin"]:
            if doc["id"] in seen:
                raise ValueError("插件 ID 重复")
            seen.add(doc["id"])
            docs.append(doc)
        rules.extend(result["rules"])
    encode(rules)
    for doc in docs:
        for test in doc["tests"]:
            out = apply(rules,test["scene"],test["text"])
            if (out["action"],out["text"])!=(test["action"],test["output"]):
                raise ValueError("组合后行为冲突")
    return rules


def atomic(root, name, rules):
    replace_bytes(root, name, encode(rules).encode("utf8"))


if __name__=="__main__":
    cli=argparse.ArgumentParser(description="离线校验与合并 Luce Link 插件")
    cli.add_argument("paths",type=Path,nargs="+")
    cli.add_argument("--out",type=Path)
    args=cli.parse_args()
    try:
        rules=build(args.paths)
        if args.out:
            with args.out.open("x",encoding="utf8") as f:
                f.write(encode(rules))
        print("验证通过",len(rules),"条规则",revision(rules))
    except (ValueError,RecursionError,OSError) as error:
        cli.exit(1,"校验或写入失败 "+str(error)+"\n")
