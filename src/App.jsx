import { useState } from "react";
import "./App.css";
function App() {
  const [purchases, setPurchases] = useState([]);

  function handleSubmit(event) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);

    const newPurchase = {
      id: Date.now(),
      product: formData.get("product"),
      store: formData.get("store"),
      date: formData.get("date"),
      price: formData.get("price"),
    };

    setPurchases((current) => [...current, newPurchase]);
    event.currentTarget.reset();
  }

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
          Price
          <input name="price" type="number" min="0" step="0.01" required />
        </label>

        <button type="submit">Add purchase</button>
      </form>

      <h2>Your purchases ({purchases.length})</h2>

      {purchases.length === 0 ? (
        <p>No purchases added yet.</p>
      ) : (
        <ul>
          {purchases.map((purchase) => (
            <li key={purchase.id}>
              <strong>{purchase.product}</strong> from {purchase.store}
              {" — "}purchased {purchase.date} for {purchase.price}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default App;