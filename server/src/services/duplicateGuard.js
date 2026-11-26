const db = require('../db');

function checkDuplicate(phoneNumber, accountReference) {
  // Look for pending/initiated transactions for this phone + reference in the last 2 minutes
  const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  
  const recent = db.prepare(`
    SELECT t.id, u.username, t.created_at 
    FROM transactions t
    JOIN users u ON t.initiated_by_user_id = u.id
    WHERE t.phone_number = ? 
      AND t.account_reference = ?
      AND t.status IN ('INITIATED', 'PENDING')
      AND t.created_at > ?
    LIMIT 1
  `).get(phoneNumber, accountReference, twoMinutesAgo);

  return recent || null;
}

module.exports = { checkDuplicate };