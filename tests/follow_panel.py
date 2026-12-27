"""Exercise the browser-only group lab with a controllable clock and synthetic text."""
from pathlib import Path
import re
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]


def exercise(page,url,width):
    requests,errors=[],[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:requests.append(r.url) if r.method=='POST' else None)
    page.add_init_script("""{
        const t=Date.now()
        window.elapsed=0
        Date.now=()=>t+window.elapsed
        Object.defineProperty(performance,'now',{value:()=>t-performance.timeOrigin+window.elapsed})
    }""")
    page.goto(url)
    expect(page.locator('#total')).to_have_text('2')
    page.click('[data-tab="rules"]')
    expect(page.locator('#json')).to_have_value(re.compile('DEMO-7788'))
    expect(page.locator('#followLab')).to_be_visible()
    rows=page.locator('#followHistory li')
    budget=page.locator('#followBudget')
    info=page.locator('#followInfo')
    confirm=page.locator('#followConfirm')
    def send(text,mention=False):
        page.fill('#followText',text)
        button=page.locator('#followMention' if mention else '#followReceive')
        button.click()
        expect(button).to_be_enabled()
    send("重启后不延续")
    expect(rows).to_have_count(0)
    send("小露露，误触测试")
    expect(rows).to_have_count(0)
    send("/local 不得读入",True)
    expect(info).to_contain_text("拦截")
    expect(rows).to_have_count(0)
    send("小露，测试 DEMO-7788")
    expect(rows).to_have_text(["小露，测试 ＊"])
    expect(budget).to_contain_text("300 秒 · 已读 1 / 10 条 · 可回复 5 轮")
    for selector in ('#followBot','#followGroup','#followActor'):
        page.select_option(selector,index=1)
        send("不能跨会话")
        expect(rows).to_have_count(0)
        expect(confirm).to_be_disabled()
        page.select_option(selector,index=0)
        expect(rows).to_have_count(1)
    page.evaluate('window.elapsed=299000')
    send("追加",True)
    expect(budget).to_contain_text('剩余 1 秒')
    confirm.click()
    expect(confirm).to_be_disabled()
    expect(budget).to_contain_text('可回复 4 轮')
    page.evaluate('window.elapsed=300000')
    send("到期后普通消息")
    expect(rows).to_have_count(0)
    expect(confirm).to_be_disabled()
    send("重新开启",True)
    for i in range(4):
        confirm.click()
        send("续聊 "+str(i))
    confirm.click()
    send("不能重置",True)
    expect(budget).to_contain_text("可回复 0 轮")
    expect(rows).to_have_count(5)
    page.click('#followReset')
    for i in range(11):
        send("第"+str(i+1)+"条",i==0)
    expect(rows).to_have_count(10)
    expect(info).to_contain_text('上限')
    confirm.click()
    expect(budget).to_contain_text('可回复 4 轮')
    page.click('#followLab summary')
    for key,value in [('Seconds','60'),('Limit','2'),('Rounds','1'),('Name','Dot')]:
        page.fill('#follow'+key,value)
    expect(rows).to_have_count(0)
    send("小露，旧名称")
    expect(rows).to_have_count(0)
    send("Dot: hi")
    expect(budget).to_contain_text("60 秒 · 已读 1 / 2 条 · 可回复 1 轮")
    page.click('#followTick')
    expect(rows).to_have_count(0)
    expect(info).to_contain_text("已到期")
    page.fill('#followLimit','11')
    send("Dot，越界")
    expect(info).to_contain_text("检查")
    page.fill('#followLimit','2')
    send("Dot，恢复")
    confirm.click()
    page.select_option('#scene','private')
    page.click('#test')
    expect(page.locator('#result')).to_contain_text('仅编号和时间')
    expect(budget).to_contain_text("可回复 0 轮")
    assert page.evaluate('document.documentElement.scrollWidth')<=width
    # A fragment-only navigation would keep the same document and its JS state.
    page.goto("about:blank")
    page.goto(url)
    page.click('[data-tab="rules"]')
    expect(page.locator('#followLab')).to_be_visible()
    send('刷新后不延续')
    expect(rows).to_have_count(0)
    send("开启",True)
    expect(rows).to_have_count(1)
    page.fill('#json','[]')
    expect(rows).to_have_count(0)
    # Complete a real loopback rule check after switching the speaker.
    delayed=[]
    page.route('**/simulate',lambda route:delayed.append(route),times=1)
    page.fill('#followText','慢响应')
    with page.expect_request('**/simulate'):
        page.click('#followMention')
    page.select_option('#followActor',index=1)
    delayed[0].continue_()
    page.wait_for_load_state('networkidle')
    expect(rows).to_have_count(0)
    page.select_option('#followActor',index=0)
    expect(rows).to_have_count(0)
    assert all(u.startswith(url.split('/#')[0]+'/') and u.rsplit('/',1)[-1] in
               {'example','accounts','simulate','trace'} for u in requests),requests
    assert not errors,errors
    send("关闭进程前开启",True)
    expect(rows).to_have_count(1)
    print("PASS",width,"mention/name, policy, isolation, expiry, budgets, private, reset")


with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'))
    for width in (390,1366):
        with subprocess.Popen([sys.executable,'-B',str(ROOT/'dot/gateway.py'),'panel','--sample'],
                              stdout=subprocess.PIPE,encoding='utf8') as proc:
            try:
                proc.stdout.readline()
                url=proc.stdout.readline().strip()
                assert url.startswith("http://127.0.0.1:")
                page=browser.new_page(viewport={'width':width,'height':850})
                page.set_default_timeout(5000)
                exercise(page,url,width)
                page.close()
            finally:
                proc.terminate()
                proc.wait(timeout=8)
    browser.close()
