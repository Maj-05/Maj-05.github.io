"""Inline the tested claim helper into a compatible Luce site source tree."""
import argparse
from pathlib import Path

OLD = " const claim=await db.prepare('INSERT OR IGNORE INTO qq_chat_claims(message_id,received_at) SELECT ?,? WHERE (SELECT COUNT(*) FROM qq_chat_claims WHERE received_at>?)<20 RETURNING message_id').bind(b.messageId,now,now-60000).first();"
NEW = " const claim=await claimMessage(db, now, b.messageId, enhanced ? b.room : null);"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    parser.add_argument("--write", action="store_true", help="apply after checking")
    args = parser.parse_args()
    path = args.site / "worker" / "index.js"
    original = path.read_bytes()
    source = original.decode()
    helper = Path(__file__).with_name("claims.mjs").read_text(encoding="utf8")
    body, marker, tail = helper.partition("export {claimMessage};")
    if not marker or tail.strip() or source.count(OLD) != 1 or "claimMessage(" in source:
        parser.error("Unrecognized or already patched worker. No changes made.")
    if "enhanced?enhancedValid(b)" not in source or "async function handleChat(" not in source:
        parser.error("Missing v2 validation. No changes made.")
    updated = source.replace(OLD, NEW).rstrip() + "\n\n" + body.rstrip() + "\n"
    if args.write:
        tmp = path.with_name("index.js.claims.tmp")
        with tmp.open("xb") as out:
            out.write(updated.encode())
        if original != path.read_bytes():
            parser.error("Source changed during patch. Review temporary file.")
        tmp.replace(path)
        print("Patched worker source only. Rebuild and test before deployment.")
    else:
        print("Compatible source found. Dry run only.")


if __name__ == "__main__":
    main()
