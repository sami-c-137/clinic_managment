const db = require("../config/db");
const q = db.promise();

exports.getDoctors = async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 1000);
  const offset = (page - 1) * limit;

  const [rows] = await q.query("SELECT * FROM doctors ORDER BY full_name ASC LIMIT ? OFFSET ?", [limit, offset]);
  const [[count]] = await q.query("SELECT COUNT(*) AS total FROM doctors");
  res.json({
    success: true, page, limit,
    total: count.total,
    totalPages: Math.ceil(count.total / limit),
    data: rows,
  });
};

const fields = (b) => [
  String(b.full_name || "").trim(),
  String(b.specialization || "").trim(),
  String(b.phone || "").trim() || null,
  String(b.email || "").trim() || null,
  Number(b.consultation_fee) || 0,
  String(b.available_days || "").trim() || null,
  String(b.available_time || "").trim() || null,
];

exports.createDoctor = async (req, res) => {
  const v = fields(req.body);
  if (!v[0] || !v[1]) return res.status(400).json({ message: "Doctor name and specialization are required" });
  const [result] = await q.query(
    `INSERT INTO doctors (full_name, specialization, phone, email, consultation_fee, available_days, available_time)
     VALUES (?,?,?,?,?,?,?)`,
    v,
  );
  res.json({ message: "Doctor created successfully", id: result.insertId });
};

exports.updateDoctor = async (req, res) => {
  const v = fields(req.body);
  if (!v[0] || !v[1]) return res.status(400).json({ message: "Doctor name and specialization are required" });
  const [result] = await q.query(
    `UPDATE doctors SET full_name=?, specialization=?, phone=?, email=?,
       consultation_fee=?, available_days=?, available_time=? WHERE id=?`,
    [...v, req.params.id],
  );
  if (result.affectedRows === 0) return res.status(404).json({ message: "Doctor not found" });
  res.json({ message: "Doctor updated successfully" });
};

exports.deleteDoctor = async (req, res) => {
  try {
    const [result] = await q.query("DELETE FROM doctors WHERE id = ?", [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: "Doctor not found" });
    await q.query("UPDATE users SET doctor_id = NULL WHERE doctor_id = ?", [req.params.id]);
    res.json({ message: "Doctor deleted successfully" });
  } catch (error) {
    if (error.code === "23503") {
      return res.status(409).json({
        message: "This doctor has appointments or records and cannot be deleted.",
      });
    }
    throw error;
  }
};

exports.searchDoctors = async (req, res) => {
  const { name, specialization } = req.query;
  let sql = "SELECT * FROM doctors WHERE 1=1";
  const values = [];
  if (name) { sql += " AND full_name LIKE ?"; values.push(`%${name}%`); }
  if (specialization) { sql += " AND specialization LIKE ?"; values.push(`%${specialization}%`); }
  const [rows] = await q.query(sql, values);
  res.json({ success: true, data: rows });
};
