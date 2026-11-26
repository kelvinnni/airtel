require('dotenv').config();
const express = require('express');
const cors = require('cors');
const callbackRoutes = require('./routes/callbacks');
const authRoutes = require('./routes/auth');
const paymentRoutes = require('./routes/payments');
const transactionRoutes = require('./routes/transactions');
const auditRoutes = require('./routes/audit');
const billRoutes = require('./routes/bills');

const app = express();
app.use(cors());

// IMPORTANT: Raw body parsing for Paystack webhook must come BEFORE express.json()
app.use('/callbacks/paystack', express.raw({ type: 'application/json' }), (req, res, next) => {
    // Store the raw body on the request for the webhook handler
    req.rawBody = req.body;
    next();
});

// JSON parsing for all other routes
app.use(express.json());

// Routes
app.use('/callbacks', callbackRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/bills', billRoutes);

app.get('/health', (req, res) => res.send('OK'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});