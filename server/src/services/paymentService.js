const { db } = require('../db');
const { initiateStkPush, queryStkStatus } = require('./airtelMoney');
const { initiatePaystackCharge } = require('./paystack');
const { initiatePayheroCharge } = require('./payhero'); // <-- NEW IMPORT
const { checkDuplicate } = require('./duplicateGuard');
const crypto = require('crypto');

async function initiatePayment({ provider, phoneNumber, amount, accountReference, email, userId, ipAddress }) {
  const duplicate = await checkDuplicate(phoneNumber, accountReference);
  if (duplicate) {
    throw new Error(`A prompt for this number and reference was already sent ${new Date(duplicate.created_at).toLocaleTimeString()} by ${duplicate.username}.`);
  }

  const internalRef = crypto.randomBytes(8).toString('hex');

  const insertResult = await db.execute({
    sql: `INSERT INTO transactions (provider, phone_number, amount, account_reference, status, initiated_by_user_id, provider_txn_id)
          VALUES (?, ?, ?, ?, 'INITIATED', ?, ?)`,
    args: [provider, phoneNumber, amount, accountReference, userId, internalRef]
  });
  
  // FIX: Convert BigInt to Number
  const transactionId = Number(insertResult.lastInsertRowid);

  await db.execute({
    sql: `INSERT INTO audit_log (actor_user_id, event_type, event_detail, ip_address)
          VALUES (?, 'STK_PUSH_INITIATED', ?, ?)`,
    args: [userId, JSON.stringify({ provider, phoneNumber, amount, accountReference, internalRef }), ipAddress]
  });

  try {
    let providerTxnId;

    if (provider === 'daraja') {
      const darajaRes = await initiateStkPush({ phoneNumber, amount, accountReference });
      providerTxnId = darajaRes.checkoutRequestId;

      await db.execute({
        sql: `UPDATE transactions SET provider_txn_id = ?, merchant_request_id = ?, status = 'PENDING' WHERE id = ?`,
        args: [providerTxnId, darajaRes.merchantRequestId, transactionId]
      });

    } else if (provider === 'paystack') {
      if (!email) throw new Error('Email is required for Paystack payments.');
      
      const paystackRes = await initiatePaystackCharge({
        email, amount, phoneNumber, reference: internalRef
      });

      providerTxnId = paystackRes.reference;

      await db.execute({
        sql: `UPDATE transactions SET status = 'PENDING' WHERE id = ?`,
        args: [transactionId]
      });
    } else if (provider === 'payhero') {
      if (!process.env.PAYHERO_CHANNEL_ID) throw new Error('PayHero Channel ID not configured.');
      
      const payheroRes = await initiatePayheroCharge({
        amount,
        phoneNumber,
        channelId: process.env.PAYHERO_CHANNEL_ID,
        externalReference: internalRef,
        callbackUrl: process.env.PAYHERO_CALLBACK_URL
      });
      
      // PayHero uses the external reference we provided to match the callback
      providerTxnId = internalRef; 
      
      await db.execute({
        sql: `UPDATE transactions SET status = 'PENDING' WHERE id = ?`,
        args: [transactionId]
      });
    } else {
      throw new Error('Invalid payment provider selected.');
    }

    return { transactionId, providerTxnId };
  } catch (err) {
    await db.execute({
      sql: `UPDATE transactions SET status = 'FAILED', result_desc = ? WHERE id = ?`,
      args: [err.message, transactionId]
    });
    throw err;
  }
}

async function handleCallback(callbackData) {
  const { CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = callbackData.Body.stkCallback;

  const txnResult = await db.execute({
    sql: 'SELECT id, status FROM transactions WHERE provider_txn_id = ? AND provider = ?',
    args: [CheckoutRequestID, 'daraja']
  });
  const txn = txnResult.rows[0];
  
  if (!txn) return { acknowledged: false, reason: 'Transaction not found' };
  if (txn.status === 'SUCCESS') return { acknowledged: true };

  let receipt = null;
  if (ResultCode === 0 && CallbackMetadata && CallbackMetadata.Item) {
    const receiptItem = CallbackMetadata.Item.find(i => i.Name === 'MpesaReceiptNumber');
    if (receiptItem) receipt = receiptItem.Value;
  }

  const newStatus = ResultCode === 0 ? 'SUCCESS' : (ResultCode === 1032 ? 'CANCELLED' : 'FAILED');

  await db.execute({
    sql: `UPDATE transactions SET status = ?, provider_receipt = ?, result_desc = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    args: [newStatus, receipt, ResultDesc, txn.id]
  });

  await db.execute({
    sql: `INSERT INTO audit_log (event_type, event_detail) VALUES ('CALLBACK_RECEIVED', ?)`,
    args: [JSON.stringify({ provider: 'daraja', checkoutRequestId: CheckoutRequestID, status: newStatus, receipt })]
  });

  return { acknowledged: true };
}

async function handlePaystackWebhook(payload) {
  const { event, data } = payload;
  const reference = data.reference;

  const txnResult = await db.execute({
    sql: 'SELECT id, status FROM transactions WHERE provider_txn_id = ? AND provider = ?',
    args: [reference, 'paystack']
  });
  const txn = txnResult.rows[0];
  
  if (!txn) return { acknowledged: false, reason: 'Transaction not found' };
  if (txn.status === 'SUCCESS') return { acknowledged: true };

  let newStatus = 'FAILED';
  let receipt = null;
  let resultDesc = data.gateway_response || 'Payment failed';

  if (event === 'charge.success') {
    newStatus = 'SUCCESS';
    receipt = data.reference; 
  }

  await db.execute({
    sql: `UPDATE transactions SET status = ?, provider_receipt = ?, result_desc = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    args: [newStatus, receipt, resultDesc, txn.id]
  });

  await db.execute({
    sql: `INSERT INTO audit_log (event_type, event_detail) VALUES ('CALLBACK_RECEIVED', ?)`,
    args: [JSON.stringify({ provider: 'paystack', reference, status: newStatus, event })]
  });

  return { acknowledged: true };
}

// NEW: PayHero Callback Handler
async function handlePayheroCallback(payload) {
  const { response } = payload;
  if (!response) return { acknowledged: false, reason: 'Invalid payload' };

  const reference = response.ExternalReference;
  
  const txnResult = await db.execute({
    sql: 'SELECT id, status FROM transactions WHERE provider_txn_id = ? AND provider = ?',
    args: [reference, 'payhero']
  });
  const txn = txnResult.rows[0];
  
  if (!txn) return { acknowledged: false, reason: 'Transaction not found' };
  if (txn.status === 'SUCCESS') return { acknowledged: true }; // Idempotency

  const isSuccess = response.ResultCode === 0 || response.ResultCode === "0";
  const newStatus = isSuccess ? 'SUCCESS' : 'FAILED';
  const receipt = response.MpesaReceiptNumber || null;
  const resultDesc = response.ResultDesc || (isSuccess ? 'Success' : 'Failed');

  await db.execute({
    sql: `UPDATE transactions SET status = ?, provider_receipt = ?, result_desc = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    args: [newStatus, receipt, resultDesc, txn.id]
  });
  
  await db.execute({
    sql: `INSERT INTO audit_log (event_type, event_detail) VALUES ('CALLBACK_RECEIVED', ?)`,
    args: [JSON.stringify({ provider: 'payhero', reference, status: newStatus, receipt })]
  });

  return { acknowledged: true };
}

async function syncTransactionStatus(transactionId) {
  const txnResult = await db.execute({
    sql: 'SELECT * FROM transactions WHERE id = ?',
    args: [transactionId]
  });
  const txn = txnResult.rows[0];
  
  if (!txn || (txn.status !== 'PENDING' && txn.status !== 'INITIATED')) {
    return txn;
  }

  if (txn.provider === 'daraja') {
    try {
      const queryRes = await queryStkStatus(txn.provider_txn_id);
      
      if (queryRes.resultCode !== null) {
        const newStatus = queryRes.resultCode === '0' ? 'SUCCESS' : (queryRes.resultCode === '1032' ? 'CANCELLED' : 'FAILED');
        
        await db.execute({
          sql: `UPDATE transactions SET status = ?, provider_receipt = ?, result_desc = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          args: [newStatus, queryRes.mpesaReceipt, queryRes.resultDesc, txn.id]
        });
        
        await db.execute({
          sql: `INSERT INTO audit_log (event_type, event_detail) VALUES ('STATUS_POLL_UPDATED', ?)`,
          args: [JSON.stringify({ transactionId, newStatus, resultCode: queryRes.resultCode })]
        });
        
        return { ...txn, id: Number(txn.id), status: newStatus, provider_receipt: queryRes.mpesaReceipt, result_desc: queryRes.resultDesc };
      }
    } catch (err) {
      console.error(`[poll] Error syncing transaction ${transactionId}:`, err.message);
    }
  }

  return { ...txn, id: Number(txn.id) };
}

module.exports = { initiatePayment, handleCallback, handlePaystackWebhook, handlePayheroCallback, syncTransactionStatus };