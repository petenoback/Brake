const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'change-me-admin-token';
const DATA_DIR = path.join(__dirname, 'data');
const BOOKINGS_FILE = path.join(DATA_DIR, 'bookings.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(BOOKINGS_FILE)) fs.writeFileSync(BOOKINGS_FILE, '[]');
if (!fs.existsSync(CONFIG_FILE)) {
  fs.writeFileSync(
    CONFIG_FILE,
    JSON.stringify(
      {
        listingName: 'The Brake House',
        tagline: 'A modern coastal retreat — your home away from home.',
        description:
          'Wake up to ocean views, cook in a chef-grade kitchen, and unwind on the private deck. Sleeps 6, two bathrooms, fast Wi-Fi, and a dedicated workspace.',
        location: 'Pacific Coast, CA',
        bedrooms: 3,
        bathrooms: 2,
        sleeps: 6,
        nightlyRate: 285,
        cleaningFee: 95,
        currency: 'USD',
        minNights: 2,
        maxNights: 30,
        checkInTime: '4:00 PM',
        checkOutTime: '10:00 AM',
        amenities: [
          'Ocean view',
          'Fast Wi-Fi',
          'Full kitchen',
          'Workspace',
          'Free parking',
          'Washer & dryer',
          'Heating & A/C',
          'Outdoor deck',
        ],
        photos: [
          { src: '/images/photo-1.svg', alt: 'Living room with ocean view' },
          { src: '/images/photo-2.svg', alt: 'Master bedroom' },
          { src: '/images/photo-3.svg', alt: 'Kitchen' },
          { src: '/images/photo-4.svg', alt: 'Deck at sunset' },
          { src: '/images/photo-5.svg', alt: 'Bathroom' },
          { src: '/images/photo-6.svg', alt: 'Exterior' },
        ],
        contactEmail: 'host@example.com',
      },
      null,
      2
    )
  );
}

function readBookings() {
  return JSON.parse(fs.readFileSync(BOOKINGS_FILE, 'utf8'));
}
function writeBookings(b) {
  fs.writeFileSync(BOOKINGS_FILE, JSON.stringify(b, null, 2));
}
function readConfig() {
  return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
}

function isValidISODate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
}

function daysBetween(checkIn, checkOut) {
  const a = new Date(checkIn + 'T00:00:00Z');
  const b = new Date(checkOut + 'T00:00:00Z');
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function rangesOverlap(aIn, aOut, bIn, bOut) {
  return aIn < bOut && bIn < aOut;
}

function getBlockedRanges() {
  return readBookings()
    .filter((b) => b.status === 'pending' || b.status === 'confirmed')
    .map((b) => ({ checkIn: b.checkIn, checkOut: b.checkOut, status: b.status }));
}

function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-token'] || req.query.token;
  if (token !== ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

const app = express();
app.use(express.json({ limit: '64kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/listing', (req, res) => {
  res.json(readConfig());
});

app.get('/api/availability', (req, res) => {
  res.json({ blocked: getBlockedRanges() });
});

app.post('/api/bookings', (req, res) => {
  const { checkIn, checkOut, guests, name, email, phone, message } = req.body || {};
  const config = readConfig();

  if (!isValidISODate(checkIn) || !isValidISODate(checkOut)) {
    return res.status(400).json({ error: 'Invalid dates. Use YYYY-MM-DD.' });
  }
  const nights = daysBetween(checkIn, checkOut);
  if (nights < 1) return res.status(400).json({ error: 'Check-out must be after check-in.' });
  if (nights < config.minNights)
    return res.status(400).json({ error: `Minimum stay is ${config.minNights} nights.` });
  if (nights > config.maxNights)
    return res.status(400).json({ error: `Maximum stay is ${config.maxNights} nights.` });

  const today = new Date().toISOString().slice(0, 10);
  if (checkIn < today) return res.status(400).json({ error: 'Check-in cannot be in the past.' });

  const g = Number(guests);
  if (!Number.isInteger(g) || g < 1 || g > config.sleeps) {
    return res.status(400).json({ error: `Guests must be between 1 and ${config.sleeps}.` });
  }
  if (!name || typeof name !== 'string' || name.trim().length < 2)
    return res.status(400).json({ error: 'Please provide your name.' });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ error: 'Please provide a valid email.' });

  const bookings = readBookings();
  const conflict = bookings.some(
    (b) =>
      (b.status === 'pending' || b.status === 'confirmed') &&
      rangesOverlap(checkIn, checkOut, b.checkIn, b.checkOut)
  );
  if (conflict) return res.status(409).json({ error: 'Those dates are no longer available.' });

  const subtotal = nights * config.nightlyRate;
  const total = subtotal + config.cleaningFee;

  const booking = {
    id: crypto.randomBytes(8).toString('hex'),
    checkIn,
    checkOut,
    nights,
    guests: g,
    name: name.trim(),
    email: email.trim(),
    phone: (phone || '').trim(),
    message: (message || '').trim().slice(0, 1000),
    nightlyRate: config.nightlyRate,
    cleaningFee: config.cleaningFee,
    subtotal,
    total,
    currency: config.currency,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  bookings.push(booking);
  writeBookings(bookings);

  console.log(`[booking] new request ${booking.id} ${checkIn}→${checkOut} from ${booking.email}`);
  res.status(201).json({ ok: true, booking });
});

app.get('/api/admin/bookings', requireAdmin, (req, res) => {
  res.json({ bookings: readBookings().sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
});

app.post('/api/admin/bookings/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body || {};
  if (!['confirmed', 'declined', 'cancelled', 'pending'].includes(status))
    return res.status(400).json({ error: 'Invalid status.' });
  const bookings = readBookings();
  const idx = bookings.findIndex((b) => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found.' });
  bookings[idx].status = status;
  bookings[idx].updatedAt = new Date().toISOString();
  writeBookings(bookings);
  res.json({ ok: true, booking: bookings[idx] });
});

app.delete('/api/admin/bookings/:id', requireAdmin, (req, res) => {
  const bookings = readBookings();
  const next = bookings.filter((b) => b.id !== req.params.id);
  if (next.length === bookings.length) return res.status(404).json({ error: 'Not found.' });
  writeBookings(next);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Brake Rentals running on http://localhost:${PORT}`);
  console.log(`Admin panel: http://localhost:${PORT}/admin.html (token: ${ADMIN_TOKEN})`);
});
