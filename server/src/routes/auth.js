const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

  const userResult = await db.execute({
    sql: 'SELECT * FROM users WHERE username = ?',
    args: [username.toLowerCase()]
  });
  const user = userResult.rows[0];
  
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const now = new Date().toISOString();
  if (user.locked_until && user.locked_until > now) {
    return res.status(403).json({ error: 'Account locked due to multiple failed attempts.' });
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    const attempts = user.failed_attempts + 1;
    const lockUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    
    await db.execute({
      sql: 'UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?',
      args: [attempts, lockUntil, user.id]
    });
    
    if (lockUntil) {
      await db.execute({
        sql: `INSERT INTO audit_log (actor_user_id, event_type, event_detail) VALUES (?, 'LOGIN_LOCKOUT', ?)`,
        args: [user.id, JSON.stringify({ attempts })]
      });
      return res.status(403).json({ error: 'Account locked for 15 minutes.' });
    }
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  await db.execute({
    sql: 'UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = CURRENT_TIMESTAMP WHERE id = ?',
    args: [user.id]
  });

  const token = crypto.randomBytes(32).toString('hex');
  await db.execute({
    sql: 'INSERT INTO sessions (id, user_id, ip_address, user_agent) VALUES (?, ?, ?, ?)',
    args: [token, user.id, req.ip, req.headers['user-agent']]
  });
  
  await db.execute({
    sql: `INSERT INTO audit_log (actor_user_id, event_type, ip_address) VALUES (?, 'LOGIN_SUCCESS', ?)`,
    args: [user.id, req.ip]
  });

  // FIX: Convert BigInt to Number
  res.json({ token, user: { id: Number(user.id), username: user.username } });
});

router.get('/me', requireAuth, (req, res) => {
  // FIX: Convert BigInt to Number
  res.json({ user: { id: Number(req.user.user_id), username: req.user.username } });
});

router.post('/logout', requireAuth, async (req, res) => {
  await db.execute({
    sql: 'UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?',
    args: [req.user.id]
  });
  await db.execute({
    sql: `INSERT INTO audit_log (actor_user_id, event_type) VALUES (?, 'LOGOUT')`,
    args: [req.user.user_id]
  });
  res.json({ success: true });
});

module.exports = router;