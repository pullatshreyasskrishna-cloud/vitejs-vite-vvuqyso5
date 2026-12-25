# Warranty Tracker

A full-stack web app that keeps your receipts and warranty dates in one place and reminds you before a warranty expires.

**Live demo:** https://vitejs-vite-vvuqyso5.onrender.com

## Features

- User registration and login
- Add, edit, and delete purchases
- Automatic warranty end date and status calculation
- Dashboard with Active, Expiring Soon, and Expired filters
- Search by product or store
- Receipt image uploads (JPG, PNG, WEBP up to 5 MB)
- Push notification reminders for expiring warranties
- CSV export
- Responsive design for desktop and mobile

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite |
| Backend | Node.js, Express |
| Database | PostgreSQL (Neon) |
| Uploads | Multer |
| Notifications | Web Push, Service Workers |
| Hosting | Render |

## Run Locally

```bash
git clone https://github.com/pullatshreyasskrishna-cloud/vitejs-vite-vvuqyso5.git
cd vitejs-vite-vvuqyso5
npm install
```

Set these environment variables:

```
DATABASE_URL=your_postgres_connection_string
VAPID_PUBLIC_KEY=your_public_key
VAPID_PRIVATE_KEY=your_private_key
```

Start the API:

```bash
node server.js
```

Start the frontend in a second terminal:

```bash
npm run dev
```

## Author

Shreyass