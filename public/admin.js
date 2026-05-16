(() => {
  let token = sessionStorage.getItem('adminToken') || '';
  const $ = (s) => document.querySelector(s);

  function fmtMoney(n, c) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: c || 'USD', maximumFractionDigits: 0 }).format(n);
  }
  function fmtDate(s) {
    if (!s) return '';
    return new Date(s).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }
  function fmtRange(a, b) {
    const d = (x) => new Date(x).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    return `${d(a)} → ${d(b)}`;
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Token': token,
        ...(opts.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  async function load() {
    try {
      const { bookings } = await api('/api/admin/bookings');
      $('#authBox').hidden = true;
      $('#bookingsWrap').hidden = false;
      render(bookings);
    } catch (e) {
      $('#authMsg').textContent = e.message;
      $('#authMsg').className = 'form-message error';
    }
  }

  function render(bookings) {
    const tbody = $('#bookingsBody');
    if (!bookings.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 24px; color: #888;">No booking requests yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = bookings
      .map(
        (b) => `
        <tr>
          <td>${fmtDate(b.createdAt)}</td>
          <td>
            <strong>${escapeHtml(b.name)}</strong><br />
            <a href="mailto:${escapeHtml(b.email)}">${escapeHtml(b.email)}</a>
            ${b.phone ? `<br /><span class="muted">${escapeHtml(b.phone)}</span>` : ''}
            ${b.message ? `<br /><em class="muted">"${escapeHtml(b.message)}"</em>` : ''}
          </td>
          <td>${fmtRange(b.checkIn, b.checkOut)}<br /><span class="muted">${b.nights} night${b.nights === 1 ? '' : 's'}</span></td>
          <td>${b.guests}</td>
          <td>${fmtMoney(b.total, b.currency)}</td>
          <td><span class="status-badge status-${b.status}">${b.status}</span></td>
          <td class="admin-actions">
            ${b.status !== 'confirmed' ? `<button data-id="${b.id}" data-action="confirmed">Confirm</button>` : ''}
            ${b.status !== 'declined' ? `<button data-id="${b.id}" data-action="declined">Decline</button>` : ''}
            ${b.status !== 'pending' ? `<button data-id="${b.id}" data-action="pending">Reset</button>` : ''}
            <button class="danger" data-id="${b.id}" data-action="delete">Delete</button>
          </td>
        </tr>
      `
      )
      .join('');

    tbody.querySelectorAll('button[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => handleAction(btn.dataset.id, btn.dataset.action));
    });
  }

  async function handleAction(id, action) {
    try {
      if (action === 'delete') {
        if (!confirm('Delete this booking permanently?')) return;
        await api(`/api/admin/bookings/${id}`, { method: 'DELETE' });
      } else {
        await api(`/api/admin/bookings/${id}/status`, {
          method: 'POST',
          body: JSON.stringify({ status: action }),
        });
      }
      load();
    } catch (e) {
      alert(e.message);
    }
  }

  $('#loginBtn').addEventListener('click', () => {
    token = $('#token').value.trim();
    sessionStorage.setItem('adminToken', token);
    load();
  });

  $('#token').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('#loginBtn').click();
  });

  if (token) load();
})();
