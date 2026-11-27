const express = require('express');
const router = express.Router();
const { handleCallback, handlePaystackWebhook, handlePayheroCallback } = require('../services/paymentService');
const { verifyPaystackWebhook } = require('../services/paystack');

// Existing Daraja Callback
router.post('/mpesa', (req, res) => {
  try {
    handleCallback(req.body);
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (err) {
    console.error('[callback] Error processing callback:', err);
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' }); 
  }
});

// Paystack Webhook (Needs Raw Body)
router.post('/paystack', (req, res) => {
  const signature = req.headers['x-paystack-signature'];
  const rawBody = req.rawBody;

  if (!rawBody) {
    console.error('[webhook] Missing raw body');
    return res.status(400).send('Missing body');
  }

  if (!verifyPaystackWebhook(rawBody, signature)) {
    console.error('[webhook] Invalid Paystack signature');
    return res.status(401).send('Invalid signature');
  }

  try {
    const payload = JSON.parse(rawBody.toString());
    handlePaystackWebhook(payload);
    res.sendStatus(200);
  } catch (err) {
    console.error('[webhook] Error processing Paystack webhook:', err);
    res.sendStatus(200);
  }
});

// NEW: PayHero Callback
router.post('/payhero', async (req, res) => {
  try {
    await handlePayheroCallback(req.body);
    res.status(200).send('OK');
  } catch (err) {
    console.error('[payhero callback] Error:', err);
    res.status(200).send('OK'); // Acknowledge even on error to prevent retries
  }
});

module.exports = router;