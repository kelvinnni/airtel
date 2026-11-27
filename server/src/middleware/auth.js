const { db } = require('../db');

async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split(' ')[1];
  
  // Calculate how many minutes have passed since last_seen_at
  const result = await db.execute({
    sql: `SELECT s.id, s.user_id, u.username, 
                 (julianday(CURRENT_TIMESTAMP) - julianday(s.last_seen_at)) * 24 * 60 AS minutes_inactive
          FROM sessions s
          JOIN users u ON s.user_id = u.id
          WHERE s.id = ? AND s.revoked_at IS NULL`,
    args: [token]
  });

  const session = result.rows[0];

  if (!session) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }

  // Check if inactive for more than 15 minutes
  if (session.minutes_inactive > 15) {
    // Revoke the session in the database
    await db.execute({
      sql: 'UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?',
      args: [token]
    });
    return res.status(401).json({ error: 'Session expired due to 15 minutes of inactivity. Please log in again.' });
  }

  // Update last seen to keep the session alive
  await db.execute({ 
    sql: 'UPDATE sessions SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?', 
    args: [token] 
  });

  req.user = session;
  next();
}

module.exports = { requireAuth };