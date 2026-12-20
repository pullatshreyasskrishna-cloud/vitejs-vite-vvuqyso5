import express from "express";
import { readFile, writeFile } from "node:fs/promises";
const app = express();
const PORT = 3001;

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

app.listen(PORT, () => {
  console.log(`API server listening on port ${PORT}`);
});