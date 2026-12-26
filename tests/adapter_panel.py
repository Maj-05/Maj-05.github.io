"""Visual checks on an isolated in-memory gateway."""
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (390,1366):
        with subprocess.Popen([sys.executable,"-B",str(root/"dot/gateway.py"),"adapters","--sample"],
                              stdout=subprocess.PIPE,encoding="utf8") as proc:
            try:
                proc.stdout.readline()
                url=proc.stdout.readline().strip()
                assert url.startswith("http://127.0.0.1:")
                errors=[]
                pages=[]
                for _ in range(2):
                    p=browser.new_page(viewport={"width":width,"height":900})
                    p.on("pageerror",lambda e:errors.append(str(e)))
                    p.set_default_timeout(7000)
                    p.goto(url)
                    expect(p.locator("#current")).to_contain_text("WS")
                    assert "#" not in p.url
                    pages.append(p)
                p,stale=pages
                stale.click("#preview")
                expect(stale.locator("#change")).to_contain_text("SSE")
                p.fill("#port","65536")
                p.click("#preview")
                expect(p.locator("#feedback")).to_contain_text("端口")
                p.fill("#port","3000")
                p.click("#preview")
                p.click("#cancel")
                expect(p.locator("#feedback")).to_contain_text("已取消")
                expect(p.locator("#undo")).to_be_disabled()
                p.click("#preview")
                p.click("#confirm")
                expect(p.locator("#feedback")).to_contain_text("模拟切换成功")
                expect(p.locator("#current")).to_contain_text("SSE")
                p.click("#undo")
                expect(p.locator("#heading")).to_contain_text("回滚")
                assert p.evaluate("document.documentElement.scrollWidth")<=width
                if "--screens" in sys.argv:
                    p.screenshot(path=str(root.parent/f"adapters-{width}.png"),full_page=True)
                p.click("#confirm")
                expect(p.locator("#history")).to_contain_text("回滚")
                expect(p.locator("#current")).to_contain_text("WS")
                stale.click("#confirm")
                expect(stale.locator("#feedback")).to_contain_text("版本冲突")
                stale.click("#reload")
                expect(stale.locator("#history")).to_contain_text("回滚")
                p.select_option("#account","demo-02")
                expect(p.locator("#history")).to_contain_text("尚无")
                p.click("#exit")
                assert proc.wait(timeout=6)==0
                assert not errors,errors
                for page in pages:
                    page.close()
                print("PASS",width,"cancel, invalid port, switch, rollback, conflict, isolation, exit")
            finally:
                if proc.poll() is None:
                    proc.terminate()
    browser.close()
