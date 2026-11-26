const express = require('express');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const { status } = req.query;
  let query = `
    SELECT t.id, t.phone_number, t.amount, t.account_reference, t.status, 
           t.provider_receipt, t.result_desc, t.created_at, u.username as initiated_by 
    FROM transactions t
    JOIN users u ON t.initiated_by_user_id = u.id
  `;
  const args = [];
  
  if (status === 'success') {
    query += ` WHERE t.status = 'SUCCESS'`;
  } else if (status === 'failed') {
    query += ` WHERE t.status IN ('FAILED', 'CANCELLED')`;
  }
  
  query += ` ORDER BY t.created_at DESC LIMIT 100`;
  
  const result = await db.execute({ sql: query, args });
  res.json(result.rows);
});

router.get('/export', requireAuth, async (req, res) => {
  const { status } = req.query;
  let query = `SELECT created_at, phone_number, amount, account_reference, status, provider_receipt, result_desc FROM transactions`;
  if (status === 'success') query += ` WHERE status = 'SUCCESS'`;
  if (status === 'failed') query += ` WHERE status IN ('FAILED', 'CANCELLED')`;
  query += ` ORDER BY created_at DESC`;
  
  const result = await db.execute(query);
  const rows = result.rows;
  
  const headers = ['Date', 'Phone', 'Amount', 'Reference', 'Status', 'Receipt', 'Description'];
  const csv = [headers.join(',')].concat(
    rows.map(r => [
      `"${r.created_at}"`, `"${r.phone_number}"`, r.amount, `"${r.account_reference || ''}"`, 
      `"${r.status}"`, `"${r.provider_receipt || ''}"`, `"${(r.result_desc || '').replace(/"/g, '""')}"`
    ].join(','))
  ).join('\n');
  
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename=transactions_${status || 'all'}.csv`);
  res.send(csv);
});

module.exports = router;