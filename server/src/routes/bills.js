const express = require('express');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Get all bills
router.get('/', requireAuth, async (req, res) => {
  try {
    const result = await db.execute('SELECT * FROM bills ORDER BY due_date ASC');
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching bills:', err);
    res.status(500).json({ error: 'Failed to fetch bills' });
  }
});

// Create a new bill
router.post('/', requireAuth, async (req, res) => {
  const { title, amount, due_date } = req.body;
  
  if (!title || !amount || !due_date) {
    return res.status(400).json({ error: 'Title, amount, and due date are required.' });
  }

  try {
    const insertResult = await db.execute({
      sql: `INSERT INTO bills (title, amount, due_date) VALUES (?, ?, ?)`,
      args: [title, Number(amount), due_date]
    });

    // Log audit event
    await db.execute({
      sql: `INSERT INTO audit_log (actor_user_id, event_type, event_detail) VALUES (?, 'BILL_CREATED', ?)`,
      args: [req.user.user_id, JSON.stringify({ title, amount, due_date })]
    });

    res.json({ 
      id: Number(insertResult.lastInsertRowid), 
      title, 
      amount, 
      due_date, 
      status: 'PENDING' 
    });
  } catch (err) {
    console.error('Error creating bill:', err);
    res.status(500).json({ error: 'Failed to create bill' });
  }
});

// Toggle bill status
router.patch('/:id', requireAuth, async (req, res) => {
  const { status } = req.body;
  if (!['PENDING', 'PAID'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  try {
    await db.execute({
      sql: 'UPDATE bills SET status = ? WHERE id = ?',
      args: [status, req.params.id]
    });
    
    // Log audit event
    await db.execute({
      sql: `INSERT INTO audit_log (actor_user_id, event_type, event_detail) VALUES (?, 'BILL_STATUS_UPDATED', ?)`,
      args: [req.user.user_id, JSON.stringify({ billId: req.params.id, status })]
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Error updating bill:', err);
    res.status(500).json({ error: 'Failed to update bill' });
  }
});

module.exports = router;