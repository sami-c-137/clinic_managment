const db = require("../config/db");
const bcrypt = require("bcrypt");

const q = db.promise();
const ROLES = ["Admin", "Doctor", "Receptionist", "Pharmacist", "Lab Technician"];
const STATUSES = ["Active", "Inactive"];

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || ""));

// Make sure a Doctor account has a doctors-table profile, return its id
async function linkDoctorProfile({ full_name, email, phone, specialization }) {
  const [found] = await q.query("SELECT id FROM doctors WHERE LOWER(email) = LOWER(?) LIMIT 1", [email]);
  if (found.length) return found[0].id;
  const [ins] = await q.query(
    "INSERT INTO doctors (full_name, specialization, phone, email) VALUES (?,?,?,?)",
    [full_name, specialization || "General Practitioner", phone || null, email],
  );
  return ins.insertId;
}

async function activeAdminCount(excludeId = 0) {
  const [[row]] = await q.query(
    "SELECT COUNT(*) AS total FROM users WHERE role = 'Admin' AND status = 'Active' AND id <> ?",
    [excludeId],
  );
  return row.total;
}

const sanitize = (u) => ({
  id: u.id,
  full_name: u.full_name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  status: u.status,
  doctor_id: u.doctor_id,
  last_login: u.last_login,
  created_at: u.created_at,
});

// ---------------------------------------------------------------------
// List accounts (+ counts per role / status for the summary cards)
// ---------------------------------------------------------------------
exports.getUsers = async (req, res) => {
  try {
    const [rows] = await q.query(
      `SELECT id, full_name, email, phone, role, status, doctor_id, last_login, created_at
       FROM users ORDER BY created_at DESC, id DESC`,
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ---------------------------------------------------------------------
// Create account
// ---------------------------------------------------------------------
exports.createUser = async (req, res) => {
  const full_name = String(req.body.full_name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const phone = String(req.body.phone || "").trim() || null;
  const role = req.body.role;
  const specialization = req.body.specialization;
  const must_change_password = req.body.must_change_password ? 1 : 0;

  if (!full_name || !email || !password || !role) {
    return res.status(400).json({ message: "Name, email, password and role are required" });
  }
  if (!isEmail(email)) return res.status(400).json({ message: "Enter a valid email address" });
  if (!ROLES.includes(role)) return res.status(400).json({ message: "Invalid role" });
  if (password.length < 8) {
    return res.status(400).json({ message: "Password must be at least 8 characters" });
  }

  try {
    const [dup] = await q.query("SELECT id FROM users WHERE LOWER(email) = ?", [email]);
    if (dup.length) return res.status(409).json({ message: "An account with this email already exists" });

    const hash = await bcrypt.hash(password, 10);
    let doctor_id = null;
    if (role === "Doctor") {
      doctor_id = await linkDoctorProfile({ full_name, email, phone, specialization });
    }

    const [result] = await q.query(
      `INSERT INTO users (full_name, email, phone, password, role, status, doctor_id, must_change_password)
       VALUES (?,?,?,?,?,'Active',?,?)`,
      [full_name, email, phone, hash, role, doctor_id, db.flag(must_change_password)],
    );
    res.json({ message: "Staff account created successfully", id: result.insertId });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ---------------------------------------------------------------------
// Edit account (name, email, phone, role)
// ---------------------------------------------------------------------
exports.updateUser = async (req, res) => {
  const id = Number(req.params.id);
  const full_name = String(req.body.full_name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const phone = String(req.body.phone || "").trim() || null;
  const role = req.body.role;

  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid account ID" });
  if (!full_name || !email || !role) return res.status(400).json({ message: "Name, email and role are required" });
  if (!isEmail(email)) return res.status(400).json({ message: "Enter a valid email address" });
  if (!ROLES.includes(role)) return res.status(400).json({ message: "Invalid role" });

  try {
    const [rows] = await q.query("SELECT * FROM users WHERE id = ?", [id]);
    if (rows.length === 0) return res.status(404).json({ message: "Staff account not found" });
    const current = rows[0];

    const [dup] = await q.query("SELECT id FROM users WHERE LOWER(email) = ? AND id <> ?", [email, id]);
    if (dup.length) return res.status(409).json({ message: "Another account already uses this email" });

    if (current.role === "Admin" && role !== "Admin") {
      if (id === Number(req.user.id)) {
        return res.status(403).json({ message: "You cannot remove your own Admin role" });
      }
      if ((await activeAdminCount(id)) === 0) {
        return res.status(403).json({ message: "At least one active Admin must remain" });
      }
    }

    let doctor_id = current.doctor_id;
    if (role === "Doctor") {
      doctor_id = doctor_id || (await linkDoctorProfile({ full_name, email, phone, specialization: req.body.specialization }));
    } else {
      doctor_id = null;
    }

    await q.query(
      `UPDATE users SET full_name=?, email=?, phone=?, role=?, doctor_id=?, updated_at=NOW() WHERE id=?`,
      [full_name, email, phone, role, doctor_id, id],
    );
    res.json({ message: "Staff account updated successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ---------------------------------------------------------------------
// Activate / deactivate
// ---------------------------------------------------------------------
exports.setStatus = async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body;

  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid account ID" });
  if (!STATUSES.includes(status)) return res.status(400).json({ message: "Status must be Active or Inactive" });

  try {
    const [rows] = await q.query("SELECT role FROM users WHERE id = ?", [id]);
    if (rows.length === 0) return res.status(404).json({ message: "Staff account not found" });

    if (status === "Inactive") {
      if (id === Number(req.user.id)) {
        return res.status(403).json({ message: "You cannot deactivate your own account" });
      }
      if (rows[0].role === "Admin" && (await activeAdminCount(id)) === 0) {
        return res.status(403).json({ message: "At least one active Admin must remain" });
      }
    }

    await q.query("UPDATE users SET status = ?, updated_at = NOW() WHERE id = ?", [status, id]);
    res.json({ message: status === "Active" ? "Account activated" : "Account deactivated" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ---------------------------------------------------------------------
// Admin resets someone's password
// ---------------------------------------------------------------------
exports.resetPassword = async (req, res) => {
  const id = Number(req.params.id);
  const password = String(req.body.password || "");
  const must_change_password = req.body.must_change_password === false ? 0 : 1;

  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid account ID" });
  if (password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters" });

  try {
    const hash = await bcrypt.hash(password, 10);
    const [result] = await q.query(
      "UPDATE users SET password = ?, must_change_password = ?, updated_at = NOW() WHERE id = ?",
      [hash, db.flag(must_change_password), id],
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: "Staff account not found" });
    res.json({ message: "Password reset. Share the new password with the staff member securely." });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ---------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------
exports.deleteUser = async (req, res) => {
  const userId = Number(req.params.id);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(400).json({ message: "Invalid staff account ID" });
  }
  if (Number(req.user.id) === userId) {
    return res.status(403).json({ message: "You cannot delete your own account" });
  }

  try {
    const [rows] = await q.query("SELECT role FROM users WHERE id = ?", [userId]);
    if (rows.length === 0) return res.status(404).json({ message: "Staff account not found" });
    if (rows[0].role === "Admin" && (await activeAdminCount(userId)) === 0) {
      return res.status(403).json({ message: "At least one active Admin must remain" });
    }
    await q.query("DELETE FROM users WHERE id = ?", [userId]);
    res.json({ message: "Staff account deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.sanitize = sanitize;
