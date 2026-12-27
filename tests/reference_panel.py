"""Local synthetic reference checks. No deployed accounts or media sources."""
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright, expect


def verify(page,url,width):
    errors,requests=[],[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(url)
    expect(page.locator("#total")).to_have_text("2")
    page.click('[data-tab="media"]')
    page.on("request",lambda r:requests.append(r.url) if not r.url.startswith("blob:") else None)
    page.click("#quoteSamples summary")
    open_button=page.locator("#quoteOpen")
    original=page.locator("#quoteSource")
    playing=page.locator("#quotePlaying")
    preview=page.locator("#preview > *")
    expect(page.locator("#quoteText")).to_contain_text("小禾 #101")
    expect(original).to_contain_text("demo-01 / 配色组 / 阿青 #-41")
    expect(preview).to_have_count(0)
    open_button.click()
    expect(page.locator("#meta")).to_contain_text("GIF · 48 × 32 · 2 帧")
    expect(playing).to_contain_text("#101 → demo-01 / 配色组 / 阿青 #-41")
    assert page.evaluate("document.documentElement.scrollWidth")<=width
    for event,warning in [('102','缺少原消息'),('103','已撤回'),('104','发送者与原消息不匹配'),
                          ('105','附件缺失'),('106','跨账号引用'),('107','附件归属不匹配')]:
        page.select_option("#quoteEvent",event)
        expect(page.locator("#quoteState")).to_contain_text(warning)
        expect(open_button).to_be_disabled()
        expect(preview).to_have_count(0)
        expect(playing).to_be_empty()
        if event in ('102','103','104','106'):
            expect(original).to_be_empty()
        # Even forcibly clicking a disabled control must re-check ownership.
        open_button.evaluate("b=>{b.disabled=false;b.click()}")
        expect(open_button).to_be_disabled()
        expect(preview).to_have_count(0)
    page.select_option("#quoteEvent","101")
    page.evaluate("""() => {
        const read=File.prototype.arrayBuffer
        File.prototype.arrayBuffer=function(){
          File.prototype.arrayBuffer=read
          return new Promise(resolve=>{window.finishRead=()=>resolve(read.call(this))})
        }
    }""")
    open_button.click()
    page.select_option("#quoteAccount","demo-02")
    page.evaluate("async()=>{finishRead();await new Promise(resolve=>setTimeout(resolve,100))}")
    expect(preview).to_have_count(0)
    expect(page.locator("#quoteEvent option")).to_have_count(1)
    expect(page.locator("#quoteText")).to_contain_text("阿岚 #201")
    expect(original).to_contain_text("demo-02 / 录音组 / 小满 #-41")
    open_button.click()
    expect(playing).to_contain_text("#201 → demo-02 / 录音组 / 小满 #-41")
    expect(page.locator("#meta")).to_contain_text("WAV · 8044 字节 · 1.0 秒")
    expect(page.locator("#voiceRef")).to_be_hidden()
    audio=page.locator("#preview audio")
    assert audio.evaluate("a=>a.paused && a.src.startsWith('blob:')")
    audio.evaluate("a=>{window.previous=a;a.muted=true;return a.play()}")
    page.select_option("#quoteAccount","demo-01")
    assert page.evaluate("previous.paused && !previous.hasAttribute('src')")
    expect(preview).to_have_count(0)
    expect(playing).to_be_empty()
    assert not requests and not errors,(requests,errors)
    print("PASS",width,"same ID, provenance, denial cases, cancelled read, stop, no network")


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
                page.set_default_timeout(4500)
                verify(page,url,width)
                page.close()
            page=browser.new_page()
            page.route("**/accounts",lambda route:route.fulfill(json={"sample":False,"accounts":[]}))
            page.goto(url)
            expect(page.locator("#source")).to_contain_text("本机模式")
            page.click('[data-tab="media"]')
            expect(page.locator("#quoteSamples")).to_be_hidden()
            expect(page.locator("#quoteAccount option")).to_have_count(0)
            browser.close()
    finally:
        proc.terminate()
