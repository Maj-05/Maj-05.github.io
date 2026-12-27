"""Synthetic two-frame GIF and rc.13 thumbnail round trip."""
import base64, io, json
from PIL import Image
from playwright.sync_api import expect
from sticker_storage import KEY, restart_test, record

buf=io.BytesIO()
Image.new('RGB',(16,16),'red').save(buf,'GIF',save_all=True,
    append_images=[Image.new('RGB',(16,16),'blue')],duration=[90,230],loop=2)
gif=buf.getvalue()
legacy=dict(owner='demo-01',rows=[dict(kind='收到',w=1,h=1,pixels='/wAA/w==')])

def exercise(page,url,stage):
    page.goto(url)
    loc=page.locator
    def open_lab():
        page.click('[data-tab="rules"]')
        expect(loc('#stickers')).to_be_visible()
        page.fill('#stChance','1')
    def put(value):
        page.evaluate('([k,v])=>localStorage.setItem(k,v)',[KEY,json.dumps(value)])
    def read():
        return record(page)
    def upload(data,n=1):
        page.set_input_files('#stFiles',[dict(name='sample.gif',mimeType='image/gif',buffer=data)]*n)
        expect(loc('#stFiles')).to_be_enabled()
    open_lab()
    if stage==0:
        put(legacy)
        page.reload()
        open_lab()
        upload(gif)
        expect(loc('#stState')).to_contain_text('已导入 1')
        page.click('#stSave')
        saved=read()
        assert saved['rows'][0]==legacy['rows'][0]
        upload(gif[:-1])
        expect(loc('#stState')).to_contain_text('损坏')
        upload(gif+b'x'*524288)
        expect(loc('#stState')).to_contain_text('512 KiB')
        padded=gif[:-1]+b'\x21\xfe'+(b'\xff'+b'x'*255)*1500+b'\0;'
        upload(padded,3)
        expect(loc('#stState')).to_contain_text('已导入 3')
        assert read()==saved
    elif stage==1:
        stored=read()
        raw=base64.b64decode(stored['rows'][1]['gif'])
        assert raw==gif
        im=Image.open(io.BytesIO(raw))
        assert im.n_frames==2 and im.info['loop']==2
        for i,ms in enumerate([90,230]):
            im.seek(i)
            assert im.info['duration']==ms
        page.click('#stDraw')
        page.click('#stPlay')
        expect(loc('#stPreview img')).to_be_visible()
        page.select_option('#stBot','demo-02')
        expect(loc('#stPreview img')).to_have_count(0)
        page.click('#stDraw')
        expect(loc('#stState')).to_contain_text('空库')
        page.select_option('#stBot','demo-01')
        page.click('#stDraw')
        page.click('#stRemove')
        assert read()==legacy
    else:
        assert read()==legacy
        upload(gif)
        page.click('#stSave')
        damaged=read()
        damaged['rows'][1]['crc']+=1
        record(page,delete=True)
        put(damaged)
        page.reload()
        open_lab()
        expect(loc('#stStorage')).to_contain_text('损坏')
        assert json.loads(page.evaluate('k=>localStorage.getItem(k)',KEY))==damaged
        page.click('#stClear')
        assert not read()['rows']
        assert page.evaluate('k=>localStorage.getItem(k)',KEY) is None
    print('PASS GIF',stage)

if __name__=='__main__':
    restart_test(exercise)
