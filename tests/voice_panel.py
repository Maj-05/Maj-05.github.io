"""Offline voice checks. Only synthetic PCM, an isolated sample panel and local codecs."""
import io
from pathlib import Path
import random
import shutil
import struct
import subprocess
import sys
import time
import wave

from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"dot"))
from bridge import authorized


def fixtures():
    rng=random.Random(41)
    samples=b''.join(struct.pack("<h",rng.randrange(-24,25)) for _ in range(32000))
    with io.BytesIO() as buffer:
        with wave.open(buffer,"wb") as wav:
            wav.setparams((1,2,16000,0,"NONE",""))
            wav.writeframes(samples)
        yield "WAV",buffer.getvalue()
    for label,codec,fmt in [("MP3","libmp3lame","mp3"),("Ogg Opus","libopus","ogg"),
                            ("Ogg Vorbis","libvorbis","ogg")]:
        command=["ffmpeg","-loglevel","error","-f","s16le","-ar","16000","-ac","1",
                 "-i","pipe:0","-c:a",codec,"-threads","1","-f",fmt,"pipe:1"]
        yield label,subprocess.run(command,input=samples,stdout=subprocess.PIPE,check=True).stdout


def check_reference():
    event=dict(post_type="message",message_type="private",sub_type="friend",user_id=200,
               self_id=100,message_id=77,time=int(time.time()),message=[
                   dict(type="reply",data=dict(id="-41",text="private quote")),
                   dict(type="record",data=dict(file="private.ogg",url="https://fixture.invalid/test"))])
    item=authorized(event,"100","200",[])
    assert item["text"]=="[reply][record]"
    assert not any(s in str(item) for s in ("-41","private quote","private.ogg","fixture.invalid"))
    assert authorized(event,"101","200",[]) is None


def verify(page,url,width,files):
    errors,requests=[],[]
    page.on("pageerror",lambda err:errors.append(str(err)))
    page.goto(url)
    expect(page.locator("#total")).to_have_text("2")
    page.click('[data-tab="media"]')
    page.on("request",lambda r: requests.append(r.url) if not r.url.startswith("blob:") else None)
    audio=page.locator("#preview audio")
    meta=page.locator("#meta")
    note=page.locator("#voiceNote")
    ref=page.locator("#voiceRef")

    def select(data):
        page.set_input_files("#file",dict(name="synthetic.dat",mimeType="application/octet-stream",buffer=data))

    for label,data in files:
        select(data)
        expect(meta).to_contain_text(f"{label} · {len(data)} 字节")
        expect(audio).to_be_visible()
        assert audio.evaluate("a=>a.paused && !a.autoplay && a.src.startsWith('blob:') && Math.abs(a.duration-2)<0.2")
        expect(ref).to_have_value("")
        ref.fill("https://fixture.invalid")
        expect(note).to_contain_text("仅接受")
        expect(note.locator("a")).to_have_count(0)
        ref.fill("-41")
        expect(note).to_contain_text("引用 -41（未核验）")
        assert page.evaluate("document.documentElement.scrollWidth")<=width
        audio.evaluate("async a=>{a.muted=true;await a.play()}")
        audio.evaluate("a=>new Promise(resolve=>{a.addEventListener('timeupdate',()=>resolve(),{once:true});setTimeout(resolve,1500)})")
        assert audio.evaluate("a=>a.currentTime>0")
        page.click("#stopAudio")
        assert audio.evaluate("a=>a.paused && a.currentTime===0")
        audio.evaluate("a=>a.play()")
        page.click('[data-tab="home"]')
        assert audio.evaluate("a=>a.paused && a.currentTime===0")
        page.click('[data-tab="media"]')
        audio.evaluate("a=>{window.previous=a;return a.play()}")
        select(data[:-17])
        expect(meta).to_contain_text("损坏")
        assert page.evaluate("previous.paused && !previous.hasAttribute('src')")
        expect(audio).to_have_count(0)
        expect(ref).to_have_value("")
        expect(note).to_be_empty()
    for data,warning in [(b"unsupported SILK","不支持"),(b"x"*8388609,"8 MiB"),
                         (b"#EXTM3U\nhttps://fixture.invalid/audio","不支持")]:
        select(data)
        expect(meta).to_contain_text(warning)
        expect(audio).to_have_count(0)
    select(files[0][1])
    expect(audio).to_be_visible()
    ref.fill("77")
    audio.evaluate("a=>{window.previous=a;a.muted=true;return a.play()}")
    page.click("#clear")
    assert page.evaluate("previous.paused && !previous.hasAttribute('src')")
    expect(note).to_be_empty()
    expect(meta).to_be_empty()
    assert not requests and not errors,(requests,errors)
    print("PASS",width,"four audio codecs, bytes, duration, opt-in playback, stop, local reference, no requests")


if __name__=="__main__":
    check_reference()
    files=list(fixtures())
    with subprocess.Popen([sys.executable,"-B",str(ROOT/"dot/gateway.py"),"panel","--sample"],
                          stdout=subprocess.PIPE,encoding="utf8") as proc:
        try:
            proc.stdout.readline()
            url=proc.stdout.readline().strip()
            assert url.startswith("http://127.0.0.1:")
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=shutil.which("chromium"))
                for width in (390,1366):
                    page=browser.new_page(viewport={"width":width,"height":850})
                    page.set_default_timeout(5000)
                    verify(page,url,width,files)
                    page.close()
                browser.close()
        finally:
            proc.terminate()
