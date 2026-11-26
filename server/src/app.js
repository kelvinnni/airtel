require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { initDb } = require('./db');
const callbackRoutes = require('./routes/callbacks');
const authRoutes = require('./routes/auth');
const paymentRoutes = require('./routes/payments');
const transactionRoutes = require('./routes/transactions');
const auditRoutes = require('./routes/audit');
const billRoutes = require('./routes/bills');

const app = express();

const allowedOrigin = process.env.FRONTEND_URL || 'http://localhost:5173';
app.use(cors({ origin: allowedOrigin }));

app.use('/callbacks/paystack', express.raw({ type: 'application/json' }), (req, res, next) => {
    req.rawBody = req.body;
    next();
});

app.use(express.json());

app.use('/callbacks', callbackRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/bills', billRoutes);

app.get('/health', (req, res) => res.send('OK'));

const PORT = process.env.PORT || 3000;

// Initialize DB before starting server
initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});