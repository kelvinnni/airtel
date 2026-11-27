require('dotenv').config();

const PAYHERO_AUTH_TOKEN = process.env.PAYHERO_AUTH_TOKEN;
const PAYHERO_BASE_URL = 'https://backend.payhero.co.ke';

async function initiatePayheroCharge({ amount, phoneNumber, channelId, externalReference, callbackUrl }) {
  if (!PAYHERO_AUTH_TOKEN) throw new Error('PAYHERO_AUTH_TOKEN is not set in .env');

  // Ensure phone is in the format PayHero expects (2547XXXXXXXX)
  let formattedPhone = phoneNumber;
  if (formattedPhone.startsWith('+')) formattedPhone = formattedPhone.slice(1);
  if (formattedPhone.startsWith('0')) formattedPhone = '254' + formattedPhone.slice(1);

  const payload = {
    amount: Number(amount),
    phone_number: formattedPhone,
    channel_id: Number(channelId),
    provider: 'm-pesa',
    external_reference: externalReference,
    callback_url: callbackUrl
  };

  console.log('[payhero] Sending payload:', JSON.stringify(payload, null, 2));

  const res = await fetch(`${PAYHERO_BASE_URL}/api/v2/payments`, {
    method: 'POST',
    headers: {
      'Authorization': PAYHERO_AUTH_TOKEN, 
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const body = await res.json().catch(() => ({}));

  // Print the exact error from PayHero to the terminal
  if (!res.ok || !body.success) {
    console.error('[payhero] API Error Response:', JSON.stringify(body, null, 2));
    throw new Error(body.message || 'PayHero charge initiation failed');
  }
  
  return body;
}

// Make sure you have this line at the bottom!
module.exports = { initiatePayheroCharge };