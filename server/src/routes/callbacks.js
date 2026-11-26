const express = require('express');
const router = express.Router();
const { handleCallback, handlePaystackWebhook } = require('../services/paymentService');
const { verifyPaystackWebhook } = require('../services/paystack');

// Existing Daraja Callback
router.post('/mpesa', (req, res) => {
  try {
    handleCallback(req.body);
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (err) {
    console.error('[callback] Error processing callback:', err);
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' }); // Always 200 to stop retries
  }
});

// New Paystack Webhook
// Important: This route requires the RAW body to verify the signature.
// We will configure the raw body parsing in app.js for this specific route.
router.post('/paystack', (req, res) => {
  const signature = req.headers['x-paystack-signature'];
  const rawBody = req.rawBody; // Provided by express.raw() or a custom middleware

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
    res.sendStatus(200); // Acknowledge receipt
  } catch (err) {
    console.error('[webhook] Error processing Paystack webhook:', err);
    res.sendStatus(200); // Still return 200 to prevent Paystack retries
  }
});

module.exports = router;