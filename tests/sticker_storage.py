"""Restart both Chromium and the sample process in an isolated temporary profile."""
import json, io, shutil, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
KEY='luce.sample.stickers.v1.demo-01'

def record(page,owner='demo-01',delete=False):
    expect(page.locator('#stSave')).to_be_enabled()
    return page.evaluate("""([owner,drop])=>new Promise((resolve,reject)=>{
      const r=indexedDB.open('luce.sample.stickers')
      r.onsuccess=()=>{
        const db=r.result, tx=db.transaction('libraries',drop?'readwrite':'readonly')
        const store=tx.objectStore('libraries'),q=drop?store.delete(owner):store.get(owner)
        tx.oncomplete=()=>{
          db.close()
          const obj=q.result
          if(!obj) return resolve(null)
          for(const row of obj.rows) if(row.gif){
            let s=''
            for(const byte of row.gif)s+=String.fromCharCode(byte)
            row.gif=btoa(s)
          }
          resolve({owner:obj.owner,rows:obj.rows})
        }
        tx.onabort=()=>reject(tx.error)
      }
    })""",[owner,delete])

def exercise(page,url,stage):
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url)
    loc=page.locator
    def open_lab():
        page.click('[data-tab="rules"]')
        expect(loc('#stickers')).to_be_visible()
    open_lab()
    def count(n):
        expect(loc('#stCount')).to_contain_text(f'共 {n} 张')
    def add(color):
        data=io.BytesIO()
        Image.new('RGB',(400,200),color).save(data,'PNG')
        page.set_input_files('#stFiles',dict(name='private.png',mimeType='image/png',buffer=data.getvalue()))
        expect(loc('#stState')).to_contain_text('已导入 1')
    def check(color):
        page.fill('#stChance','1')
        page.click('#stDraw')
        assert page.eval_on_selector('#stPreview canvas',"""c=>[c.width,c.height,
          ...c.getContext('2d').getImageData(0,0,1,1).data]""")==[120,60,*color,255]
    def read():
        data=record(page)
        return json.dumps(data) if data else None
    msg=loc('#stStorage')
    if stage==0:
        count(0)
        add('red')
        page.click('#stSave')
        assert 'private' not in read()
        add('yellow')
        page.reload()
        open_lab()
        count(1)
        check([255,0,0])
        page.select_option('#stBot','demo-02')
        count(0)
        add('blue')
        page.click('#stSave')
        assert record(page,'demo-02')
    if stage==1:
        expect(loc('#stBot')).to_have_value('demo-01')
        first=json.loads(read())
        second=record(page,'demo-02')
        assert first['owner']=='demo-01' and first['rows'][0]['pixels'].startswith('/wAA//8A')
        assert second['owner']=='demo-02' and second['rows'][0]['pixels'].startswith('AAD//w')
        count(1)
        expect(loc('#stConfirm')).to_be_disabled()
        check([255,0,0])
        before=read()
        page.evaluate("""() => { IDBObjectStore.prototype.put=()=>{throw new DOMException('full','QuotaExceededError')} }""")
        add('green')
        page.click('#stSave')
        expect(msg).to_contain_text('额度不足')
        assert read()==before
        page.reload()
        open_lab()
        count(1)
        check([255,0,0])
        page.click('#stRemove')
        count(0)
        assert read() is None
        page.select_option('#stBot','demo-02')
        check([0,0,255])
    if stage==2:
        count(0)
        other=json.dumps(record(page,'demo-02'))
        for bad in [other,'{','{"owner":"demo-01","rows":[{"kind":"开心","w":1,"h":1,"pixels":"AA=="}]}']:
            page.evaluate('([k,v])=>localStorage.setItem(k,v)',[KEY,bad])
            page.reload()
            open_lab()
            expect(msg).to_contain_text('损坏')
            count(0)
            page.click('#stClear')
            assert not record(page)['rows']
            record(page,delete=True)
        page.select_option('#stBot','demo-02')
        check([0,0,255])
        page.click('#stClear')
        assert not record(page,'demo-02')
        assert page.evaluate('()=>localStorage.length')==0
    assert not errors,errors
    print('PASS browser and sample session',stage)

def restart_test(exercise):
  with tempfile.TemporaryDirectory() as profile, sync_playwright() as p:
    for stage in range(3):
        with subprocess.Popen([sys.executable,'-B',str(ROOT/'dot/gateway.py'),'panel','--sample'],
                              stdout=subprocess.PIPE,encoding='utf8') as proc:
            try:
                proc.stdout.readline()
                url=proc.stdout.readline().strip()
                assert url.startswith('http://127.0.0.1:47631/')
                ctx=p.chromium.launch_persistent_context(profile,executable_path=shutil.which('chromium'))
                try:
                    # Keep the profile, but avoid Chromium's asynchronous tab restoration.
                    exercise(ctx.new_page(),url,stage)
                finally:
                    ctx.close()
            finally:
                proc.terminate()
                proc.wait(timeout=8)

if __name__=='__main__':
    restart_test(exercise)
