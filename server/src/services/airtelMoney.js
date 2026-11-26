require('dotenv').config();
const { KENYAN_MSISDN_REGEX } = require('./phone');

const BASE_URL =
  process.env.DARAJA_ENV === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';

const {
  DARAJA_CONSUMER_KEY,
  DARAJA_CONSUMER_SECRET,
  DARAJA_SHORTCODE,
  DARAJA_PASSKEY,
  DARAJA_CALLBACK_URL,
  DARAJA_TRANSACTION_TYPE = 'CustomerPayBillOnline', // or CustomerBuyGoodsOnline
} = process.env;

// ---------- OAuth token cache ----------
let cachedToken = null;   // { value, expiresAt }

async function getAccessToken() {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.value;
  }

  const auth = Buffer.from(`${DARAJA_CONSUMER_KEY}:${DARAJA_CONSUMER_SECRET}`).toString('base64');
  const res = await fetch(`${BASE_URL}/oauth/v1/generate?grant_type=client_credentials`, {
    method: 'GET',
    headers: { Authorization: `Basic ${auth}` },
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new DarajaError('AUTH_FAILED', body.errorMessage || 'Failed to obtain Daraja access token.', body);
  }

  cachedToken = {
    value: body.access_token,
    expiresAt: Date.now() + (Number(body.expires_in) || 3599) * 1000,
  };
  return cachedToken.value;
}

// ---------- Helpers ----------
function darajaTimestamp(d = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return (
    d.getFullYear().toString() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
}

function stkPassword(shortcode, passkey, timestamp) {
  return Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
}

class DarajaError extends Error {
  constructor(code, message, raw) {
    super(message);
    this.name = 'DarajaError';
    this.code = code;
    this.raw = raw;
  }
}

// ---------- STK Push ----------
/**
 * Initiate an STK Push (Lipa na M-Pesa Online).
 * Returns { checkoutRequestId, merchantRequestId, customerMessage, raw }.
 * Throws DarajaError on any failure.
 */
async function initiateStkPush({ phoneNumber, amount, accountReference, description }) {
  if (!KENYAN_MSISDN_REGEX.test(phoneNumber)) {
    throw new DarajaError('INVALID_PHONE', `Phone number must be 254XXXXXXXXX, got ${phoneNumber}.`);
  }
  const amt = Number(amount);
  if (!Number.isInteger(amt) || amt < 1 || amt > 250_000) {
    throw new DarajaError('INVALID_AMOUNT', 'Amount must be an integer between KES 1 and 250,000.');
  }
  if (!DARAJA_CALLBACK_URL || !/^https:\/\//.test(DARAJA_CALLBACK_URL)) {
    throw new DarajaError(
      'INVALID_CALLBACK',
      'DARAJA_CALLBACK_URL must be a public HTTPS URL. Set it in .env.'
    );
  }

  const token = await getAccessToken();
  const timestamp = darajaTimestamp();
  const password = stkPassword(DARAJA_SHORTCODE, DARAJA_PASSKEY, timestamp);

  const payload = {
    BusinessShortCode: DARAJA_SHORTCODE,
    Password: password,
    Timestamp: timestamp,
    TransactionType: DARAJA_TRANSACTION_TYPE,
    Amount: amt,
    PartyA: phoneNumber,
    PartyB: DARAJA_SHORTCODE,
    PhoneNumber: phoneNumber,
    CallBackURL: DARAJA_CALLBACK_URL,
    AccountReference: (accountReference || 'Payment').toString().slice(0, 12),
    TransactionDesc: (description || 'Payment').toString().slice(0, 13),
  };

  const res = await fetch(`${BASE_URL}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const body = await res.json().catch(() => ({}));
  if (body.ResponseCode !== '0') {
    throw new DarajaError(
      body.errorCode || 'STK_PUSH_FAILED',
      body.errorMessage || body.ResponseDescription || 'STK Push was rejected by Daraja.',
      body
    );
  }

  return {
    checkoutRequestId: body.CheckoutRequestID,
    merchantRequestId: body.MerchantRequestID,
    customerMessage: body.CustomerMessage,
    raw: body,
  };
}

// ---------- STK Query ----------
/**
 * Query the status of a pending STK request.
 * Returns { resultCode, resultDesc, mpesaReceipt, raw }.
 * resultCode === 0 means SUCCESS; anything else means not yet / failed / cancelled.
 */
async function queryStkStatus(checkoutRequestId) {
  const token = await getAccessToken();
  const timestamp = darajaTimestamp();
  const password = stkPassword(DARAJA_SHORTCODE, DARAJA_PASSKEY, timestamp);

  const res = await fetch(`${BASE_URL}/mpesa/stkpushquery/v1/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      BusinessShortCode: DARAJA_SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
  });

  const body = await res.json().catch(() => ({}));
  if (body.errorCode === '500.001.1001') {
    // "The transaction is being processed" — not an error, just not done yet.
    return { resultCode: null, resultDesc: 'PENDING', mpesaReceipt: null, raw: body };
  }
  if (body.ResponseCode !== '0' && body.errorCode) {
    throw new DarajaError(body.errorCode, body.errorMessage || 'STK Query failed.', body);
  }

  return {
    resultCode: body.ResultCode,
    resultDesc: body.ResultDesc,
    mpesaReceipt: body.ResultCode === '0' ? (body.CallbackMetadata?.Item?.find?.(i => i.Name === 'MpesaReceiptNumber')?.Value ?? null) : null,
    raw: body,
  };
}

module.exports = { initiateStkPush, queryStkStatus, DarajaError, getAccessToken };