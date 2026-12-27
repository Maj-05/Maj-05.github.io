"""Synthetic animations in the local sample panel. Requires Playwright and Chromium."""
import base64
from pathlib import Path
import shutil
from struct import pack
import subprocess
import sys
import zlib

from playwright.sync_api import sync_playwright, expect

# Two solid colours, 200 ms each, no external assets.
GIF = base64.b64decode("R0lGODlhMAAgAIEAAACAgAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFAAAACwAAAAAMAAgAAAIQQABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJkyhTqlzJsqXLlzBjypxJs6bNmQEBACH5BAEUAAEALAAAAAAwACAAgf+lAAAAAAAAAAAAAAhBAAEIHEiwoMGDCBMqXMiwocOHECNKnEixosWLGDNq3Mixo8ePIEOKHEmypMmTKFOqXMmypcuXMGPKnEmzps2ZAQEAOw==")


def chunk(tag, data):
    return pack(">I", len(data))+tag+data+pack(">I", zlib.crc32(tag+data))


def apng(plays=0, poster=False, frames=2):
    data = b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",pack(">IIBBBBB",48,32,8,2,0,0,0))
    data += chunk(b"acTL",pack(">II",frames,plays))
    if poster:
        data += chunk(b"IDAT",zlib.compress(bytes(145*32)))
    seq=0
    for colour in (b"\x10\x90\x88",b"\xff\xbc\x23"):
        data += chunk(b"fcTL",pack(">IIIIIHHBB",seq,48,32,0,0,1,5,0,0))
        seq+=1
        compressed=zlib.compress((b"\0"+colour*48)*32)
        if not poster and seq==1:
            data+=chunk(b"IDAT",compressed)
        else:
            data+=chunk(b"fdAT",pack(">I",seq)+compressed)
            seq+=1
    return data+chunk(b"IEND",b"")


def verify(page, url, width):
    errors, traffic = [], []
    page.on("pageerror",lambda err:errors.append(str(err)))
    page.goto(url)
    expect(page.locator("#total")).to_have_text("2")
    page.click('[data-tab="media"]')
    page.on("request",lambda req:traffic.append(req.url) if not req.url.startswith("blob:") else None)
    expect(page.locator("#viewer")).to_contain_text("未发送到 QQ")
    meta=page.locator("#meta")

    def load(data, expected):
        page.set_input_files("#file",dict(name="fixture.dat",mimeType="application/octet-stream",buffer=data))
        expect(meta).to_contain_text(expected)

    for data,kind in [(GIF,"GIF"),(apng(),"APNG")]:
        load(data,kind+" · 48 × 32 · 2 帧 · 无限循环")
        image=page.locator("#preview img")
        first=image.screenshot()
        for _ in range(10):
            page.wait_for_timeout(75)
            if first!=image.screenshot():
                break
        else:
            raise AssertionError(kind+" did not animate")
        page.click("#motion")
        expect(page.locator("#preview canvas")).to_be_visible()
        page.click("#motion")
        expect(image).to_be_visible()
        page.click("#clear")
        expect(meta).to_be_empty()
        expect(page.locator("#preview > *")).to_have_count(0)
    page.emulate_media(reduced_motion="reduce")
    load(apng(3,True),"2 帧 · 共播放 3 次")
    expect(page.locator("#preview canvas")).to_be_visible()
    load(GIF.replace(b"NETSCAPE2.0\x03\x01\0\0",b"NETSCAPE2.0\x03\x01\x02\0"),"首播后重复 2 次")
    expect(page.locator("#preview canvas")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth")<=width
    for data,message in [(GIF[:-1],"损坏"),(apng()[:49]+b"\x01"+apng()[50:],"损坏"),(apng(frames=3),"损坏"),(apng(frames=1001),"超过"),
                         (GIF[:6]+b"\xff\xff"+GIF[8:],"超过"),(b"<svg><image href='https://invalid.invalid'/></svg>","不支持")]:
        load(data,message)
        expect(page.locator("#preview > *")).to_have_count(0)
        expect(page.locator("#motion")).to_be_hidden()
    assert not errors and not traffic,(errors,traffic)
    print("PASS",width,"animated GIF/APNG, poster, loop counts, static mode, replay, clear, invalid input, no requests")


root=Path(__file__).resolve().parents[1]
with subprocess.Popen([sys.executable,"-B",str(root/"dot/gateway.py"),"panel","--sample"],
                      stdout=subprocess.PIPE,encoding="utf8") as proc:
    try:
        proc.stdout.readline()
        url=proc.stdout.readline().strip()
        assert url.startswith("http://127.0.0.1:")
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=shutil.which("chromium"))
            for width in (390,1366):
                page=browser.new_page(viewport={"width":width,"height":850})
                page.set_default_timeout(4000)
                verify(page,url,width)
                page.close()
            browser.close()
    finally:
        proc.terminate()
