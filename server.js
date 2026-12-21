import express from "express";
import multer from "multer";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
db.on("error", (error) => console.error(error));

await db.query(`
  CREATE TABLE IF NOT EXISTS purchases (id BIGINT PRIMARY KEY, data JSONB NOT NULL);
  CREATE TABLE IF NOT EXISTS receipts (name TEXT PRIMARY KEY, mime TEXT NOT NULL, file BYTEA NOT NULL);
`);

const types = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) =>
    types[file.mimetype] ? cb(null, true) : cb(new Error("Upload a JPG, PNG or WEBP image.")),
});

const app = express();
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

// Password protection (any username)
app.use((req, res, next) => {
  const encoded = (req.headers.authorization ?? "").split(" ")[1] ?? "";
  const decoded = Buffer.from(encoded, "base64").toString();
  const password = decoded.slice(decoded.indexOf(":") + 1);
  if (!process.env.APP_PASSWORD || password === process.env.APP_PASSWORD) return next();
  res.set("WWW-Authenticate", "Basic").status(401).send("Password required");
});
app.use(express.json());

const fields = ["product", "store", "date", "price", "warrantyMonths", "warrantyEnd"];

app.get("/api/purchases", async (_req, res) => {
  const { rows } = await db.query("SELECT data FROM purchases ORDER BY id");
  res.json(rows.map((row) => row.data));
});

app.post("/api/purchases", async (req, res) => {
  const body = req.body ?? {};
  if (fields.some((f) => body[f] === undefined || body[f] === "")) {
    return res.status(400).json({ message: "Please provide all purchase fields." });
  }
  const purchase = { ...body, id: Date.now() };
  await db.query("INSERT INTO purchases VALUES ($1, $2)", [purchase.id, purchase]);
  res.status(201).json(purchase);
});

app.put("/api/purchases/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { rows } = await db.query(
    "UPDATE purchases SET data = data || $2::jsonb WHERE id = $1 RETURNING data",
    [id, { ...req.body, id }]
  );
  if (!rows.length) return res.status(404).json({ message: "Purchase not found" });
  res.json(rows[0].data);
});

app.delete("/api/purchases/:id", async (req, res) => {
  const { rows } = await db.query("DELETE FROM purchases WHERE id = $1 RETURNING data", [
    Number(req.params.id),
  ]);
  if (!rows.length) return res.status(404).json({ message: "Purchase not found" });
  await db.query("DELETE FROM receipts WHERE name = $1", [rows[0].data.receiptFile]);
  res.json(rows[0].data);
});

app.post("/api/receipts", upload.single("receipt"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a receipt image." });
  const fileName = randomUUID() + types[req.file.mimetype];
  await db.query("INSERT INTO receipts VALUES ($1, $2, $3)", [
    fileName, req.file.mimetype, req.file.buffer,
  ]);
  res.status(201).json({ message: "Receipt uploaded", fileName });
});

app.get("/api/receipts/:fileName", async (req, res) => {
  const { rows } = await db.query("SELECT mime, file FROM receipts WHERE name = $1", [
    req.params.fileName,
  ]);
  if (!rows.length) return res.status(404).json({ error: "Receipt not found." });
  res.type(rows[0].mime).send(rows[0].file);
});

app.use(express.static(fileURLToPath(new URL("./dist/", import.meta.url))));

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));