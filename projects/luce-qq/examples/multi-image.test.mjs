import test from 'node:test';
import assert from 'node:assert/strict';
import { readCurrentImages as read } from './multi-image.mjs';
const b = Buffer.from([137,80,78,71,13,10,26,10,0]);
const mk=(id, extras={})=>({id,bytes:b,mime:'image/png',type:'image',source:'current',...extras});
const dm=(attachments,over={})=>({synthetic:true,channel:'dm',sender:'demo-owner',attachments,...over});
test('preserves multi-image order',()=>assert.deepEqual(read(dm([mk('a'),mk('b')])).images.map(x=>x.id),['a','b']));
test('rejects other audiences and non-synthetic messages',()=>{
  for (const over of [{channel:'group'},{sender:'guest'},{synthetic:false},{forwarded:true},{quoted:true}])
    assert.equal(read(dm([mk('a')],over)).images.length,0);
});
test('skips non-current images and images of invalid format',()=>{
  const r=read(dm([mk('a',{source:'quote'}),mk('b',{bytes:Buffer.from('invalid')}),mk('c')]));
  assert.deepEqual(r.images.map(x=>x.id),['c']);assert.equal(r.rejected,1);
});
test('deduplicates and bounds count',()=>{
  const r=read(dm(['a','a','b','c','d','e'].map(id=>mk(id))));
  assert.equal(r.rejected,1);assert.equal(r.omitted,1);assert.equal(r.images.length,4);
});
test('bounds each image and total bytes',()=>{
  const blob=(n)=>{const out=Buffer.alloc(n*1024*1024);b.copy(out);return out;};
  const r=read(dm([mk('x',{bytes:blob(6)}),...['a','b','c'].map(id=>mk(id,{bytes:blob(5)}))]));
  assert.equal(r.rejected,1);assert.equal(r.omitted,1);assert.equal(r.images.length,2);
});
test('reads the current pictures in an explicitly addressed verified group',()=>{
  const group = {channel:'group', groupMembershipVerified:true, sourceVerified:true, mentionsAssistant:true};
  assert.deepEqual(read(dm([mk('a'),mk('b'),mk('x',{source:'history'})],group)).images.map(x=>x.id),['a','b']);
  for (const over of [{mentionsAssistant:false,text:'@Luce'}, {groupMembershipVerified:false},
      {sourceVerified:false},{quoted:true},{forwarded:true}])
    assert.equal(read(dm([mk('a')],{...group,...over})).images.length,0);
});
