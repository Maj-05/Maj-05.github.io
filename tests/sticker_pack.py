"""Migrate one synthetic rc.14 GIF, add 23 large copies, restart, delete."""
import base64, json, zlib
from playwright.sync_api import expect
from sticker_gif import gif
from sticker_storage import KEY, record, restart_test

padded=gif[:-1]+b'\x21\xfe'+(b'\xff'+b'x'*255)*256+b'\0;'
legacy={'owner':'demo-01','rows':[dict(kind='收到',gif=base64.b64encode(gif).decode(),
                                      crc=zlib.crc32(gif))]}

def exercise(page,url,stage):
    page.goto(url)
    loc=page.locator
    if stage==0:
        page.evaluate('([k,v])=>localStorage.setItem(k,v)',[KEY,json.dumps(legacy)])
        page.reload()
    page.click('[data-tab="rules"]')
    expect(loc('#stickers')).to_be_visible()
    expect(loc('#stSave')).to_be_enabled()
    def upload(n):
        page.set_input_files('#stFiles',[dict(name='demo.gif',mimeType='image/gif',buffer=padded)]*n)
        expect(loc('#stFiles')).to_be_enabled()
    def old():
        return page.evaluate('k=>localStorage.getItem(k)',KEY)
    if stage==0:
        expect(loc('#stCount')).to_contain_text('共 1 张')
        upload(23)
        expect(loc('#stCount')).to_contain_text('共 24 张')
        upload(1)
        expect(loc('#stState')).to_contain_text('超出')
        page.evaluate("""()=>{window.put=IDBObjectStore.prototype.put
          IDBObjectStore.prototype.put=function(...args){
            window.put.apply(this,args)
            this.transaction.abort()
          }}""")
        page.click('#stSave')
        expect(loc('#stStorage')).to_contain_text('失败')
        assert not record(page) and json.loads(old())==legacy
        page.evaluate('()=>{IDBObjectStore.prototype.put=window.put}')
        page.click('#stSave')
        expect(loc('#stStorage')).to_contain_text('已保存 24')
        assert old() is None
    if stage==1:
        rows=record(page)['rows']
        assert len(rows)==24 and rows[0]==legacy['rows'][0]
        assert all(base64.b64decode(r['gif'])==padded for r in rows[1:])
        page.fill('#stChance','1')
        page.click('#stDraw')
        page.click('#stPlay')
        expect(loc('#stPreview img')).to_be_visible()
        page.click('#stRemove')
        assert len(record(page)['rows'])==23
        page.select_option('#stBot','demo-02')
        expect(loc('#stCount')).to_contain_text('共 0 张')
        upload(1)
        page.click('#stSave')
        assert len(record(page,'demo-02')['rows'])==1
    if stage==2:
        assert len(record(page)['rows'])==23
        page.click('#stClear')
        assert not record(page) and not old()
        assert len(record(page,'demo-02')['rows'])==1
    print('PASS multi-GIF',stage)

restart_test(exercise)
