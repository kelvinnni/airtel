import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { Send, CheckCircle, XCircle, Clock } from 'lucide-react';

export default function Prompt() {
  const [provider, setProvider] = useState('daraja'); // 'daraja', 'paystack', or 'payhero'
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [email, setEmail] = useState(''); // Required for Paystack
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTxn, setActiveTxn] = useState(null);

  // Check for pre-filled data from the Bills page
  useEffect(() => {
    const prefill = localStorage.getItem('prefill_prompt');
    if (prefill) {
      try {
        const data = JSON.parse(prefill);
        if (data.amount) setAmount(data.amount);
        if (data.reference) setReference(data.reference);
      } catch (e) {
        console.error("Failed to parse prefill data", e);
      }
      localStorage.removeItem('prefill_prompt');
    }
  }, []);

  // Polling logic
  useEffect(() => {
    let intervalId;
    if (activeTxn && (activeTxn.status === 'PENDING' || activeTxn.status === 'INITIATED')) {
      intervalId = setInterval(async () => {
        try {
          const res = await api.get(`/payments/status/${activeTxn.id}`);
          setActiveTxn(res);
        } catch (err) {
          console.error('Polling error', err);
        }
      }, 3000);
    }
    return () => clearInterval(intervalId);
  }, [activeTxn]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    setActiveTxn(null);

    try {
      const res = await api.post('/payments/push', { 
        provider,
        phoneNumber: phone, 
        amount: Number(amount), 
        accountReference: reference,
        email: provider === 'paystack' ? email : undefined
      });
      setActiveTxn({ id: res.transactionId, status: 'PENDING', message: res.message });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Helper to get provider name for the button text
  const getProviderName = () => {
    if (provider === 'daraja') return 'M-Pesa';
    if (provider === 'paystack') return 'Paystack';
    return 'PayHero';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Active Transaction Status Card */}
      {activeTxn && (
        <div style={{ backgroundColor: 'white', padding: '24px', borderRadius: '12px', border: '1px solid var(--border)', textAlign: 'center', boxShadow: '0 4px 6px rgba(0,0,0,0.05)' }}>
          {activeTxn.status === 'PENDING' || activeTxn.status === 'INITIATED' ? (
            <>
              <Clock size={48} color="var(--warning)" style={{ margin: '0 auto 16px' }} />
              <h3 style={{ color: 'var(--text-main)', marginBottom: '8px' }}>Processing</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>{activeTxn.message || 'Waiting for customer...'}</p>
            </>
          ) : activeTxn.status === 'SUCCESS' ? (
            <>
              <CheckCircle size={48} color="var(--success)" style={{ margin: '0 auto 16px' }} />
              <h3 style={{ color: 'var(--success)', marginBottom: '8px' }}>Payment Received!</h3>
              <p style={{ color: 'var(--text-main)', fontWeight: 'bold' }}>Receipt: {activeTxn.receipt || activeTxn.receipt === 'null' ? 'N/A' : activeTxn.receipt}</p>
            </>
          ) : (
            <>
              <XCircle size={48} color="var(--danger)" style={{ margin: '0 auto 16px' }} />
              <h3 style={{ color: 'var(--danger)', marginBottom: '8px' }}>Payment Failed</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>{activeTxn.message || 'Transaction failed or cancelled.'}</p>
            </>
          )}
          <button onClick={() => setActiveTxn(null)} style={{ marginTop: '16px', background: 'none', border: 'none', color: 'var(--brand-red)', fontWeight: 'bold', cursor: 'pointer' }}>
            Dismiss
          </button>
        </div>
      )}

      {/* Input Form */}
      <div style={{ backgroundColor: 'white', padding: '24px', borderRadius: '12px', border: '1px solid var(--border)' }}>
        <h2 style={{ fontSize: '20px', marginBottom: '20px', color: 'var(--text-main)' }}>Send Payment Prompt</h2>
        
        {error && (
          <div style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)', padding: '12px', borderRadius: '8px', marginBottom: '20px', fontSize: '14px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Provider Toggle (3 Options) */}
          <div>
            <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', marginBottom: '8px' }}>Payment Provider</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setProvider('daraja')}
                style={{ flex: 1, padding: '10px 4px', borderRadius: '8px', fontSize: '13px', border: `2px solid ${provider === 'daraja' ? 'var(--brand-red)' : 'var(--border)'}`, backgroundColor: provider === 'daraja' ? 'var(--brand-red-light)' : 'white', color: provider === 'daraja' ? 'var(--brand-red)' : 'var(--text-main)', fontWeight: 'bold', cursor: 'pointer' }}
              >
                Daraja
              </button>
              <button
                type="button"
                onClick={() => setProvider('paystack')}
                style={{ flex: 1, padding: '10px 4px', borderRadius: '8px', fontSize: '13px', border: `2px solid ${provider === 'paystack' ? 'var(--brand-red)' : 'var(--border)'}`, backgroundColor: provider === 'paystack' ? 'var(--brand-red-light)' : 'white', color: provider === 'paystack' ? 'var(--brand-red)' : 'var(--text-main)', fontWeight: 'bold', cursor: 'pointer' }}
              >
                Paystack
              </button>
              <button
                type="button"
                onClick={() => setProvider('payhero')}
                style={{ flex: 1, padding: '10px 4px', borderRadius: '8px', fontSize: '13px', border: `2px solid ${provider === 'payhero' ? 'var(--brand-red)' : 'var(--border)'}`, backgroundColor: provider === 'payhero' ? 'var(--brand-red-light)' : 'white', color: provider === 'payhero' ? 'var(--brand-red)' : 'var(--text-main)', fontWeight: 'bold', cursor: 'pointer' }}
              >
                PayHero
              </button>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', marginBottom: '8px' }}>Phone Number</label>
            <input 
              type="tel" 
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0712345678 or 254712345678"
              required
              style={{ width: '100%', padding: '14px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '16px' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', marginBottom: '8px' }}>Amount (KES)</label>
            <input 
              type="number" 
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 1500"
              required
              min="1"
              max="250000"
              style={{ width: '100%', padding: '14px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '16px' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', marginBottom: '8px' }}>Account Reference (Optional)</label>
            <input 
              type="text" 
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="INV-001"
              maxLength="12"
              style={{ width: '100%', padding: '14px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '16px' }}
            />
          </div>

          {/* Email Field (Only for Paystack) */}
          {provider === 'paystack' && (
            <div>
              <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', marginBottom: '8px' }}>Customer Email (Required for Paystack)</label>
              <input 
                type="email" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@example.com"
                required
                style={{ width: '100%', padding: '14px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '16px' }}
              />
            </div>
          )}

          <button 
            type="submit" 
            disabled={loading}
            style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', backgroundColor: 'var(--brand-red)', color: 'white', padding: '16px', borderRadius: '8px', border: 'none', fontSize: '16px', fontWeight: 'bold', cursor: loading ? 'not-allowed' : 'pointer', marginTop: '8px', opacity: loading ? 0.7 : 1 }}
          >
            <Send size={18} />
            {loading ? 'Sending...' : `Prompt with ${getProviderName()}`}
          </button>
        </form>
      </div>
    </div>
  );
}