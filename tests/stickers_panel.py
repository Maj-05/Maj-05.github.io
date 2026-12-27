"""Browser-only sticker library with synthetic PNGs."""
from pathlib import Path
import io, shutil, subprocess, sys
from PIL import Image
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]

def sample(color):
    data=io.BytesIO()
    Image.new('RGB',(20,20),color).save(data,'PNG')
    return dict(name=color+'.png',mimeType='image/png',buffer=data.getvalue())

def exercise(page,url,width):
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url)
    page.click('[data-tab="rules"]')
    loc=page.locator
    expect(loc('#stickers')).to_be_visible()
    requests=[]
    page.on('request',lambda r:requests.append(r.url))
    state=loc('#stState')
    ok=loc('#stConfirm')
    def draw(expected):
        page.click('#stDraw')
        expect(state).to_have_text(expected)
        assert ok.is_enabled()==expected.startswith('候选')
    def upload(files):
        page.set_input_files('#stFiles',files)
        expect(loc('#stFiles')).to_be_enabled()
    expect(loc('#stChance')).to_have_value('0.2')
    draw('空库 · 仅文字')
    upload([sample('red'),sample('blue'),dict(name='bad.png',mimeType='image/png',buffer=b'bad')])
    expect(state).to_have_text('已导入 2 张，跳过 1 张')
    page.fill('#stSeed','2000')
    draw('候选 · blue.png')
    expect(loc('#stPreview canvas')).to_be_visible()
    ok.click()
    expect(ok).to_be_disabled()
    expect(state).to_contain_text('已模拟添加')
    draw('候选 · blue.png')
    page.select_option('#stKind','收到')
    expect(ok).to_be_disabled()
    draw('无匹配类别 · 仅文字')
    page.select_option('#stKind','开心')
    page.fill('#stSeed','0')
    draw('未抽中 · 仅文字')
    page.fill('#stChance','1')
    draw('候选 · red.png')
    page.select_option('#stBot','demo-02')
    expect(loc('#stPreview canvas')).to_have_count(0)
    draw('空库 · 仅文字')
    upload([sample('green')])
    draw('候选 · green.png')
    page.select_option('#stBot','demo-01')
    draw('候选 · red.png')
    page.fill('#stChance','0')
    draw('未抽中 · 仅文字')
    for field,values in [('Chance',['','-0.1','1.01']),('Seed',['-1','1.5','1000000'])]:
        for value in values:
            page.fill('#st'+field,value)
            draw('请检查概率与种子范围 · 仅文字')
        page.fill('#st'+field,'1')
    upload([sample('red')]*18)
    expect(loc('#stCount')).to_contain_text('共 20 张')
    upload([sample('blue')])
    expect(state).to_contain_text('超出')
    page.click('#stClear')
    draw('空库 · 仅文字')
    page.select_option('#stBot','demo-02')
    draw('候选 · green.png')
    page.evaluate("""() => { const decode=window.createImageBitmap; window.createImageBitmap=file=>new Promise(resolve=>{window.resumeDecode=()=>resolve(decode(file))}) }""")
    page.set_input_files("#stFiles",sample("red"))
    page.wait_for_function("!!window.resumeDecode")
    page.select_option("#stBot","demo-01")
    page.evaluate("window.resumeDecode()")
    draw("空库 · 仅文字")
    page.select_option("#stBot","demo-02")
    expect(loc("#stCount")).to_contain_text("共 1 张")
    assert not requests and not errors,(requests,errors)
    print('PASS',width,'stickers, seed, boundaries, isolation, no requests')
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
