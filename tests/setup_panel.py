"""Exercise isolated browser requests without running the terminal credential step."""
from pathlib import Path
import sys
import tempfile
import threading
import shutil
import http.client
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/"dot"))
from link_console import server
from wizard import Wizard


def scenario(browser,width,action):
    with tempfile.TemporaryDirectory() as temp:
        home=Path(temp)/"data"
        app=Wizard(home,action=="sample")
        srv,key=server(app)
        with srv:
            thread=threading.Thread(target=srv.serve_forever,kwargs=dict(poll_interval=.05),daemon=True)
            thread.start()
            address=f"http://127.0.0.1:{srv.server_port}"
            page=browser.new_page(viewport=dict(width=width,height=850))
            page.set_default_timeout(8000)
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda r:errors.append("external request") if not r.url.startswith(address+"/") else None)
            try:
                for path in ("/options","/review","/finish","/exit"):
                    c=http.client.HTTPConnection("127.0.0.1",srv.server_port,timeout=5)
                    c.request("POST",path,b"{}",{"Origin":address,"Content-Type":"application/json"})
                    assert c.getresponse().status==403
                    c.close()
                page.goto(address+"/#"+key)
                expect(page.locator("#demoChoice")).to_be_enabled()
                assert "#" not in page.url
                if action=="sample":
                    expect(page.locator("#localChoice")).to_be_disabled()
                    page.click("#demoChoice")
                else:
                    page.click("#localChoice")
                    page.fill("#bot","100")
                    page.fill("#owner","200")
                    page.fill("#origin","https://demo.example.org")
                page.select_option("#protocol","sse")
                expect(page.locator("#port")).to_have_value("3000")
                page.fill("#path","/../")
                page.click("#forward")
                expect(page.locator("#problem")).to_be_visible()
                page.fill("#path","/api")
                page.click("#forward")
                expect(page.locator("#summary")).to_contain_text("127.0.0.1:3000/api")
                assert page.evaluate("document.documentElement.scrollWidth")<=width
                if action=="sample" and "--screens" in sys.argv:
                    page.screenshot(path=str(root.parent/f"setup-{width}.png"),full_page=True)
                page.click("#back")
                page.fill("#port","3030")
                page.click("#forward")
                expect(page.locator("#summary")).to_contain_text("3030")
                if action=="cancel":
                    with page.expect_response("**/exit"):
                        page.click("#cancel")
                    expect(page.locator("#outcome")).to_contain_text("已取消")
                elif action=="conflict":
                    home.mkdir(mode=0o700)
                    (home/"100").mkdir()
                    page.click("#forward")
                    expect(page.locator("#problem")).to_contain_text("已存在")
                    assert not app.pending and not app.done
                    return
                else:
                    page.click("#forward")
                    expect(page.locator("#outcome")).to_contain_text("模拟完成" if action=="sample" else "私人终端")
                assert app.done and bool(app.pending)==(action=="local")
                assert page.input_value("#bot")=="" and not home.exists()
            finally:
                page.close()
                srv.shutdown()
                thread.join(timeout=3)
                assert not errors,errors


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (390,1366):
        for action in ("sample","cancel","local","conflict"):
            scenario(browser,width,action)
        print("PASS",width,"sample, cancel, terminal handoff, existing folder protection")
    browser.close()
