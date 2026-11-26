// Uses the .env variable if available (Render), otherwise defaults to '/api' (Vite Proxy for Local Dev)
const API_URL = import.meta.env.VITE_API_URL || '/api';

export const api = {
  get: async (endpoint) => request(endpoint, { method: 'GET' }),
  post: async (endpoint, body) => request(endpoint, { method: 'POST', body: JSON.stringify(body) }),
  patch: async (endpoint, body) => request(endpoint, { method: 'PATCH', body: JSON.stringify(body) }),
  downloadCsv: async (endpoint, filename) => {
    const token = localStorage.getItem('token');
    
    const response = await fetch(`${API_URL}${endpoint}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!response.ok) {
      if (response.status === 401) {
        localStorage.removeItem('token');
        window.location.reload();
      }
      throw new Error('Export failed');
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  }
};

async function request(endpoint, options) {
  const token = localStorage.getItem('token');
  
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` }),
    ...options.headers,
  };

  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 401) {
        localStorage.removeItem('token'); // Auto logout on invalid token
      }
      throw new Error(data.error || 'Something went wrong');
    }

    return data;
  } catch (err) {
    // If the fetch fails entirely (e.g., server is down or network error)
    if (err.name === 'TypeError' && err.message === 'Failed to fetch') {
      throw new Error('Cannot connect to the server. Please check your internet or ensure the backend is running.');
    }
    throw err;
  }
}