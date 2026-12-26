import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {claimMessage} from './claims.mjs';

function fixture(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  sql.exec('CREATE TABLE qq_chat_claims(message_id TEXT PRIMARY KEY,received_at INTEGER NOT NULL)');
  const db = {prepare: query => ({bind: (...args) => ({first: () => sql.prepare(query).get(...args)})})};
  return async (id, room, now=100000) => Boolean(await claimMessage(db,now,id,room));
}

test('v2 separates accounts but suppresses same-account retries across rooms', async t => {
  const claim = fixture(t);
  assert.equal(await claim('-41','group:100:300'),true);
  assert.equal(await claim('-41','group:101:300'),true);
  assert.equal(await claim('-41','private:100:234'),false);
  assert.equal(await claim('41','group:100:300'),true);
});
test('old rows and IDs-only claims block scoped retries', async t => {
  const claim = fixture(t);
  assert.equal(await claim('41'),true);
  assert.equal(await claim('41'),false);
  assert.equal(await claim('41','group:101:300'),false);
});
test('unscoped retries respect exact IDs, including minus sign and delimiter', async t => {
  const claim = fixture(t);
  assert.equal(await claim('-410','group:100:300'),true);
  assert.equal(await claim('-410'),false);
  assert.equal(await claim('-41'),true);
  assert.equal(await claim('410'),true);
});
test('all accounts share the same rolling minute limit', async t => {
  const claim = fixture(t);
  for(let i=1;i<=20;i++) assert.equal(await claim('9','group:'+i+':300'),true);
  assert.equal(await claim('10','group:21:300',159999),false);
  assert.equal(await claim('10','group:21:300',160000),true);
});
