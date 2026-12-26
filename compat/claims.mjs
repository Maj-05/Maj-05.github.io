// Call only after validating the signed decimal ID and the optional v2 room.
// Legacy claims have no colon. Never expose the composite key to QQ or webhooks.
async function claimMessage(db, now, messageId, room) {
  const account = room?.split(':')[1];
  const key = account ? messageId + ':' + account : messageId;
  return db.prepare(`
    INSERT OR IGNORE INTO qq_chat_claims(message_id,received_at)
    SELECT ?,? WHERE
      (SELECT COUNT(*) FROM qq_chat_claims WHERE received_at>?) < 20
      AND NOT EXISTS (SELECT 1 FROM qq_chat_claims WHERE message_id=?)
      AND (?=1 OR NOT EXISTS (
        SELECT 1 FROM qq_chat_claims WHERE message_id GLOB ?
      ))
    RETURNING message_id
  `).bind(key, now, now-60000, messageId, account ? 1 : 0, messageId + ':*').first();
}

export {claimMessage};
