"""Optional headless UI test. Only starts the fictional sample dashboard."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import shutil
import json
import io
import wave
import sys
import subprocess
import base64

root=Path(__file__).resolve().parents[1]
with io.BytesIO() as out:
    with wave.open(out,"wb") as audio:
        audio.setparams((1,2,8000,0,"NONE",""))
        audio.writeframes(bytes(16000))
    wav=out.getvalue()
png=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=")
with subprocess.Popen([sys.executable,"-B",str(root/"dot/gateway.py"),"panel","--sample"],
                     stdout=subprocess.PIPE,encoding="utf-8") as proc:
    try:
        proc.stdout.readline()
        url=proc.stdout.readline().strip()
        assert url.startswith("http://127.0.0.1:")
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=shutil.which("chromium"))
            for width in (390,1366):
                page=browser.new_page(viewport={"width":width,"height":850})
                page.set_default_timeout(5000)
                page.on("dialog",lambda d:d.accept())
                errors=[]
                posts=[]
                page.on("pageerror",lambda e:errors.append(str(e)))
                page.on("request",lambda r: posts.append(r.url) if r.method=="POST" else None)
                page.goto(url)
                expect(page.locator('#total')).to_contain_text('2')
                expect(page.locator('#recoveryNotice')).to_be_visible()
                expect(page.locator('#recoveryNotice')).to_contain_text('断线期间可能漏消息')
                assert "#" not in page.url
                assert page.evaluate("document.documentElement.scrollWidth")<=width
                if "--screens" in sys.argv:
                    page.screenshot(path=str(root.parent/f"luce-link-{width}.png"),full_page=True)
                page.click('[data-tab="health"]')
                expect(page.locator('#healthSummary')).to_contain_text('2 个账号')
                expect(page.locator('#healthCards')).to_contain_text('上次正常')
                expect(page.locator('#healthCards')).to_contain_text('消息完整性未知')
                expect(page.locator('#healthCards')).to_contain_text('无法确认消息已全部恢复')
                expect(page.locator('#healthCards')).to_contain_text('记录过期')
                expect(page.locator('#healthCards')).to_contain_text('站点声明支持')
                expect(page.locator('#healthCards')).to_contain_text('尚未确认')
                expect(page.locator('#healthCards')).to_contain_text('演示内存')
                expect(page.locator('#healthCards')).to_contain_text('SSE 事件流 HTTP 404')
                before=len(posts)
                with page.expect_download() as report:
                    page.click('#downloadHealth')
                data=json.loads(report.value.path().read_text())
                assert set(data)=={'generated_utc','version','mode','connections'}
                assert data['mode']=='sample' and data['version']==(root/'VERSION').read_text().strip()
                assert data['connections']==[dict(status='ready',code='ready'),dict(status='stale',code='stream_http_404')]
                assert len(posts)==before
                assert page.evaluate("document.documentElement.scrollWidth")<=width
                if "--screens" in sys.argv:
                    page.screenshot(path=str(root.parent/f"diagnostics-{width}.png"),full_page=True)
                page.click('#health summary')
                expect(page.locator('.upgrade')).to_contain_text('旧程序')
                page.route("**/diagnostics",lambda route:route.fulfill(status=503),times=1)
                page.click('#recheck')
                expect(page.locator('#healthSummary')).to_contain_text('不可用')
                expect(page.locator('#healthCards article')).to_have_count(0)
                expect(page.locator('#downloadHealth')).to_be_disabled()
                page.click('#recheck')
                expect(page.locator('#healthCards article')).to_have_count(3)
                page.click('[data-tab="home"]')
                page.get_by_text("暂停收件",exact=True).first.click()
                expect(page.locator('#paused')).to_contain_text('1')
                page.get_by_text("恢复收件",exact=True).click()
                expect(page.locator('#paused')).to_contain_text('0')
                page.click('[data-tab="rules"]')
                page.click("#test")
                expect(page.locator('#result')).to_contain_text('＊')
                expect(page.locator('#result')).to_contain_text('不含正文')
                page.select_option('#scene','unmentioned')
                page.click('#test')
                expect(page.locator('#result')).to_contain_text('不入箱')
                page.select_option('#scene','group')
                page.select_option('#traceMode','read')
                page.click('#test')
                expect(page.locator('#result')).to_contain_text('处理后正文')
                if "--screens" in sys.argv:
                    page.locator('#result').scroll_into_view_if_needed()
                    page.screenshot(path=str(root.parent/f"trace-{width}.png"))
                assert page.evaluate("document.documentElement.scrollWidth")<=width
                page.select_option('#account',value="demo-01")
                page.click("#load")
                expect(page.locator('#save')).to_be_enabled()
                stale=browser.new_page(viewport={"width":width,"height":850})
                stale.set_default_timeout(5000)
                stale.on("dialog",lambda d:d.accept())
                stale.goto(url)
                stale.click('[data-tab="rules"]')
                stale.select_option('#account',value="demo-01")
                stale.click('#load')
                expect(stale.locator('#save')).to_be_enabled()
                stale.fill('#json','[]')
                original=json.loads(page.input_value('#json'))
                draft=[dict(original[0],match="<svg>"),dict(original[1],name="new")]
                page.fill('#json',json.dumps(draft))
                page.click('#compare')
                for label in ("添加","删除","修改","<svg>"):
                    expect(page.locator('#changes')).to_contain_text(label)
                assert not page.locator("#changes svg").count()
                page.click('#load')
                expect(page.locator('#changes')).to_contain_text("一致")
                page.set_input_files('#pluginFile',str(root/'dot/sample.link.json'))
                expect(page.locator('#plugins')).to_contain_text('demo.privacy@1.0.0')
                page.click('#plugins summary')
                page.locator('#plugins button').first.click()
                expect(page.locator('#plugins summary')).to_contain_text("已启用")
                expect(page.locator('#changes .plus')).to_have_count(3)
                assert page.evaluate("document.documentElement.scrollWidth")<=width
                page.click('#plugins summary')
                page.locator('#plugins button').first.click()
                expect(page.locator('#changes')).to_have_text("添加插件 · demo.privacy@1.0.0")
                page.set_input_files('#pick',str(root/"dot/sample.link.json"))
                expect(page.locator('#feedback')).to_contain_text('3 项测试通过')
                page.click('#save')
                expect(page.locator('#feedback')).to_contain_text('已保存')
                for account in ("demo-02","demo-01"):
                    page.select_option('#account',value=account)
                    page.click('#load')
                    expect(page.locator('#feedback')).to_contain_text(account+' · 已读取')
                    expect(page.locator('#plugins summary')).to_have_count(int(account=="demo-01"))
                expect(page.locator('#plugins summary')).to_contain_text("已启用")
                with page.expect_download() as download:
                    page.click('#export')
                assert json.loads(download.value.path().read_text())==json.loads((root/'dot/sample.link.json').read_text())["rules"]
                page.click("#undo")
                expect(page.locator('#feedback')).to_contain_text('已恢复')
                expect(page.locator('#plugins summary')).to_have_count(0)
                stale.click('#save')
                expect(stale.locator('#feedback')).to_contain_text('版本冲突')
                expect(stale.locator('#save')).to_be_disabled()
                assert json.loads(stale.input_value('#json'))==[]
                stale.close()
                page.click('#load')
                expect(page.locator('#feedback')).to_contain_text('已读取')
                assert json.loads(page.input_value('#json'))==original
                assert page.evaluate("document.documentElement.scrollWidth")<=width
                page.click('[data-tab="media"]')
                n=len(posts)
                for name,mime,data,pattern in [("test.png","image/png",png,"1 × 1"),("test.wav","audio/wav",wav,"1.0 秒")]:
                    page.set_input_files("#file",dict(name=name,mimeType=mime,buffer=data))
                    expect(page.locator('#meta')).to_contain_text(pattern)
                    page.click("#clear")
                assert n==len(posts) and not errors,errors
                page.close()
                print("PASS",width,"diagnostics, retry, pause, resume, mask, diff, toggle, stale window, import, save, export, rollback, preview PNG/WAV without uploads")
            browser.close()
    finally:
        proc.terminate()
