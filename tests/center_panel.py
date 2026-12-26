"""Browser checks on a disposable sample panel. Never use a live account."""
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[1]
source=str(root/"dot/sample.link.json")
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (390,1366):
        with subprocess.Popen([sys.executable,"-B",str(root/"dot/gateway.py"),"panel","--sample"],
                              stdout=subprocess.PIPE,encoding="utf8") as proc:
            try:
                proc.stdout.readline()
                url=proc.stdout.readline().strip()
                assert url.startswith("http://127.0.0.1:")
                pages=[]
                errors=[]
                for _ in range(2):
                    page=browser.new_page(viewport={"width":width,"height":900})
                    pages.append(page)
                    page.set_default_timeout(6000)
                    page.on("pageerror",lambda e:errors.append(str(e)))
                    page.goto(url)
                    page.click('[data-tab="rules"]')
                    page.fill("#json",'[ ]')
                    page.click('[data-tab="home"]')
                    page.locator("#cards .primary").first.click()
                    expect(page.locator("#centerTotals")).to_contain_text("0 / 0")
                    page.set_input_files("#centerFile",source)
                    expect(page.locator("#centerAction")).to_contain_text("添加并启用")
                p,other=pages
                p.click("#centerCancel")
                expect(p.locator("#centerHistory")).to_contain_text("暂无")
                p.set_input_files("#centerFile",source)
                p.click("#centerApply")
                expect(p.locator("#centerTotals")).to_contain_text("1 / 1")
                other.click("#centerApply")
                expect(other.locator("#centerNote")).to_contain_text("版本冲突")
                other.click("#centerReload")
                expect(other.locator("#centerTotals")).to_contain_text("1 / 1")
                p.set_input_files("#centerFile",source)
                expect(p.locator("#centerNote")).to_contain_text("预览失败")
                p.click("#centerList button")
                expect(p.locator("#centerAction")).to_contain_text("停用")
                p.select_option("#centerAccount","demo-02")
                expect(p.locator("#centerTotals")).to_contain_text("0 / 0")
                expect(p.locator("#centerApply")).to_be_hidden()
                p.select_option("#centerAccount","demo-01")
                expect(p.locator("#centerTotals")).to_contain_text("1 / 1")
                p.click("#centerList button")
                p.click("#centerApply")
                expect(p.locator("#centerTotals")).to_contain_text("0 / 1")
                p.click("#centerUndo")
                expect(p.locator("#centerAction")).to_contain_text("回滚")
                expect(p.locator("#centerDiff")).to_contain_text("停用 → 启用")
                expect(p.locator("#centerDiff")).to_contain_text("规则新增 2 条")
                assert p.locator("#pluginCenter").evaluate("d=>d.scrollWidth<=d.clientWidth")
                if "--screens" in sys.argv:
                    p.screenshot(path=str(root.parent/f"center-{width}.png"))
                p.click("#centerApply")
                expect(p.locator("#centerTotals")).to_contain_text("1 / 1")
                expect(p.locator("#centerHistory .healthRow")).to_have_count(3)
                p.press("#centerClose","Escape")
                p.click('[data-tab="rules"]')
                assert p.input_value("#json")=="[ ]"
                assert not errors,errors
                for page in pages:
                    page.close()
                print("PASS",width,"account isolation, cancel, install, stale window, disable, restore, editor draft")
            finally:
                proc.terminate()
    browser.close()
