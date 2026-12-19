// Isolated sample: does not fetch, log, save or send image bytes.
const MAX_IMAGES = 4;
const MAX_EACH = 5 * 1024 * 1024;
const MAX_TOTAL = 12 * 1024 * 1024;
const png = Buffer.from([137,80,78,71,13,10,26,10]);
export function readCurrentImages(event) {
  const result = { images: [], rejected: 0, omitted: 0 };
  if (event?.synthetic !== true || event?.quoted || event?.forwarded
      || !Array.isArray(event?.attachments)) return result;
  const ownerDm = event.channel === 'dm' && event.sender === 'demo-owner';
  const taggedGroup = event.channel === 'group' && event.groupMembershipVerified === true
      && event.sourceVerified === true && event.mentionsAssistant === true;
  if (!ownerDm && !taggedGroup) return result;
  let total = 0;
  const seen = new Set();
  for (const a of event.attachments) {
    if (a?.type !== 'image' || a.source !== 'current') continue;
    const { id, bytes, mime } = a;
    if (typeof id !== 'string' || !id.length || seen.has(id)) {result.rejected++; continue;}
    if (!Buffer.isBuffer(bytes) || bytes.length > MAX_EACH
       || !(mime === 'image/png' && bytes.length > 8 && bytes.subarray(0,8).equals(png)
         || mime === 'image/jpeg' && bytes.length > 3 && bytes[0] === 255
           && bytes[1] === 216 && bytes[2] === 255)) {result.rejected++; continue;}
    if (result.images.length >= MAX_IMAGES || total + bytes.length > MAX_TOTAL) {result.omitted++; continue;}
    total += bytes.length;
    seen.add(id);
    result.images.push({ id, mime, bytes });
  }
  return result;
}
