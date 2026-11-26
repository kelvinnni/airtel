const { db } = require('../db');

async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split(' ')[1];
  
  const result = await db.execute({
    sql: `SELECT s.id, s.user_id, u.username 
          FROM sessions s
          JOIN users u ON s.user_id = u.id
          WHERE s.id = ? AND s.revoked_at IS NULL`,
    args: [token]
  });

  const session = result.rows[0];

  if (!session) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }

  await db.execute({ sql: 'UPDATE sessions SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?', args: [token] });

  req.user = session;
  next();
}

module.exports = { requireAuth };