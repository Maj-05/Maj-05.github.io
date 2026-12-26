// Run from the site's features.test.mjs with its existing in-memory setup.
import test from 'node:test';
import assert from 'node:assert/strict';

export function lifecycle(setup) {
  const device='a'.repeat(32), a='group:100:300', b='group:101:300';
  test('account-specific take, receipt, concurrent retry and unknown delivery',async t=>{
    const {api,receive,call}=setup(t);
    assert.equal((await api('health',{})).accountReceipts,true);
    const queue=async room=>{
      const {ref}=await receive('-41',{device,room});
      const {draft}=await call('qq_draft',{ref,text:room});
      assert.equal((await call('qq_confirm_reply',{draft,confirm:'SEND'})).state,'queued');
      return {ref,draft};
    };
    const first=await queue(a), second=await queue(b);
    assert.notEqual(first.ref,second.ref);
    assert.equal((await receive('-41',{device,room:a})).status,409);
    const take=async bot=>(await api('v2/take',{device,bot})).reply;
    assert.equal((await api('v2/take',{device})).reply,null);
    assert.equal((await api('v2/take',{device,bot:'*'})).status,400);
    assert.equal(await take('10'),null);
    assert.equal((await take('101')).ref,second.ref);
    const ack=bot=>api('v2/ack',{device,bot,draft:second.draft,state:'unknown'});
    assert.equal((await ack('100')).status,409);
    assert.equal((await ack(undefined)).status,409);
    assert.equal((await ack('101')).status,200);
    assert.equal((await ack('101')).status,409);
    assert.equal(await take('101'),null);
    assert.ok((await call('qq_draft',{ref:second.ref,text:'retry'})).error);
    const hits=(await Promise.all([take('100'),take('100')])).filter(Boolean);
    assert.deepEqual(hits.map(x=>x.ref),[first.ref]);
    assert.equal(await take('100'),null); // simulate lost receipt
    assert.equal((await api('v2/ack',{device,bot:'100',draft:first.draft,state:'sent'})).status,200);
  });
  test('same ID recall and old unscoped rows',async t=>{
    const {api,receive,call}=setup(t);
    const {ref}=await receive('42',{device,room:a});
    const other=await receive('42',{device,room:b});
    const retract=room=>api('v2/retract',{device,ref,room,message_id:'42'});
    assert.equal((await retract(b)).status,409);
    assert.equal((await retract(a)).status,200);
    assert.deepEqual((await call('qq_inbox',{message_id:'42'})).messages.map(x=>x.ref),[other.ref]);
    await api('qq-inbox',{messageId:'43',receivedAt:Math.floor(Date.now()/1000)});
    assert.equal((await receive('43',{device,room:b})).status,409);
    const [old]=(await call('qq_inbox',{message_id:'43'})).messages;
    assert.equal(old.room,null);
    assert.equal(old.can_reply,false);
  });
}
