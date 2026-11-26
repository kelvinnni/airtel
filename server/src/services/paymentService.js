const db = require('../db');
const { initiateStkPush, queryStkStatus } = require('./airtelMoney');
const { initiatePaystackCharge } = require('./paystack');
const { checkDuplicate } = require('./duplicateGuard');
const crypto = require('crypto'); // For generating unique references

async function initiatePayment({ provider, phoneNumber, amount, accountReference, email, userId, ipAddress }) {
  // 1. Check for cross-admin duplicates
  const duplicate = checkDuplicate(phoneNumber, accountReference);
  if (duplicate) {
    throw new Error(`A prompt for this number and reference was already sent ${new Date(duplicate.created_at).toLocaleTimeString()} by ${duplicate.username}.`);
  }

  // 2. Generate a unique reference for this transaction
  const internalRef = crypto.randomBytes(8).toString('hex'); // e.g., 'a1b2c3d4e5f6g7h8'

  // 3. Insert INITIATED row
  const insert = db.prepare(`
    INSERT INTO transactions (provider, phone_number, amount, account_reference, status, initiated_by_user_id, provider_txn_id)
    VALUES (?, ?, ?, ?, 'INITIATED', ?, ?)
  `);
  const result = insert.run(provider, phoneNumber, amount, accountReference, userId, internalRef);
  const transactionId = result.lastInsertRowid;

  // 4. Log audit event
  db.prepare(`
    INSERT INTO audit_log (actor_user_id, event_type, event_detail, ip_address)
    VALUES (?, 'STK_PUSH_INITIATED', ?, ?)
  `).run(userId, JSON.stringify({ provider, phoneNumber, amount, accountReference, internalRef }), ipAddress);

  try {
    let providerTxnId;

    if (provider === 'daraja') {
      const darajaRes = await initiateStkPush({ phoneNumber, amount, accountReference });
      providerTxnId = darajaRes.checkoutRequestId;

      db.prepare(`
        UPDATE transactions 
        SET provider_txn_id = ?, merchant_request_id = ?, status = 'PENDING'
        WHERE id = ?
      `).run(providerTxnId, darajaRes.merchantRequestId, transactionId);

    } else if (provider === 'paystack') {
      if (!email) throw new Error('Email is required for Paystack payments.');
      
      const paystackRes = await initiatePaystackCharge({
        email,
        amount,
        phoneNumber,
        reference: internalRef, // Use the same internalRef so we can match the webhook
      });

      providerTxnId = paystackRes.reference; // Paystack returns the reference we sent

      db.prepare(`
        UPDATE transactions 
        SET status = 'PENDING'
        WHERE id = ?
      `).run(transactionId);

    } else {
      throw new Error('Invalid payment provider selected.');
    }

    return { transactionId, providerTxnId };

  } catch (err) {
    // If the API call fails, mark the DB row as FAILED so it doesn't block future attempts
    db.prepare(`
      UPDATE transactions 
      SET status = 'FAILED', result_desc = ? 
      WHERE id = ?
    `).run(err.message, transactionId);
    
    throw err;
  }
}

// ------------------------------------------------------------------
// Daraja Callback Handler (Existing)
// ------------------------------------------------------------------
function handleCallback(callbackData) {
  const { CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = callbackData.Body.stkCallback;

  const txn = db.prepare('SELECT id, status FROM transactions WHERE provider_txn_id = ? AND provider = ?').get(CheckoutRequestID, 'daraja');
  
  if (!txn) {
    console.warn(`[callback] Unknown Daraja CheckoutRequestID: ${CheckoutRequestID}`);
    return { acknowledged: false, reason: 'Transaction not found' };
  }

  if (txn.status === 'SUCCESS') {
    console.log(`[callback] Ignoring duplicate Daraja callback for ${CheckoutRequestID}`);
    return { acknowledged: true };
  }

  let receipt = null;
  if (ResultCode === 0 && CallbackMetadata && CallbackMetadata.Item) {
    const receiptItem = CallbackMetadata.Item.find(i => i.Name === 'MpesaReceiptNumber');
    if (receiptItem) receipt = receiptItem.Value;
  }

  const newStatus = ResultCode === 0 ? 'SUCCESS' : (ResultCode === 1032 ? 'CANCELLED' : 'FAILED');

  db.prepare(`
    UPDATE transactions 
    SET status = ?, provider_receipt = ?, result_desc = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(newStatus, receipt, ResultDesc, txn.id);

  db.prepare(`
    INSERT INTO audit_log (event_type, event_detail)
    VALUES ('CALLBACK_RECEIVED', ?)
  `).run(JSON.stringify({ provider: 'daraja', checkoutRequestId: CheckoutRequestID, status: newStatus, receipt }));

  return { acknowledged: true };
}

// ------------------------------------------------------------------
// Paystack Webhook Handler (New)
// ------------------------------------------------------------------
function handlePaystackWebhook(payload) {
  // Paystack sends events like 'charge.success' or 'charge.failed'
  const { event, data } = payload;
  const reference = data.reference; // This is our internalRef

  const txn = db.prepare('SELECT id, status FROM transactions WHERE provider_txn_id = ? AND provider = ?').get(reference, 'paystack');
  
  if (!txn) {
    console.warn(`[webhook] Unknown Paystack reference: ${reference}`);
    return { acknowledged: false, reason: 'Transaction not found' };
  }

  if (txn.status === 'SUCCESS') {
    console.log(`[webhook] Ignoring duplicate Paystack webhook for ${reference}`);
    return { acknowledged: true };
  }

  let newStatus = 'FAILED';
  let receipt = null;
  let resultDesc = data.gateway_response || 'Payment failed';

  if (event === 'charge.success') {
    newStatus = 'SUCCESS';
    // For M-Pesa via Paystack, the gateway_response or authorization might contain the receipt.
    // We store the Paystack reference as a fallback receipt.
    receipt = data.reference; 
  } else if (event === 'charge.failed') {
    newStatus = 'FAILED';
  }

  db.prepare(`
    UPDATE transactions 
    SET status = ?, provider_receipt = ?, result_desc = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(newStatus, receipt, resultDesc, txn.id);

  db.prepare(`
    INSERT INTO audit_log (event_type, event_detail)
    VALUES ('CALLBACK_RECEIVED', ?)
  `).run(JSON.stringify({ provider: 'paystack', reference, status: newStatus, event }));

  return { acknowledged: true };
}

// ------------------------------------------------------------------
// Status Sync (Existing, works for both)
// ------------------------------------------------------------------
async function syncTransactionStatus(transactionId) {
  const txn = db.prepare('SELECT * FROM transactions WHERE id = ?').get(transactionId);
  if (!txn || (txn.status !== 'PENDING' && txn.status !== 'INITIATED')) {
    return txn;
  }

  // Note: Paystack does not have a direct equivalent to STK Query that we should call every 3 seconds.
  // Instead, we rely on the webhook to update the status. 
  // This function is primarily for Daraja's STK Query.
  if (txn.provider === 'daraja') {
    try {
      const queryRes = await queryStkStatus(txn.provider_txn_id);
      
      if (queryRes.resultCode !== null) {
        const newStatus = queryRes.resultCode === '0' ? 'SUCCESS' : (queryRes.resultCode === '1032' ? 'CANCELLED' : 'FAILED');
        
        db.prepare(`
          UPDATE transactions 
          SET status = ?, provider_receipt = ?, result_desc = ?, updated_at = CURRENT_TIMESTAMP 
          WHERE id = ?
        `).run(newStatus, queryRes.mpesaReceipt, queryRes.resultDesc, txn.id);
        
        db.prepare(`
          INSERT INTO audit_log (event_type, event_detail) 
          VALUES ('STATUS_POLL_UPDATED', ?)
        `).run(JSON.stringify({ transactionId, newStatus, resultCode: queryRes.resultCode }));
        
        return { ...txn, status: newStatus, provider_receipt: queryRes.mpesaReceipt, result_desc: queryRes.resultDesc };
      }
    } catch (err) {
      console.error(`[poll] Error syncing transaction ${transactionId}:`, err.message);
    }
  }

  return txn;
}

module.exports = { initiatePayment, handleCallback, handlePaystackWebhook, syncTransactionStatus };