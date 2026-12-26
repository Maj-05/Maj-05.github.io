// Local transport only. No listener, external fetch or deployment configuration.
import {DatabaseSync} from 'node:sqlite';
import {readdirSync, readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';

globalThis.fetch = async (url, options) => {
  assert.equal(String(url), 'https://api.openai.com/test');
  assert.equal(JSON.parse(options.body).data.kind, 'qq_inbox_ref');
  return Response.json({ok:true});
};
const {default: app} = await import('./dist/server/index.js');
const db = new DatabaseSync('fixture.sqlite');
const secret = 'Z'.repeat(32);
if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='subscriptions'").get()) {
  for (const name of readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort())
    db.exec(readFileSync('drizzle/'+name,'utf8'));
  db.prepare("INSERT INTO subscriptions VALUES (?,?,?,?,?,0,'luce.qq_inbox')")
    .run('fixture','sub','https://api.openai.com/test','whsec_'+btoa(secret),Date.now()+3600000);
}
const env = {QQ_BRIDGE_CREDENTIAL:secret, DB:{prepare(query) {
  const stmt = db.prepare(query);
  return {bind: (...args) => ({
    first: () => stmt.get(...args),
    all: () => ({results:stmt.all(...args)}),
    run: () => stmt.run(...args)
  })};
}}};
for await (const line of createInterface({input:process.stdin})) {
  const {url,headers,body} = JSON.parse(line);
  const req = new Request(url,{method:'POST',headers,body});
  assert.equal(new URL(url).origin,'https://fixture.invalid');
  if (new URL(url).pathname.startsWith('/bridge/'))
    assert.equal(req.headers.get('OAI-Sites-Authorization'),'Bearer fixture');
  const res = await app.fetch(req,env);
  process.stdout.write(JSON.stringify([res.status,await res.text()])+'\n');
}
db.close();
