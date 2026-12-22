import express from "express";
import multer from "multer";
import pg from "pg";
import * as webpush from "web-push";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
db.on("error", (error) => console.error(error));

await db.query(`
  CREATE TABLE IF NOT EXISTS purchases (id BIGINT PRIMARY KEY, data JSONB NOT NULL);
  CREATE TABLE IF NOT EXISTS receipts (name TEXT PRIMARY KEY, mime TEXT NOT NULL, file BYTEA NOT NULL);
  CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires TIMESTAMPTZ NOT NULL);
  ALTER TABLE purchases ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id);
  ALTER TABLE receipts ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id);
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

app.use(express.json());
app.set("trust proxy", 1);

// Accounts and sessions
const hashPassword = promisify(scrypt);
const sha = (value) => createHash("sha256").update(value).digest("hex");
const readToken = (req) => /(?:^|;\s*)session=([a-f0-9]+)/.exec(req.headers.cookie ?? "")?.[1];
const cookie = (req) => ({ httpOnly: true, sameSite: "lax", secure: req.secure, path: "/" });
const WEEK = 7 * 24 * 60 * 60 * 1000;

async function startSession(req, res, user) {
  const token = randomBytes(32).toString("hex");
  await db.query("INSERT INTO sessions VALUES ($1, $2, $3)", [
    sha(token), user.id, new Date(Date.now() + WEEK),
  ]);
  res.cookie("session", token, { ...cookie(req), maxAge: WEEK });
  res.json({ username: user.username });
}

app.post("/api/register", async (req, res) => {
  const username = String(req.body?.username ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  if (!/^[a-z0-9_]{3,30}$/.test(username) || password.length < 8) {
    return res.status(400).json({ message: "Use a 3-30 character username (letters, numbers, _) and a password of 8+ characters." });
  }
  const salt = randomBytes(16).toString("hex");
  const hash = (await hashPassword(password, salt, 64)).toString("hex");
  const { rows } = await db.query(
    "INSERT INTO users (username, password) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id, username",
    [username, `${salt}:${hash}`]
  );
  if (!rows.length) return res.status(409).json({ message: "That username is taken." });
  // The first account takes over records saved before logins existed
  for (const table of ["purchases", "receipts"]) {
    await db.query(
      `UPDATE ${table} SET user_id = $1 WHERE user_id IS NULL AND $1 = (SELECT MIN(id) FROM users)`,
      [rows[0].id]
    );
  }
  await startSession(req, res, rows[0]);
});

app.post("/api/login", async (req, res) => {
  const username = String(req.body?.username ?? "").trim().toLowerCase();
  const { rows } = await db.query("SELECT * FROM users WHERE username = $1", [username]);
  if (rows.length) {
    const [salt, hash] = rows[0].password.split(":");
    const attempt = await hashPassword(String(req.body?.password ?? ""), salt, 64);
    if (timingSafeEqual(attempt, Buffer.from(hash, "hex"))) return startSession(req, res, rows[0]);
  }
  res.status(401).json({ message: "Wrong username or password." });
});

app.post("/api/logout", async (req, res) => {
  const token = readToken(req);
  if (token) await db.query("DELETE FROM sessions WHERE token = $1", [sha(token)]);
  res.clearCookie("session", cookie(req)).json({ message: "Logged out" });
});

// Daily reminder job (called by a scheduler, so it sits above the login check)
const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, CRON_SECRET } = process.env;
const pushReady = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
if (pushReady) webpush.setVapidDetails("https://vitejs-vite-vvuqyso5.onrender.com", VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

await db.query(`
  CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, data JSONB NOT NULL);
  CREATE TABLE IF NOT EXISTS reminders_sent (key TEXT PRIMARY KEY);
`);

app.post("/api/send-reminders", async (req, res) => {
  if (!pushReady || !CRON_SECRET || req.get("x-cron-secret") !== CRON_SECRET) return res.sendStatus(403);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const { rows } = await db.query("SELECT p.data, s.endpoint, s.data AS sub FROM purchases p JOIN push_subs s USING (user_id)");
  const done = new Set((await db.query("SELECT key FROM reminders_sent")).rows.map((r) => r.key));
  const delivered = new Set();
  for (const { data, endpoint, sub } of rows) {
    const days = Math.round((Date.parse(data.warrantyEnd) - Date.parse(today)) / 86400000);
    if (!(days >= 0 && days <= 30)) continue;
    const key = `${data.id}:${data.warrantyEnd}:${days <= 7 ? 7 : 30}`;
    if (done.has(key)) continue;
    const body = `${data.product} warranty ${days === 0 ? "expires today" : `expires in ${days} day(s)`}`;
    try {
      await webpush.sendNotification(sub, JSON.stringify({ title: "Warranty Tracker", body }));
      delivered.add(key);
    } catch (error) {
      if ([404, 410].includes(error.statusCode)) await db.query("DELETE FROM push_subs WHERE endpoint = $1", [endpoint]);
      else console.error(error);
    }
  }
  for (const key of delivered) await db.query("INSERT INTO reminders_sent VALUES ($1) ON CONFLICT DO NOTHING", [key]);
  res.json({ sent: delivered.size });
});

// Everything under /api below this line needs a login
app.use("/api", async (req, res, next) => {
  const token = readToken(req);
  const { rows } = token
    ? await db.query(
        "SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = $1 AND s.expires > now()",
        [sha(token)]
      )
    : { rows: [] };
  if (!rows.length) return res.status(401).json({ message: "Please log in." });
  req.user = rows[0];
  next();
});

app.get("/api/me", (req, res) => res.json({ username: req.user.username }));

app.get("/api/push-key", (_req, res) => res.json({ key: VAPID_PUBLIC_KEY ?? null }));

app.post("/api/subscribe", async (req, res) => {
  if (!String(req.body?.endpoint).startsWith("https://")) return res.status(400).json({ message: "Bad subscription" });
  await db.query(
    "INSERT INTO push_subs VALUES ($1, $2, $3) ON CONFLICT (endpoint) DO UPDATE SET user_id = $2, data = $3",
    [req.body.endpoint, req.user.id, req.body]
  );
  res.sendStatus(201);
});

const fields = ["product", "store", "date", "price", "warrantyMonths", "warrantyEnd"];

app.get("/api/purchases", async (req, res) => {
  const { rows } = await db.query("SELECT data FROM purchases WHERE user_id = $1 ORDER BY id", [req.user.id]);
  res.json(rows.map((row) => row.data));
});

app.post("/api/purchases", async (req, res) => {
  const body = req.body ?? {};
  if (fields.some((f) => body[f] === undefined || body[f] === "")) {
    return res.status(400).json({ message: "Please provide all purchase fields." });
  }
  const purchase = { ...body, id: Date.now() };
  await db.query("INSERT INTO purchases (id, data, user_id) VALUES ($1, $2, $3)", [purchase.id, purchase, req.user.id]);
  res.status(201).json(purchase);
});

app.put("/api/purchases/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { rows } = await db.query(
    "UPDATE purchases SET data = data || $2::jsonb WHERE id = $1 AND user_id = $3 RETURNING data",
    [id, { ...req.body, id }, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ message: "Purchase not found" });
  res.json(rows[0].data);
});

app.delete("/api/purchases/:id", async (req, res) => {
  const { rows } = await db.query("DELETE FROM purchases WHERE id = $1 AND user_id = $2 RETURNING data", [
    Number(req.params.id), req.user.id,
  ]);
  if (!rows.length) return res.status(404).json({ message: "Purchase not found" });
  await db.query("DELETE FROM receipts WHERE name = $1 AND user_id = $2", [rows[0].data.receiptFile, req.user.id]);
  res.json(rows[0].data);
});

app.post("/api/receipts", upload.single("receipt"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a receipt image." });
  const fileName = randomUUID() + types[req.file.mimetype];
  await db.query("INSERT INTO receipts (name, mime, file, user_id) VALUES ($1, $2, $3, $4)", [
    fileName, req.file.mimetype, req.file.buffer, req.user.id,
  ]);
  res.status(201).json({ message: "Receipt uploaded", fileName });
});

app.get("/api/receipts/:fileName", async (req, res) => {
  const { rows } = await db.query("SELECT mime, file FROM receipts WHERE name = $1 AND user_id = $2", [
    req.params.fileName, req.user.id,
  ]);
  if (!rows.length) return res.status(404).json({ error: "Receipt not found." });
  res.type(rows[0].mime).send(rows[0].file);
});

app.use(express.static(fileURLToPath(new URL("./dist/", import.meta.url))));

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));