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
  const [statusFilter, setStatusFilter] = useState("All");
  const [purchases, setPurchases] = useState([]);
  const [editingPurchase, setEditingPurchase] = useState(null);
  useEffect(() => {
    async function loadPurchases() {
      try {
        const response = await fetch("/api/purchases");
  
        if (!response.ok) {
          throw new Error("Could not load purchases.");
        }
  
        const savedPurchases = await response.json();
        setPurchases(savedPurchases);
      } catch (error) {
        console.error(error);
      }
    }
  
    loadPurchases();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
  
    const form = event.currentTarget;
    const formData = new FormData(form);
  
    const newPurchase = {
      product: formData.get("product"),
      store: formData.get("store"),
      date: formData.get("date"),
      price: formData.get("price"),
      warrantyMonths: formData.get("warrantyMonths"),
      warrantyEnd: calculateWarrantyEnd(
        formData.get("date"),
        formData.get("warrantyMonths")
      ),
      receiptFile: editingPurchase?.receiptFile ?? null,
      
    };
  
    const isEditing = editingPurchase !== null;
    const url = isEditing
      ? `/api/purchases/${editingPurchase.id}`
      : "/api/purchases";
    const method = isEditing ? "PUT" : "POST";
  
    try {
      const receipt = formData.get("receipt");

if (receipt instanceof File && receipt.size > 0) {
  const receiptData = new FormData();
  receiptData.append("receipt", receipt);

  const uploadResponse = await fetch("/api/receipts", {
    method: "POST",
    body: receiptData,
  });

  if (!uploadResponse.ok) {
    throw new Error("Receipt upload failed. Please try again.");
  }

  const uploadedReceipt = await uploadResponse.json();
  newPurchase.receiptFile = uploadedReceipt.fileName;
}
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newPurchase),
      });
  
      if (!response.ok) {
        throw new Error("Could not save purchase.");
      }
  
      const savedPurchase = await response.json();
  
      if (isEditing) {
        setPurchases((current) =>
          current.map((item) =>
            item.id === savedPurchase.id ? savedPurchase : item
          )
        );
      } else {
        setPurchases((current) => [...current, savedPurchase]);
      }
  
      setEditingPurchase(null);
      form.reset();
    } catch (error) {
      console.error(error);
      alert("Could not save the purchase. Please try again.");
    }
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
    .filter((purchase) => {
      const status = getWarrantyStatus(purchase.warrantyEnd);
    
      if (statusFilter === "All") return true;
      if (statusFilter === "Active") return status === "Active";
      if (statusFilter === "Expires soon") {
        return status === "Expires today" || status.startsWith("Expires in");
      }
    
      return status === "Expired";
    })
    .sort((a, b) => a.warrantyEnd.localeCompare(b.warrantyEnd));
    function exportPurchases() {
      const headers = [
        "Product",
        "Store",
        "Purchase date",
        "Price",
        "Warranty months",
        "Warranty end",
      ];
    
      const rows = purchases.map((purchase) => [
        purchase.product,
        purchase.store,
        purchase.date,
        purchase.price,
        purchase.warrantyMonths,
        purchase.warrantyEnd,
      ]);
    
      const csv = [headers, ...rows]
        .map((row) =>
          row
            .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
            .join(",")
        )
        .join("\r\n");
    
      const url = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8;" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "warranty-purchases.csv";
      link.click();
    
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

  return (
    <main>
      <h1>Warranty Tracker</h1>
      <p>Keep your receipts and warranty dates in one place.</p>
      <p>
  Expiring within 30 days:{" "}
  {
    purchases.filter((purchase) =>
      getWarrantyStatus(purchase.warrantyEnd).startsWith("Expires")
    ).length
  }
</p>

      <h2>Add a purchase</h2>

      <form key={editingPurchase?.id ?? "new"} onSubmit={handleSubmit}>
        <label>
          Product name
          <input name="product" defaultValue={editingPurchase?.product ?? ""} required />
<input name="store" defaultValue={editingPurchase?.store ?? ""} required />
<input name="date" type="date" defaultValue={editingPurchase?.date ?? ""} required />
<input name="warrantyMonths" type="number" min="1" step="1" defaultValue={editingPurchase?.warrantyMonths ?? ""} required />
<input name="price" type="number" min="0" step="0.01" defaultValue={editingPurchase?.price ?? ""} required />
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

        <button type="submit">
  {editingPurchase ? "Save changes" : "Add purchase"}
</button>
<label>
  Receipt photo (optional)
  <input
    type="file"
    name="receipt"
    accept="image/jpeg,image/png,image/webp"
  />
</label>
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
      <label>
  Filter warranties
  <select
    value={statusFilter}
    onChange={(event) => setStatusFilter(event.target.value)}
  >
    <option value="All">All</option>
    <option value="Active">Active</option>
    <option value="Expires soon">Expires soon</option>
    <option value="Expired">Expired</option>
  </select>
</label>
      <button type="button" onClick={exportPurchases}>
  Export purchases as CSV
</button>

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
              <button type="button" onClick={() => setEditingPurchase(purchase)}>
  Edit
</button>
{purchase.receiptFile && (
  <a
    href={`/api/receipts/${purchase.receiptFile}`}
    target="_blank"
    rel="noreferrer"
  >
    View receipt
  </a>
)}
              <button
  type="button"
  onClick={async () => {
    try {
      const response = await fetch(`/api/purchases/${purchase.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Could not delete purchase.");
      }

      setPurchases((current) =>
        current.filter((item) => item.id !== purchase.id)
      );
    } catch (error) {
      console.error(error);
      alert("Could not delete purchase. Please try again.");
    }
  }}
>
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