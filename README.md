# Brake Rentals

A self-hosted short-term rental booking site with a calendar, photo gallery, and admin panel for approving bookings.

## Features

- Public landing page with hero, photo gallery + lightbox, amenities, and pricing
- Two-month interactive calendar with date range selection and live availability
- Booking request form with server-side validation (min/max nights, date overlap, guest count, etc.)
- Admin dashboard at `/admin.html` to confirm, decline, reset, or delete requests
- File-based JSON storage — no database required
- Zero native dependencies, single npm package (Express)

## Quick start

```bash
npm install
ADMIN_TOKEN=your-secret-token npm start
```

Then open:

- Site: <http://localhost:3000>
- Admin: <http://localhost:3000/admin.html>

The admin token defaults to `change-me-admin-token` if `ADMIN_TOKEN` is not set — change it before deploying.

## Configuration

Edit `data/config.json` to change the listing name, description, photos, nightly rate, cleaning fee, min/max nights, amenities, and contact email. The site reads it on every page load, so changes take effect immediately on refresh.

To use your own photos, drop them into `public/images/` and update the `photos` array in `data/config.json`:

```json
"photos": [
  { "src": "/images/my-living-room.jpg", "alt": "Living room" },
  ...
]
```

## Data

Bookings are persisted to `data/bookings.json`. Back this up if you care about the data — it's the only source of truth.

Each booking has a status: `pending` (default), `confirmed`, `declined`, or `cancelled`. Pending and confirmed bookings block their dates on the public calendar. Declined and cancelled bookings free the dates back up.

## Environment variables

| Variable      | Default                    | Purpose                            |
| ------------- | -------------------------- | ---------------------------------- |
| `PORT`        | `3000`                     | HTTP port                          |
| `ADMIN_TOKEN` | `change-me-admin-token`    | Token required by admin endpoints  |

## Notes

- This is a request-to-book flow, not instant booking — the host confirms via the admin panel.
- No payment processing is wired up. Add Stripe / PayPal / a payment link to the confirmation email if you need it.
- Email notifications log to stdout only. Plug in nodemailer or a transactional email service if you want real emails.
