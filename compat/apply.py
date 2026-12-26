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
    if not marker or tail.strip() or "enhanced?enhancedValid(b)" not in source:
        parser.error("Missing v2 validation or helper.")
    if source.count(OLD) == 1 and "claimMessage(" not in source:
        source = source.replace(OLD, NEW).rstrip() + "\n\n" + body.rstrip() + "\n"
    elif source.count(NEW) != 1 or not source.rstrip().endswith(body.rstrip()):
        parser.error("Expected original or rc.2 worker.")

    def once(text, before, after):
        if text.count(before) != 1:
            parser.error("Unsupported or already patched worker. No changes made.")
        return text.replace(before, after)

    health = "inboxReady:inbox.length===1}"
    updated = once(source, health, health[:-1] + ",accountReceipts:true}")
    features = path.with_name("features.js")
    raw = features.read_bytes()
    code = raw.decode()
    target = " const target=`SELECT ref FROM luce_inbox i WHERE owner=? AND device=? AND expires>? AND NOT EXISTS"
    code = once(code, target, """
 const scoped=Object.hasOwn(b,'bot');
 if(scoped && (typeof b.bot!=='string'||!/^[1-9][0-9]{0,11}$/.test(b.bot)))
  return json({error:'Invalid account'},400);
 // Old clients cannot identify an account. Stop if a device spans accounts.
 const scope=scoped ? "i.room GLOB ?" : `NOT EXISTS (
   SELECT 1 FROM luce_inbox other WHERE other.owner=i.owner AND other.device=i.device
   AND other.expires>? AND substr(other.room,instr(other.room,':')+1,
     instr(substr(other.room,instr(other.room,':')+1),':')-1)
     != substr(i.room,instr(i.room,':')+1,instr(substr(i.room,instr(i.room,':')+1),':')-1)
 )`;
 const binding=scoped ? '*:'+b.bot+':*' : now;
""" + target.replace("AND NOT EXISTS", "AND ${scope} AND NOT EXISTS"))
    code = once(code, "if(Object.keys(b).length!==1)return json({error:'Invalid request'},400);",
                "if(Object.keys(b).length!==(scoped?2:1))return json({error:'Invalid request'},400);")
    code = once(code, "now,owner,now,owner,b.device,now);", "now,owner,now,owner,b.device,now,binding);")
    code = once(code, "SELECT ref FROM luce_inbox WHERE owner=? AND device=? AND expires>?) RETURNING draft`,b.state,now,owner,b.draft,owner,b.device,now);",
                "SELECT ref FROM luce_inbox i WHERE owner=? AND device=? AND expires>? AND ${scope}) RETURNING draft`,b.state,now,owner,b.draft,owner,b.device,now,binding);")
    if args.write:
        # Stage both sources first. Publish the capability last.
        staged = []
        for file, old, new in [(features, raw, code), (path, original, updated)]:
            tmp = file.with_name(file.name + ".claims.tmp")
            with tmp.open("xb") as out:
                out.write(new.encode())
            staged.append((file, old, tmp))
        if any(file.read_bytes() != old for file, old, tmp in staged):
            parser.error("Source changed. Discard the staging copy.")
        for file, old, tmp in staged:
            tmp.replace(file)
        print("Patched worker source only. Rebuild and test before deployment.")
    else:
        print("Compatible source found. Dry run only.")


if __name__ == "__main__":
    main()
