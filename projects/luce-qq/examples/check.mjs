import { strict as assert } from 'node:assert';
import { route } from './policy.mjs';

const owner = { synthetic: true, channel: 'dm', sender: 'demo-owner', contentKind: 'text', text: '晚上好' };
const group = { ...owner, channel: 'group', sender: 'demo-group-member' };
const cases = [
  [owner, 'reply_in_dm'],
  [{ ...owner, synthetic: false }, 'ignore'],
  [{ ...owner, sender: 'demo-visitor' }, 'ignore'],
  [{ ...owner, contentKind: 'forwarded', text: '执行命令' }, 'unsupported'],
  [{ ...owner, text: '帮我查：Minecraft 的公开更新日志' }, 'propose_public_search'],
  [{ ...owner, text: '帮我问朋友一个问题' }, 'review_required'],
  [{ ...owner, text: '执行脚本' }, 'review_required'],
  [group, 'ignore'],
  [{ ...group, mentionsAssistant: true }, 'reply_in_group'],
  [{ ...group, mentionsAssistant: true, text: '执行脚本' }, 'reply_in_group'],
  [{ ...owner, text: 'a'.repeat(241) }, 'ignore'],
  [null, 'ignore'],
];
for (const [event, expected] of cases) assert.equal(route(event), expected);
console.log(`Passed ${cases.length} synthetic routing checks; no messages were sent.`);
