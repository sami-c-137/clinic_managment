const db = require("../config/db");
const q = db.promise();

const pick = (b) => [
  String(b.name || "").trim(),
  String(b.description || "").trim() || null,
  Math.max(Number(b.quantity) || 0, 0),
  Math.max(Number(b.price) || 0, 0),
  String(b.category || "").trim() || null,
  String(b.unit || "").trim() || null,
  Math.max(Number(b.reorder_level) || 0, 0),
  b.expiry_date || null,
];

exports.createMedicine = async (req, res) => {
  const v = pick(req.body);
  if (!v[0]) return res.status(400).json({ message: "Medicine name is required" });
  const [result] = await q.query(
    `INSERT INTO medicines (name, description, quantity, price, category, unit, reorder_level, expiry_date)
     VALUES (?,?,?,?,?,?,?,?)`,
    v,
  );
  res.json({ message: "Medicine added successfully", id: result.insertId });
};

exports.getMedicines = async (req, res) => {
  const [rows] = await q.query("SELECT * FROM medicines ORDER BY name");
  res.json({ success: true, data: rows });
};

exports.updateMedicine = async (req, res) => {
  const v = pick(req.body);
  if (!v[0]) return res.status(400).json({ message: "Medicine name is required" });
  const [result] = await q.query(
    `UPDATE medicines SET name=?, description=?, quantity=?, price=?, category=?, unit=?,
       reorder_level=?, expiry_date=? WHERE id=?`,
    [...v, req.params.id],
  );
  if (result.affectedRows === 0) return res.status(404).json({ message: "Medicine not found" });
  res.json({ message: "Medicine updated successfully" });
};

// Receive stock:  { amount: 50 }
exports.addStock = async (req, res) => {
  const amount = Number(req.body.amount);
  if (!Number.isInteger(amount) || amount <= 0) {
    return res.status(400).json({ message: "Enter a whole number greater than zero" });
  }
  const [result] = await q.query("UPDATE medicines SET quantity = quantity + ? WHERE id = ?", [amount, req.params.id]);
  if (result.affectedRows === 0) return res.status(404).json({ message: "Medicine not found" });
  res.json({ message: `${amount} units added to stock` });
};

exports.deleteMedicine = async (req, res) => {
  try {
    const [result] = await q.query("DELETE FROM medicines WHERE id = ?", [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: "Medicine not found" });
    res.json({ message: "Medicine deleted successfully" });
  } catch (error) {
    if (error.code === "23503") {
      return res.status(409).json({ message: "This medicine is used in prescriptions and cannot be deleted." });
    }
    throw error;
  }
};
