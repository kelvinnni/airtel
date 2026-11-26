const db = require('../db');

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split(' ')[1];
  
  // Check if session exists and is not revoked
  const session = db.prepare(`
    SELECT s.id, s.user_id, u.username 
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.id = ? AND s.revoked_at IS NULL
  `).get(token);

  if (!session) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }

  // Update last seen
  db.prepare('UPDATE sessions SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?').run(token);

  req.user = session;
  next();
}

module.exports = { requireAuth };