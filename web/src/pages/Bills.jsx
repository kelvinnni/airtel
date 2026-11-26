import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { Plus, CheckCircle, Circle, Calendar, Send } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Bills() {
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Form State
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const navigate = useNavigate();

  const fetchBills = () => {
    api.get('/bills')
      .then(res => setBills(res))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchBills();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await api.post('/bills', { title, amount: Number(amount), due_date: dueDate });
      setTitle('');
      setAmount('');
      setDueDate('');
      fetchBills(); // Refresh list
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (id, currentStatus) => {
    const newStatus = currentStatus === 'PENDING' ? 'PAID' : 'PENDING';
    try {
      await api.patch(`/bills/${id}`, { status: newStatus });
      fetchBills();
    } catch (err) {
      alert(err.message);
    }
  };

  const handlePrompt = (bill) => {
    // Save to localStorage to pre-fill the Prompt page
    localStorage.setItem('prefill_prompt', JSON.stringify({
      amount: bill.amount,
      reference: bill.title.slice(0, 12) // Max 12 chars for Daraja
    }));
    navigate('/prompt');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Add Bill Form */}
      <div style={{ backgroundColor: 'white', padding: '24px', borderRadius: '12px', border: '1px solid var(--border)' }}>
        <h2 style={{ fontSize: '20px', marginBottom: '20px', color: 'var(--text-main)' }}>Add New Bill</h2>
        
        {error && (
          <div style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)', padding: '12px', borderRadius: '8px', marginBottom: '20px', fontSize: '14px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', marginBottom: '8px' }}>Bill Title / Item</label>
            <input 
              type="text" 
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Maintenance Bondo"
              required
              style={{ width: '100%', padding: '14px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '16px' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '16px' }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', marginBottom: '8px' }}>Amount (KES)</label>
              <input 
                type="number" 
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="500"
                required
                min="1"
                style={{ width: '100%', padding: '14px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '16px' }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', marginBottom: '8px' }}>Due Date</label>
              <input 
                type="date" 
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
                style={{ width: '100%', padding: '14px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '16px' }}
              />
            </div>
          </div>

          <button 
            type="submit" 
            disabled={submitting}
            style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', backgroundColor: 'var(--brand-red)', color: 'white', padding: '16px', borderRadius: '8px', border: 'none', fontSize: '16px', fontWeight: 'bold', cursor: submitting ? 'not-allowed' : 'pointer', marginTop: '8px', opacity: submitting ? 0.7 : 1 }}
          >
            <Plus size={18} />
            {submitting ? 'Adding...' : 'Add Bill'}
          </button>
        </form>
      </div>

      {/* Bills List */}
      <div style={{ backgroundColor: 'white', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden' }}>
        <div style={{ padding: '20px', borderBottom: '1px solid var(--border)' }}>
          <h2 style={{ fontSize: '18px', margin: 0, color: 'var(--text-main)' }}>Pending & Completed Bills</h2>
        </div>

        {loading ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading...</div>
        ) : bills.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>No bills added yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {bills.map(bill => (
              <div key={bill.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border)', backgroundColor: bill.status === 'PAID' ? '#f9fafb' : 'white' }}>
                
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <button onClick={() => toggleStatus(bill.id, bill.status)} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                    {bill.status === 'PAID' ? (
                      <CheckCircle size={24} color="var(--success)" />
                    ) : (
                      <Circle size={24} color="var(--text-muted)" />
                    )}
                  </button>
                  <div>
                    <p style={{ margin: 0, fontWeight: '600', color: bill.status === 'PAID' ? 'var(--text-muted)' : 'var(--text-main)', textDecoration: bill.status === 'PAID' ? 'line-through' : 'none' }}>
                      {bill.title}
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>
                      <span>KES {bill.amount}</span>
                      <span>•</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Calendar size={12}/> {new Date(bill.due_date).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                {bill.status === 'PENDING' && (
                  <button 
                    onClick={() => handlePrompt(bill)}
                    title="Send Prompt for this bill"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: 'var(--brand-red-light)', color: 'var(--brand-red)', border: 'none', padding: '8px 12px', borderRadius: '6px', fontSize: '13px', fontWeight: 'bold', cursor: 'pointer' }}
                  >
                    <Send size={14} /> Prompt
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}