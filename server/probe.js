const express = require('express');
const app = express();
app.use(express.json());

app.post('/callbacks/mpesa', (req, res) => {
  console.log('[callback] received:', JSON.stringify(req.body, null, 2));
  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});

app.get('/health', (_req, res) => res.send('ok'));

app.listen(3000, () => console.log('probe listening on http://localhost:3000'));