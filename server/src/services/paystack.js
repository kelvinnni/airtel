require('dotenv').config();
const crypto = require('crypto');

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;
const PAYSTACK_BASE_URL = 'https://api.paystack.co';

// Official test number from Paystack docs (M-Pesa, Kenya)
const PAYSTACK_TEST_M_PESA_PHONE = '+254710000000';

async function initiatePaystackCharge({ email, amount, phoneNumber, reference }) {
  if (!PAYSTACK_SECRET_KEY) {
    throw new Error('PAYSTACK_SECRET_KEY is not set in .env');
  }

  const isTestKey = PAYSTACK_SECRET_KEY.startsWith('sk_test_');
  let formattedPhone;

  if (isTestKey) {
    // In test mode, Paystack requires the official test number.
    // If the user enters a real number, we override it with the test number
    // so the simulation works without errors.
    console.log('[paystack] Test mode detected. Using official test number:', PAYSTACK_TEST_M_PESA_PHONE);
    formattedPhone = PAYSTACK_TEST_M_PESA_PHONE;
  } else {
    // Live mode: strictly enforce E.164 format (+254...)
    let clean = phoneNumber.replace(/\D/g, '');
    if (clean.startsWith('254')) clean = clean.slice(3);
    if (clean.startsWith('0')) clean = clean.slice(1);
    formattedPhone = '+254' + clean;
  }

  const payload = {
    email: email,
    amount: Math.round(amount * 100), // Paystack requires amount in cents (kobo)
    currency: 'KES',
    reference: reference,
    mobile_money: {
      phone: formattedPhone,
      provider: 'mpesa', 
    },
  };

  console.log('[paystack] Sending payload:', JSON.stringify(payload, null, 2));

  const res = await fetch(`${PAYSTACK_BASE_URL}/charge`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const body = await res.json();

  if (!res.ok || !body.status) {
    console.error('[paystack] API Error:', JSON.stringify(body, null, 2));
    throw new Error(body.message || 'Paystack charge initiation failed');
  }

  // A status of 'pay_offline' means the STK push was sent (or simulated in test mode).
  if (body.data.status !== 'pay_offline') {
    console.warn(`[paystack] Unexpected charge status: ${body.data.status}`, body.data);
  }

  return body.data;
}

function verifyPaystackWebhook(rawBody, signature) {
  if (!signature) return false;
  const hash = crypto
    .createHmac('sha512', PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest('hex');

  try {
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(hash)
    );
  } catch {
    return false;
  }
}

module.exports = { initiatePaystackCharge, verifyPaystackWebhook };