import express from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const uploadDir = fileURLToPath(new URL("./uploads/", import.meta.url));
await mkdir(uploadDir, { recursive: true });

const allowedTypes = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_req, file, callback) => {
      callback(null, `${randomUUID()}${allowedTypes.get(file.mimetype)}`);
    },
  }),
  limits: {
    files: 1,
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (_req, file, callback) => {
    if (!allowedTypes.has(file.mimetype)) {
      return callback(new Error("Please upload a JPG, PNG, or WEBP image."));
    }
    callback(null, true);
  },
});
const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(express.json());
const dataFile = new URL("./purchases.json", import.meta.url);
let purchases = JSON.parse(await readFile(dataFile, "utf8"));

app.get("/api/purchases", (req, res) => {
  res.json(purchases);
});
app.post("/api/purchases", async (req, res) => {
  const body = req.body ?? {};
const requiredFields = [
  "product",
  "store",
  "date",
  "price",
  "warrantyMonths",
  "warrantyEnd",
];

const missingFields = requiredFields.filter(
  (field) => body[field] === undefined || body[field] === ""
);

if (missingFields.length > 0) {
  return res.status(400).json({
    message: "Please provide all purchase fields.",
    missingFields,
  });
}

const purchase = { ...body, id: Date.now() };
  purchases.push(purchase);

  await writeFile(dataFile, JSON.stringify(purchases, null, 2), "utf8");

  res.status(201).json(purchase);
});
app.put("/api/purchases/:id", async (req, res) => {
  const id = Number(req.params.id);
  const index = purchases.findIndex((purchase) => purchase.id === id);

  if (index === -1) {
    return res.status(404).json({ message: "Purchase not found" });
  }

  const updatedPurchase = {
    ...purchases[index],
    ...req.body,
    id,
  };

  purchases[index] = updatedPurchase;
  await writeFile(dataFile, JSON.stringify(purchases, null, 2), "utf8");

  res.json(updatedPurchase);
});
app.delete("/api/purchases/:id", async (req, res) => {
  const id = Number(req.params.id);
  const index = purchases.findIndex((purchase) => purchase.id === id);

  if (index === -1) {
    return res.status(404).json({ message: "Purchase not found" });
  }

  const [deletedPurchase] = purchases.splice(index, 1);
  await writeFile(dataFile, JSON.stringify(purchases, null, 2), "utf8");

  res.json(deletedPurchase);
});
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "Warranty Tracker API is running",
  });
});
app.post("/api/receipts", upload.single("receipt"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Choose a receipt image." });
  }

  res.status(201).json({
    message: "Receipt uploaded",
    fileName: req.file.filename,
  });
});
app.get("/api/receipts/:fileName", (req, res) => {
  const fileName = req.params.fileName;

  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(fileName)) {
    return res.status(400).json({ error: "Invalid receipt file name." });
  }

  res.sendFile(fileName, { root: uploadDir }, (error) => {
    if (error && !res.headersSent) {
      res.status(404).json({ error: "Receipt not found." });
    }
  });
});
app.use(express.static(fileURLToPath(new URL("./dist/", import.meta.url))));
app.listen(PORT, () => {
  console.log(`API server listening on port ${PORT}`);
});