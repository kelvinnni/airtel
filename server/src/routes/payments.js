const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { initiatePayment, syncTransactionStatus } = require('../services/paymentService');
const { normalizeKenyanPhoneNumber } = require('../services/phone');

const router = express.Router();

router.post('/push', requireAuth, async (req, res) => {
  let { provider, phoneNumber, amount, accountReference, email } = req.body;

  // Validate provider
  if (!['daraja', 'paystack'].includes(provider)) {
    return res.status(400).json({ error: 'Invalid provider. Must be "daraja" or "paystack".' });
  }

  // 1. Validate phone number
  const phoneCheck = normalizeKenyanPhoneNumber(phoneNumber);
  if (!phoneCheck.isValid) {
    return res.status(400).json({ error: phoneCheck.error });
  }

  // 2. Validate amount
  const amt = Number(amount);
  if (isNaN(amt) || amt < 1 || amt > 250000) {
    return res.status(400).json({ error: 'Amount must be between 1 and 250,000' });
  }

  // 3. Validate email for Paystack
  if (provider === 'paystack' && (!email || !email.includes('@'))) {
    return res.status(400).json({ error: 'A valid email address is required for Paystack payments.' });
  }

  try {
    const result = await initiatePayment({
      provider,
      phoneNumber: phoneCheck.normalized,
      amount: amt,
      accountReference: accountReference || 'Payment',
      email,
      userId: req.user.user_id,
      ipAddress: req.ip
    });

    res.json({ 
      success: true, 
      transactionId: result.transactionId,
      providerTxnId: result.providerTxnId,
      message: provider === 'daraja' ? 'STK push sent to customer' : 'Paystack charge initiated. Awaiting customer.'
    });

  } catch (err) {
    if (err.message.includes('already sent')) {
      return res.status(409).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
});

router.get('/status/:id', requireAuth, async (req, res) => {
  try {
    const txn = await syncTransactionStatus(req.params.id);
    if (!txn) return res.status(404).json({ error: 'Transaction not found' });
    
    res.json({
      id: txn.id,
      status: txn.status,
      receipt: txn.provider_receipt,
      message: txn.result_desc
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;