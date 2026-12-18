// Synthetic, local-only policy example. No QQ, Codex, or GitHub calls.
const PUBLIC_SEARCH = /^帮我(?:查|搜)(?:一下)?[：: ]+(.{1,120})$/u;
const SIDE_EFFECT = /^(?:发送|转发|上传|下载|删除|执行|运行|修改|部署|帮我问)/u;
const syntheticOwner = 'demo-owner';

export function route(event) {
  if (!event || event.synthetic !== true) return 'ignore';
  if (event.contentKind !== 'text' || typeof event.text !== 'string') return 'unsupported';
  if (event.channel === 'group') return event.mentionsAssistant === true ? 'reply_in_group' : 'ignore';
  if (event.channel !== 'dm' || event.sender !== syntheticOwner) return 'ignore';

  const body = event.text.trim();
  if (!body || body.length > 240) return 'ignore';
  if (PUBLIC_SEARCH.test(body)) return 'propose_public_search';
  if (SIDE_EFFECT.test(body)) return 'review_required';
  return 'reply_in_dm';
}
