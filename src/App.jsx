import { useEffect, useState } from "react";
import "./App.css";

function calculateWarrantyEnd(purchaseDate, warrantyMonths) {
  const [year, month, day] = purchaseDate.split("-").map(Number);
  const targetMonth = month - 1 + Number(warrantyMonths);
  const targetYear = year + Math.floor(targetMonth / 12);
  const monthIndex = targetMonth % 12;

  // Keep dates like Jan 31 from rolling into March
  const lastDay = new Date(targetYear, monthIndex + 1, 0).getDate();
  const targetDay = Math.min(day, lastDay);

  return `${targetYear}-${String(monthIndex + 1).padStart(2, "0")}-${String(
    targetDay
  ).padStart(2, "0")}`;
}

function getWarrantyStatus(warrantyEnd) {
  const today = new Date();
  const todayUTC = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  const [year, month, day] = warrantyEnd.split("-").map(Number);
  const expiryUTC = Date.UTC(year, month - 1, day);
  const daysLeft = Math.round((expiryUTC - todayUTC) / 86400000);

  if (daysLeft < 0) return "Expired";
  if (daysLeft === 0) return "Expires today";
  if (daysLeft <= 30) return `Expires in ${daysLeft} days`;
  return "Active";
}

function App() {
  const [searchText, setSearchText] = useState("");
  const [purchases, setPurchases] = useState(() => {
    try {
      const saved = localStorage.getItem("warrantyPurchases");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem("warrantyPurchases", JSON.stringify(purchases));
  }, [purchases]);

  function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    const date = formData.get("date");
    const warrantyMonths = Number(formData.get("warrantyMonths"));

    const newPurchase = {
      id: Date.now(),
      product: formData.get("product").trim(),
      store: formData.get("store").trim(),
      date,
      warrantyMonths,
      warrantyEnd: calculateWarrantyEnd(date, warrantyMonths),
      price: formData.get("price"),
    };

    setPurchases((current) => [...current, newPurchase]);
    form.reset();
  }

  function handleDelete(id) {
    setPurchases((current) => current.filter((item) => item.id !== id));
  }

  const query = searchText.trim().toLowerCase();

  const filteredPurchases = purchases
    .filter(
      (p) =>
        p.product.toLowerCase().includes(query) ||
        p.store.toLowerCase().includes(query)
    )
    .sort((a, b) => a.warrantyEnd.localeCompare(b.warrantyEnd));

  return (
    <main>
      <h1>Warranty Tracker</h1>
      <p>Keep your receipts and warranty dates in one place.</p>

      <h2>Add a purchase</h2>

      <form onSubmit={handleSubmit}>
        <label>
          Product name
          <input name="product" required />
        </label>

        <label>
          Store
          <input name="store" required />
        </label>

        <label>
          Purchase date
          <input name="date" type="date" required />
        </label>

        <label>
          Warranty length (months)
          <input
            name="warrantyMonths"
            type="number"
            min="1"
            step="1"
            required
          />
        </label>

        <label>
          Price
          <input name="price" type="number" min="0" step="0.01" required />
        </label>

        <button type="submit">Add purchase</button>
      </form>

      <label>
        Search purchases
        <input
          type="search"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          placeholder="Product or store"
        />
      </label>

      <h2>Your purchases ({purchases.length})</h2>

      {purchases.length === 0 ? (
        <p>No purchases added yet.</p>
      ) : filteredPurchases.length === 0 ? (
        <p>No purchases match your search.</p>
      ) : (
        <ul>
          {filteredPurchases.map((purchase) => (
            <li key={purchase.id}>
              <strong>{purchase.product}</strong> from {purchase.store}
              {" — "}purchased {purchase.date} for ₹{purchase.price}
              {" — "}warranty: {purchase.warrantyMonths} months
              {" — "}ends {purchase.warrantyEnd}
              {" — "}
              {getWarrantyStatus(purchase.warrantyEnd)}{" "}
              <button type="button" onClick={() => handleDelete(purchase.id)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default App;