import express from "express";

const app = express();
const PORT = 3001;

app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "Warranty Tracker API is running",
  });
});

app.listen(PORT, () => {
  console.log(`API server listening on port ${PORT}`);
});