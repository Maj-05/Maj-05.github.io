"""Optional local UI test. Synthetic colours only. Requires Chromium, Playwright and Pillow."""
import io
from pathlib import Path
import random
import shutil
import subprocess
import sys

from PIL import Image
from playwright.sync_api import sync_playwright, expect


def picture(image, fmt='PNG'):
    data=io.BytesIO()
    image.save(data,format=fmt)
    return dict(name="fixture."+fmt.lower(),mimeType="image/"+fmt.lower(),buffer=data.getvalue())


red=picture(Image.new("RGB",(64,32),"red"))
blue=picture(Image.new("RGB",(64,32),"blue"),"JPEG")
transparent=picture(Image.new("RGBA",(16,32),(0,0,0,0)))
noise=picture(Image.frombytes('RGB',(600,300),random.Random(7).randbytes(600*300*3)))
palette=Image.new("RGB",(128,96))
rng=random.Random(12)
palette.putdata([(rng.randrange(256),0,0) for _ in range(128*96)])
raw=picture(palette)
animated=io.BytesIO()
Image.new("RGB",(4,4),"red").save(animated,format="PNG",save_all=True,append_images=[Image.new("RGB",(4,4),"blue")])


def verify(page,url,width):
    errors,requests=[],[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(url)
    expect(page.locator('#total')).to_have_text('2')
    page.click('[data-tab="media"]')
    page.on("request",lambda r:requests.append(r.url) if not r.url.startswith("blob:") else None)
    rows=page.locator('.gifFrame')
    status=page.locator('#gifStatus')
    save=page.locator('#saveGif')

    def add(items,count):
        page.set_input_files('#frames',items)
        expect(rows).to_have_count(count)
        expect(page.locator('#frames')).to_be_enabled()

    def export(plays):
        page.select_option('#plays',str(plays))
        page.click('#buildGif')
        expect(save).to_be_enabled()
        expect(status).to_contain_text("未发送到 QQ")
        with page.expect_download() as event:
            save.click()
        result=event.value.path().read_bytes()
        assert result.startswith(b'GIF89a') and len(result)<=8388608
        image=Image.open(io.BytesIO(result))
        assert image.info.get("loop")=={0:0,1:None,3:2}[plays]
        return image

    add([red,blue,transparent],3)
    rows.nth(0).locator('input').fill('120')
    rows.nth(1).locator('input').fill('340')
    rows.nth(1).get_by_text('上移').click()
    gif=export(3)
    assert gif.n_frames==3 and gif.size==(64,32)
    for i,(ms,expected) in enumerate([(340,(0,0,254)),(120,(255,0,0)),(200,(255,255,255))]):
        gif.seek(i)
        assert gif.info['duration']==ms
        assert max(abs(a-b) for a,b in zip(gif.convert('RGB').getpixel((31,15)),expected))<=3
    assert page.evaluate("document.documentElement.scrollWidth")<=width
    rows.first.locator('input').fill('11')
    expect(save).to_be_disabled()
    page.click('#buildGif')
    expect(save).to_be_disabled()
    rows.first.locator('input').fill('50')
    rows.last.get_by_text('移除').click()
    assert export(1).n_frames==2
    page.click('#resetGif')
    expect(rows).to_have_count(0)
    expect(page.locator('#gifResult img')).to_have_count(0)
    add([raw,red],2)
    gif=export(0)
    assert gif.convert('RGB').tobytes()==palette.tobytes()
    page.click('#resetGif')
    add([noise,blue],2)
    gif=export(3)
    assert gif.size==(480,240)
    gif.seek(1)
    gif.load()
    page.click('#resetGif')
    for files,warning in [([red,dict(red,buffer=b"PK\x03\x04")],"不接受动画或 ZIP"),
                          ([dict(red,buffer=animated.getvalue())],"APNG"),
                          ([red]*25,"最多 24 帧"),
                          ([dict(red,buffer=b'x'*(8388608+1))],"8 MiB")]:
        add(files,0)
        expect(status).to_contain_text(warning)
        expect(save).to_be_disabled()
    page.evaluate("""() => {
        const input=document.querySelector('#frames'), dt=new DataTransfer()
        const file=new File([new Uint8Array(8388608)],'size.png')
        for(let i=0;i<5;i++)dt.items.add(file)
        input.files=dt.files
        input.dispatchEvent(new Event('change'))
    }""")
    expect(status).to_contain_text("32 MiB")
    add([red,blue]*12,24)
    assert export(0).n_frames==24
    page.click('#resetGif')
    assert not errors and not requests,(errors,requests)
    print("PASS",width,"order, delay, loops, white matte, LZW resets, scaling, invalid input, local export")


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
                page.set_default_timeout(6000)
                verify(page,url,width)
                page.close()
            browser.close()
    finally:
        proc.terminate()
