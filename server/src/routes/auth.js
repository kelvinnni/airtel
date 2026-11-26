const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username.toLowerCase());
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  // Check Lockout
  const now = new Date().toISOString();
  if (user.locked_until && user.locked_until > now) {
    return res.status(403).json({ error: 'Account locked due to multiple failed attempts. Try again in 15 minutes.' });
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    const attempts = user.failed_attempts + 1;
    const lockUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    
    db.prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(attempts, lockUntil, user.id);
    
    if (lockUntil) {
      db.prepare(`INSERT INTO audit_log (actor_user_id, event_type, event_detail) VALUES (?, 'LOGIN_LOCKOUT', ?)`).run(user.id, JSON.stringify({ attempts }));
      return res.status(403).json({ error: 'Account locked for 15 minutes due to 5 failed attempts.' });
    }
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  // Success - Reset lockout
  db.prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = CURRENT_TIMESTAMP WHERE id = ?').run(user.id);

  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (id, user_id, ip_address, user_agent) VALUES (?, ?, ?, ?)').run(token, user.id, req.ip, req.headers['user-agent']);
  db.prepare(`INSERT INTO audit_log (actor_user_id, event_type, ip_address) VALUES (?, 'LOGIN_SUCCESS', ?)`).run(user.id, req.ip);

  res.json({ token, user: { id: user.id, username: user.username } });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: { id: req.user.user_id, username: req.user.username } });
});

router.post('/logout', requireAuth, (req, res) => {
  db.prepare('UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?').run(req.user.id);
  db.prepare(`INSERT INTO audit_log (actor_user_id, event_type) VALUES (?, 'LOGOUT')`).run(req.user.user_id);
  res.json({ success: true });
});

module.exports = router;