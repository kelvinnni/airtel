const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Get all bills
router.get('/', requireAuth, (req, res) => {
  const bills = db.prepare('SELECT * FROM bills ORDER BY due_date ASC').all();
  res.json(bills);
});

// Create a new bill
router.post('/', requireAuth, (req, res) => {
  const { title, amount, due_date } = req.body;
  
  if (!title || !amount || !due_date) {
    return res.status(400).json({ error: 'Title, amount, and due date are required.' });
  }

  const result = db.prepare(`
    INSERT INTO bills (title, amount, due_date) 
    VALUES (?, ?, ?)
  `).run(title, Number(amount), due_date);

  // Log audit event
  db.prepare(`
    INSERT INTO audit_log (actor_user_id, event_type, event_detail)
    VALUES (?, 'BILL_CREATED', ?)
  `).run(req.user.user_id, JSON.stringify({ title, amount, due_date }));

  res.json({ id: result.lastInsertRowid, title, amount, due_date, status: 'PENDING' });
});

// Toggle bill status
router.patch('/:id', requireAuth, (req, res) => {
  const { status } = req.body;
  if (!['PENDING', 'PAID'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  db.prepare('UPDATE bills SET status = ? WHERE id = ?').run(status, req.params.id);
  
  // Log audit event
  db.prepare(`
    INSERT INTO audit_log (actor_user_id, event_type, event_detail)
    VALUES (?, 'BILL_STATUS_UPDATED', ?)
  `).run(req.user.user_id, JSON.stringify({ billId: req.params.id, status }));

  res.json({ success: true });
});

module.exports = router;