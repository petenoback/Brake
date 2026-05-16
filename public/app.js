(() => {
  const state = {
    listing: null,
    blocked: [],
    monthOffset: 0,
    checkIn: null,
    checkOut: null,
    galleryIndex: 0,
  };

  const $ = (sel) => document.querySelector(sel);

  function toISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseISO(s) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function formatMoney(n, currency = 'USD') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(n);
  }

  function formatDate(s) {
    return parseISO(s).toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  }

  function isBlocked(iso) {
    return state.blocked.some((b) => iso >= b.checkIn && iso < b.checkOut);
  }

  function rangeOverlapsBlocked(inISO, outISO) {
    return state.blocked.some((b) => inISO < b.checkOut && b.checkIn < outISO);
  }

  async function loadListing() {
    const res = await fetch('/api/listing');
    state.listing = await res.json();
    renderListing();
  }

  async function loadAvailability() {
    const res = await fetch('/api/availability');
    const data = await res.json();
    state.blocked = data.blocked;
    renderCalendar();
  }

  function renderListing() {
    const L = state.listing;
    document.title = `${L.listingName} — Short-Term Rental`;
    $('#brandName').textContent = L.listingName;
    $('#heroTitle').textContent = L.listingName;
    $('#heroTagline').textContent = L.tagline;
    $('#heroLocation').textContent = L.location;
    $('#heroSleeps').textContent = `Sleeps ${L.sleeps}`;
    $('#heroBeds').textContent = `${L.bedrooms} bedrooms`;
    $('#description').textContent = L.description;
    $('#infoSleeps').textContent = L.sleeps;
    $('#infoBeds').textContent = L.bedrooms;
    $('#infoBaths').textContent = L.bathrooms;
    $('#infoMin').textContent = L.minNights;
    $('#priceNight').textContent = formatMoney(L.nightlyRate, L.currency);
    $('#priceCleaning').textContent = formatMoney(L.cleaningFee, L.currency);
    $('#checkInTime').textContent = L.checkInTime;
    $('#checkOutTime').textContent = L.checkOutTime;
    $('#guests').max = L.sleeps;

    document.querySelectorAll('.footer-name').forEach((el) => (el.textContent = L.listingName));
    const cl = $('#contactLink');
    cl.href = `mailto:${L.contactEmail}`;
    cl.textContent = L.contactEmail;

    $('#amenities').innerHTML = L.amenities.map((a) => `<li>${escapeHtml(a)}</li>`).join('');

    const grid = $('#galleryGrid');
    grid.innerHTML = L.photos
      .slice(0, 5)
      .map(
        (p, i) =>
          `<div class="tile" data-idx="${i}"><img src="${escapeAttr(p.src)}" alt="${escapeAttr(
            p.alt
          )}" loading="lazy" /></div>`
      )
      .join('');
    grid.querySelectorAll('.tile').forEach((t) =>
      t.addEventListener('click', () => openLightbox(Number(t.dataset.idx)))
    );

    $('#year').textContent = new Date().getFullYear();
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  function escapeAttr(s) {
    return escapeHtml(s);
  }

  /* ---------- Calendar ---------- */
  function renderCalendar() {
    const cal = $('#calendar');
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const baseYear = today.getFullYear();
    const baseMonth = today.getMonth() + state.monthOffset;

    const m1 = new Date(baseYear, baseMonth, 1);
    const m2 = new Date(baseYear, baseMonth + 1, 1);

    cal.innerHTML = `
      <div class="cal-controls">
        <button type="button" id="prevMonth" ${state.monthOffset <= 0 ? 'disabled' : ''}>‹ Prev</button>
        <div></div>
        <button type="button" id="nextMonth">Next ›</button>
      </div>
      <div class="cal-months">
        ${monthHTML(m1, today)}
        ${monthHTML(m2, today)}
      </div>
    `;

    $('#prevMonth').addEventListener('click', () => {
      if (state.monthOffset > 0) {
        state.monthOffset--;
        renderCalendar();
      }
    });
    $('#nextMonth').addEventListener('click', () => {
      state.monthOffset++;
      renderCalendar();
    });

    cal.querySelectorAll('.cal-day[data-date]').forEach((el) => {
      el.addEventListener('click', () => onDayClick(el.dataset.date));
    });
  }

  function monthHTML(monthDate, today) {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const title = monthDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const dows = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
      .map((d) => `<div class="dow">${d}</div>`)
      .join('');

    let cells = '';
    for (let i = 0; i < firstDow; i++) cells += `<div class="cal-day empty"></div>`;

    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(year, month, d);
      const iso = toISO(date);
      const classes = ['cal-day'];

      if (date < today) classes.push('past');
      else if (isBlocked(iso)) classes.push('blocked');

      if (state.checkIn && iso === state.checkIn) classes.push('range-start');
      if (state.checkOut && iso === state.checkOut) classes.push('range-end');
      if (
        state.checkIn &&
        state.checkOut &&
        iso > state.checkIn &&
        iso < state.checkOut
      )
        classes.push('in-range');

      const clickable = !classes.includes('past') && !classes.includes('blocked');
      cells += `<div class="${classes.join(' ')}" ${clickable ? `data-date="${iso}"` : ''}>${d}</div>`;
    }

    return `
      <div class="cal-month">
        <h4>${title}</h4>
        <div class="cal-grid">${dows}${cells}</div>
      </div>
    `;
  }

  function onDayClick(iso) {
    if (!state.checkIn || (state.checkIn && state.checkOut)) {
      state.checkIn = iso;
      state.checkOut = null;
    } else if (iso <= state.checkIn) {
      state.checkIn = iso;
      state.checkOut = null;
    } else {
      if (rangeOverlapsBlocked(state.checkIn, iso)) {
        showMessage('Selected range includes booked dates. Please pick a shorter range.', 'error');
        state.checkIn = iso;
        state.checkOut = null;
      } else {
        state.checkOut = iso;
      }
    }
    syncForm();
    renderCalendar();
    renderSummary();
  }

  function syncForm() {
    $('#checkIn').value = state.checkIn || '';
    $('#checkOut').value = state.checkOut || '';
  }

  function renderSummary() {
    const summary = $('#summary');
    const L = state.listing;
    if (!state.checkIn || !state.checkOut) {
      summary.innerHTML = `<p class="muted">Select your check-in and check-out dates to see the total.</p>`;
      return;
    }
    const nights = Math.round(
      (parseISO(state.checkOut) - parseISO(state.checkIn)) / (1000 * 60 * 60 * 24)
    );
    const subtotal = nights * L.nightlyRate;
    const total = subtotal + L.cleaningFee;
    summary.innerHTML = `
      <div class="row"><span>${formatDate(state.checkIn)} → ${formatDate(state.checkOut)}</span><span>${nights} night${nights === 1 ? '' : 's'}</span></div>
      <div class="row"><span>${formatMoney(L.nightlyRate, L.currency)} × ${nights}</span><span>${formatMoney(subtotal, L.currency)}</span></div>
      <div class="row"><span>Cleaning fee</span><span>${formatMoney(L.cleaningFee, L.currency)}</span></div>
      <div class="row total"><span>Total</span><span>${formatMoney(total, L.currency)}</span></div>
    `;
  }

  function showMessage(text, kind) {
    const el = $('#formMessage');
    el.textContent = text;
    el.className = `form-message ${kind || ''}`;
  }

  /* ---------- Form ---------- */
  function bindForm() {
    $('#bookingForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      const data = Object.fromEntries(new FormData(form).entries());
      data.checkIn = state.checkIn;
      data.checkOut = state.checkOut;
      data.guests = Number(data.guests);

      if (!data.checkIn || !data.checkOut) {
        showMessage('Please select your check-in and check-out dates.', 'error');
        return;
      }

      const btn = $('#submitBtn');
      btn.disabled = true;
      btn.textContent = 'Sending...';
      showMessage('', '');

      try {
        const res = await fetch('/api/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        const body = await res.json();
        if (!res.ok) {
          showMessage(body.error || 'Something went wrong.', 'error');
        } else {
          showMessage(
            `Request sent! Your booking is pending host approval. We emailed a copy to ${data.email}.`,
            'success'
          );
          form.reset();
          state.checkIn = null;
          state.checkOut = null;
          syncForm();
          renderSummary();
          await loadAvailability();
        }
      } catch (err) {
        showMessage('Network error. Please try again.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Request to book';
      }
    });
  }

  /* ---------- Lightbox ---------- */
  function openLightbox(idx) {
    state.galleryIndex = idx;
    const lb = $('#lightbox');
    lb.hidden = false;
    updateLightbox();
    document.addEventListener('keydown', onLightboxKey);
  }
  function closeLightbox() {
    $('#lightbox').hidden = true;
    document.removeEventListener('keydown', onLightboxKey);
  }
  function updateLightbox() {
    const p = state.listing.photos[state.galleryIndex];
    const img = $('#lightboxImg');
    img.src = p.src;
    img.alt = p.alt;
  }
  function step(dir) {
    const n = state.listing.photos.length;
    state.galleryIndex = (state.galleryIndex + dir + n) % n;
    updateLightbox();
  }
  function onLightboxKey(e) {
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  }
  function bindLightbox() {
    document.querySelector('.lightbox-close').addEventListener('click', closeLightbox);
    document.querySelector('.lightbox-prev').addEventListener('click', () => step(-1));
    document.querySelector('.lightbox-next').addEventListener('click', () => step(1));
    $('#lightbox').addEventListener('click', (e) => {
      if (e.target.id === 'lightbox') closeLightbox();
    });
  }

  /* ---------- Init ---------- */
  async function init() {
    bindForm();
    bindLightbox();
    await loadListing();
    await loadAvailability();
  }

  init();
})();
