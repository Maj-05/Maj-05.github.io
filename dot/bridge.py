"""Minimal OneBot event checks. No client or site credentials."""
import re
import time
import urllib.request

QQ_ID = re.compile(r"[1-9][0-9]{0,11}")
MESSAGE_ID = re.compile(r"-?[1-9][0-9]{0,10}")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def authorized(event, bot, owner, groups):
    if not isinstance(event, dict) or event.get("post_type") != "message":
        return
    actor = str(event.get("user_id"))
    mid = str(event.get("message_id"))
    scene = event.get("message_type")
    at = event.get("time")
    if (str(event.get("self_id")) != bot or not QQ_ID.fullmatch(actor) or actor == bot
            or not MESSAGE_ID.fullmatch(mid) or not isinstance(at, int) or not -10 <= time.time()-at <= 40):
        return
    parts = event.get("message")
    if not isinstance(parts, list) or len(parts) > 100:
        return
    lines, mentioned = [], False
    for part in parts:
        if not isinstance(part, dict) or not isinstance(part.get("data"), dict):
            return
        kind, data = part.get("type"), part["data"]
        if kind == "at" and str(data.get("qq")) == bot:
            mentioned = True
        elif kind == "text" and isinstance(data.get("text"), str):
            lines.append(data["text"])
        elif kind in ("image", "record", "video", "file", "face", "reply", "at"):
            lines.append("[" + kind + "]")
    text = "".join(lines).strip()
    if not text or "\0" in text or len(text.encode("utf-16-le")) > 4000:
        return
    if scene == "private" and actor == owner and event.get("sub_type") == "friend":
        target = actor
    elif scene == "group" and mentioned and str(event.get("group_id")) in groups:
        target = str(event["group_id"])
    else:
        return
    return {"messageId": mid, "receivedAt": at, "actor": actor, "text": text,
            "role": "owner" if actor == owner else "guest", "room": f"{scene}:{bot}:{target}"}
