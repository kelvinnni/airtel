import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { Download, XCircle } from 'lucide-react';

export default function Failed() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api.get('/transactions?status=failed')
      .then(res => setData(res))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const handleExport = async () => {
    setExporting(true);
    try {
      await api.downloadCsv('/transactions/export?status=failed', 'failed_transactions.csv');
    } catch (err) {
      alert(err.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div style={{ backgroundColor: 'white', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden' }}>
      <div style={{ padding: '20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ fontSize: '18px', margin: 0, color: 'var(--text-main)' }}>Failed & Cancelled</h2>
        <button onClick={handleExport} disabled={exporting || data.length === 0} style={{ display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: 'var(--danger-bg)', color: 'var(--danger)', border: 'none', padding: '8px 12px', borderRadius: '6px', fontSize: '14px', fontWeight: '600', cursor: 'pointer' }}>
          <Download size={16} /> {exporting ? '...' : 'Export CSV'}
        </button>
      </div>

      {loading ? (
        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading...</div>
      ) : data.length === 0 ? (
        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>No failed transactions found.</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--bg-main)', color: 'var(--text-muted)' }}>
                <th style={{ padding: '12px 16px', fontWeight: '600' }}>Date</th>
                <th style={{ padding: '12px 16px', fontWeight: '600' }}>Phone</th>
                <th style={{ padding: '12px 16px', fontWeight: '600' }}>Amount</th>
                <th style={{ padding: '12px 16px', fontWeight: '600' }}>Reason</th>
              </tr>
            </thead>
            <tbody>
              {data.map(t => (
                <tr key={t.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>{new Date(t.created_at).toLocaleString()}</td>
                  <td style={{ padding: '12px 16px' }}>{t.phone_number}</td>
                  <td style={{ padding: '12px 16px', fontWeight: 'bold' }}>KES {t.amount}</td>
                  <td style={{ padding: '12px 16px', color: 'var(--danger)', fontSize: '13px' }}>{t.result_desc || 'Cancelled by user'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}