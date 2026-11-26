const { db } = require('../db');

async function checkDuplicate(phoneNumber, accountReference) {
  const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  
  const result = await db.execute({
    sql: `SELECT t.id, u.username, t.created_at 
          FROM transactions t
          JOIN users u ON t.initiated_by_user_id = u.id
          WHERE t.phone_number = ? 
            AND t.account_reference = ?
            AND t.status IN ('INITIATED', 'PENDING')
            AND t.created_at > ?
          LIMIT 1`,
    args: [phoneNumber, accountReference, twoMinutesAgo]
  });

  return result.rows[0] || null;
}

module.exports = { checkDuplicate };