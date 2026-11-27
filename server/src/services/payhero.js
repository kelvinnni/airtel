require('dotenv').config();

const PAYHERO_AUTH_TOKEN = process.env.PAYHERO_AUTH_TOKEN;
const PAYHERO_BASE_URL = 'https://backend.payhero.co.ke';

async function initiatePayheroCharge({ amount, phoneNumber, channelId, externalReference, callbackUrl }) {
  if (!PAYHERO_AUTH_TOKEN) throw new Error('PAYHERO_AUTH_TOKEN is not set in .env');

  const payload = {
    amount: Number(amount),
    phone_number: phoneNumber, 
    channel_id: Number(channelId),
    provider: 'm-pesa',
    external_reference: externalReference,
    callback_url: callbackUrl
  };

  const res = await fetch(`${PAYHERO_BASE_URL}/api/v2/payments`, {
    method: 'POST',
    headers: {
      'Authorization': PAYHERO_AUTH_TOKEN, 
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const body = await res.json();
  if (!res.ok || !body.success) {
    throw new Error(body.message || 'PayHero charge initiation failed');
  }
  return body;
}

module.exports = { initiatePayheroCharge };