"""Undo log for the two rule files. SQLite's generation is the commit marker."""
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import tempfile

JOURNAL = ".rules-undo"
FILES = ("rules.previous.json", "rules.json")


def replace_bytes(root, name, data):
    with tempfile.NamedTemporaryFile(dir=root, prefix=".rules-tmp-", delete=False) as tmp:
        path = Path(tmp.name)
        try:
            tmp.write(data)
            tmp.flush()
            os.fsync(tmp.fileno())
            tmp.close()
            path.replace(root/name)
        finally:
            tmp.close()
            path.unlink(missing_ok=True)


def snapshot(path, limit):
    if path.is_symlink():
        raise ValueError("规则文件不能使用符号链接")
    try:
        with path.open("rb") as f:
            data = f.read(limit+1)
    except FileNotFoundError:
        return None
    if len(data)>limit:
        raise ValueError("规则文件过大")
    return data


def prepare(root, before, after):
    # Caller holds BEGIN IMMEDIATE until both replacements and SQLite commit.
    old = [snapshot(root/name, 65536) for name in FILES]
    record = [before, after, [None if b is None else b.hex() for b in old]]
    payload = json.dumps(record).encode()
    replace_bytes(root, JOURNAL, hashlib.sha256(payload).digest() + payload)


def recover(root, db):
    """Under the writer lock, undo incomplete writes or retire a committed log."""
    raw = snapshot(root/JOURNAL, 270000)
    if raw is None:
        return
    checksum, payload = raw[:32], raw[32:]
    if hashlib.sha256(payload).digest() != checksum:
        raise ValueError("恢复记录损坏")
    before, after, old = json.loads(payload)
    row = db.execute("SELECT value FROM generation WHERE id=1").fetchone()
    generation = row[0] if row else "initial"
    if generation == before:
        if not isinstance(old,list) or len(old)!=2:
            raise ValueError("恢复记录不完整")
        values = [None if b is None else bytes.fromhex(b) for b in old]
        for name, data in zip(FILES, values):
            if data is None:
                (root/name).unlink(missing_ok=True)
            else:
                replace_bytes(root, name, data)
    elif generation != after:
        raise ValueError("恢复版本不匹配")
    (root/JOURNAL).unlink()


def read_consistent(root, read, *, readonly=False):
    path = root/"editor.sqlite3"
    if path.is_symlink():
        raise ValueError("数据库路径无效")
    if not path.exists():
        result = read(root)
        if not path.exists():
            if (root/JOURNAL).exists() or (root/"rules.previous.json").exists():
                raise ValueError("缺少恢复数据库")
            return result
    try:
        with closing(sqlite3.connect(path, timeout=2)) as db:
            db.execute("BEGIN IMMEDIATE")
            schema_version(db)
            if (root/JOURNAL).is_symlink():
                raise ValueError("无效恢复路径")
            if (root/JOURNAL).exists():
                if readonly:
                    raise ValueError("需要恢复规则")
                db.execute("CREATE TABLE IF NOT EXISTS generation (id INTEGER PRIMARY KEY, value TEXT)")
                recover(root, db)
            if not (root/"rules.json").is_file() and (root/"rules.previous.json").exists():
                raise ValueError("缺少当前规则")
            return read(root)
    except (sqlite3.Error, TypeError) as error:
        raise ValueError("无法读取一致的规则") from error


# Version zero is the unnumbered editor database from the 0.5–0.9 releases.
# All DDL stays inside the caller's BEGIN IMMEDIATE transaction.
SCHEMA = {
    "generation": "id INTEGER PRIMARY KEY, value TEXT",
    "catalogs": "id INTEGER PRIMARY KEY, current TEXT, previous TEXT",
    "plugin_history": "seq INTEGER PRIMARY KEY, at INTEGER, action TEXT, name TEXT, total INTEGER, enabled INTEGER",
}


def schema_version(db):
    version=db.execute("PRAGMA user_version").fetchone()[0]
    if version not in (0,1):
        raise ValueError("配置数据库版本不支持，请保留原目录")
    return version


def upgrade_editor(db):
    if not db.in_transaction:
        raise ValueError("缺少配置事务")
    version=schema_version(db)
    tables={name for (name,) in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    if version==0 and db.execute("PRAGMA quick_check").fetchall()!=[("ok",)]:
        raise ValueError("配置数据库完整性检查失败")
    if tables and not {"generation","catalogs"}<=tables:
        raise ValueError("旧配置缺少关键表")
    for name,columns in SCHEMA.items():
        if name not in tables:
            if version:
                raise ValueError("配置表缺失")
            db.execute(f"CREATE TABLE {name} ({columns})")
        else:
            actual=[(r[1],r[2].upper(),r[5]) for r in db.execute(f"PRAGMA table_info({name})")]
            expected=[(c.split()[0],c.split()[1],int("PRIMARY KEY" in c)) for c in columns.split(",")]
            if actual!=expected:
                raise ValueError("配置表结构不兼容")
    if not version:
        db.execute("PRAGMA user_version=1")
    return version==0
