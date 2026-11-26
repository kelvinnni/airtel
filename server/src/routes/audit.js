const express = require('express');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const result = await db.execute(`
    SELECT a.id, a.event_type, a.event_detail, a.ip_address, a.created_at, u.username as actor
    FROM audit_log a
    LEFT JOIN users u ON a.actor_user_id = u.id
    ORDER BY a.created_at DESC
    LIMIT 200
  `);
  
  res.json(result.rows);
});

module.exports = router;