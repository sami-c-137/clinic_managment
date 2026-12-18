const db = require("../config/db");
const q = db.promise();

const FIELDS = [
  "first_name", "last_name", "gender", "date_of_birth", "phone",
  "email", "address", "blood_group", "emergency_contact",
];

const clean = (body) => FIELDS.map((f) => {
  const v = body[f];
  return v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim();
});

exports.getPatients = async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 1000);
  const offset = (page - 1) * limit;

  const [rows] = await q.query("SELECT * FROM patients ORDER BY id DESC LIMIT ? OFFSET ?", [limit, offset]);
  const [[count]] = await q.query("SELECT COUNT(*) AS total FROM patients");
  res.json({ success: true, page, limit, total: count.total, data: rows });
};

exports.getPatient = async (req, res) => {
  const [rows] = await q.query("SELECT * FROM patients WHERE id = ?", [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: "Patient not found" });
  res.json({ success: true, data: rows[0] });
};

exports.createPatient = async (req, res) => {
  const values = clean(req.body);
  if (!values[0] || !values[1]) {
    return res.status(400).json({ message: "First name and last name are required" });
  }
  const [result] = await q.query(
    `INSERT INTO patients (${FIELDS.join(",")}) VALUES (${FIELDS.map(() => "?").join(",")})`,
    values,
  );
  res.json({ message: "Patient registered successfully", id: result.insertId });
};

exports.updatePatient = async (req, res) => {
  const values = clean(req.body);
  if (!values[0] || !values[1]) {
    return res.status(400).json({ message: "First name and last name are required" });
  }
  const [result] = await q.query(
    `UPDATE patients SET ${FIELDS.map((f) => `${f}=?`).join(",")} WHERE id=?`,
    [...values, req.params.id],
  );
  if (result.affectedRows === 0) return res.status(404).json({ message: "Patient not found" });
  res.json({ message: "Patient updated successfully" });
};
