# Warranty Tracker

A full-stack app for organizing purchases, receipt images, and warranty deadlines.

## Features

- Add, edit, search, and delete purchases
- Calculate warranty end dates and show warranty status
- Upload JPG, PNG, or WEBP receipt images up to 5 MB
- Export purchase details as a CSV file
- Store purchase records in a JSON file

## Built with

- React and Vite
- Node.js and Express
- Multer for receipt uploads

## Run the project

Install the packages:

```bash
npm install
```

Start the API in one terminal:

```bash
node server.js
```

Start the React app in a second terminal:

```bash
npm run dev
```

## API routes

- `GET /api/purchases` — list purchases
- `POST /api/purchases` — add a purchase
- `PUT /api/purchases/:id` — update a purchase
- `DELETE /api/purchases/:id` — delete a purchase
- `POST /api/receipts` — upload a receipt image
- `GET /api/receipts/:fileName` — open an uploaded receipt