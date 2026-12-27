"""Regression for retained preview nodes and stale replay handlers on account switch."""
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
with subprocess.Popen([sys.executable,"-B",str(root/"dot/gateway.py"),"panel","--sample"],
                      stdout=subprocess.PIPE,encoding="utf8") as proc:
    try:
        proc.stdout.readline()
        url=proc.stdout.readline().strip()
        assert url.startswith("http://127.0.0.1:")
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=shutil.which("chromium"))
            page=browser.new_page()
            page.set_default_timeout(4000)
            page.goto(url)
            expect(page.locator("#total")).to_have_text("2")
            page.click('[data-tab="media"]')
            page.click("#quoteSamples summary")
            for mode,tag in [("no-preference","img"),("reduce","canvas")]:
                page.emulate_media(reduced_motion=mode)
                page.select_option("#quoteAccount","demo-01")
                page.click("#quoteOpen")
                expect(page.locator("#preview "+tag)).to_be_visible()
                page.evaluate("""() => {
                    window.oldNode=document.querySelector('#preview > *')
                    window.oldReplay=document.querySelector('#motion').onclick
                }""")
                page.select_option("#quoteAccount","demo-02")
                expect(page.locator("#preview > *")).to_have_count(0)
                result=page.evaluate("""async () => {
                    oldReplay()
                    await new Promise(resolve=>setTimeout(resolve,50))
                    return [oldNode.naturalWidth ?? oldNode.width,
                            document.querySelector('#preview').childElementCount,
                            document.querySelector('#quotePlaying').textContent]
                }""")
                print(mode,result)
                assert result==[0,0,""],"previous account retained or re-opened"
            browser.close()
    finally:
        proc.terminate()
