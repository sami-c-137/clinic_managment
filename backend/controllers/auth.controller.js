const db = require("../config/db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const ROLES = ["Admin", "Doctor", "Receptionist", "Pharmacist", "Lab Technician"];
const q = db.promise();

// Link a Doctor account to its doctors-table profile (matched by e-mail)
async function ensureDoctorLink(user) {
  if (user.role !== "Doctor" || user.doctor_id) return user.doctor_id || null;
  const [rows] = await q.query("SELECT id FROM doctors WHERE LOWER(email) = LOWER(?) LIMIT 1", [user.email]);
  if (rows.length === 0) return null;
  await q.query("UPDATE users SET doctor_id = ? WHERE id = ?", [rows[0].id, user.id]);
  return rows[0].id;
}

function publicUser(user, doctorId) {
  return {
    id: user.id,
    name: user.full_name,
    email: user.email,
    phone: user.phone || "",
    role: user.role,
    doctor_id: doctorId || user.doctor_id || null,
    must_change_password: !!user.must_change_password,
  };
}

// ---------------------------------------------------------------------
// Register: ONLY allowed to create the very first (Admin) account.
// After that, accounts are created by an Admin from Staff Accounts.
// ---------------------------------------------------------------------
exports.register = async (req, res) => {
  const { full_name, email, password } = req.body;
  try {
    const [[{ total }]] = await q.query("SELECT COUNT(*) AS total FROM users");
    if (total > 0) {
      return res.status(403).json({
        message: "Registration is closed. Ask an administrator to create your account.",
      });
    }
    if (!full_name || !email || !password || password.length < 6) {
      return res.status(400).json({ message: "Name, email and a password of 6+ characters are required" });
    }
    const hash = await bcrypt.hash(password, 10);
    await q.query(
      "INSERT INTO users (full_name, email, password, role) VALUES (?,?,?, 'Admin')",
      [full_name, email, hash],
    );
    res.json({ message: "First administrator created successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ---------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------
exports.login = async (req, res) => {
  const email = String(req.body.email || "").trim();
  const password = String(req.body.password || "");

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  try {
    const [rows] = await q.query("SELECT * FROM users WHERE email = ?", [email]);

    // One generic message so the form does not reveal which emails exist
    const invalid = () => res.status(401).json({ message: "Incorrect email or password" });
    if (rows.length === 0) return invalid();

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match) return invalid();

    if (user.status && user.status !== "Active") {
      return res.status(403).json({ message: "This account has been deactivated. Contact the administrator." });
    }

    const doctorId = await ensureDoctorLink(user);
    await q.query("UPDATE users SET last_login = NOW() WHERE id = ?", [user.id]);

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" },
    );

    res.json({ message: "Login successful", token, user: publicUser(user, doctorId) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ---------------------------------------------------------------------
// Current user, own profile and own password
// ---------------------------------------------------------------------
exports.me = async (req, res) => {
  try {
    const [rows] = await q.query("SELECT * FROM users WHERE id = ?", [req.user.id]);
    if (rows.length === 0) return res.status(404).json({ message: "Account not found" });
    const u = rows[0];
    res.json({
      success: true,
      data: { ...publicUser(u), created_at: u.created_at, last_login: u.last_login },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.updateProfile = async (req, res) => {
  const full_name = String(req.body.full_name || "").trim();
  const phone = String(req.body.phone || "").trim();
  if (!full_name) return res.status(400).json({ message: "Full name is required" });
  try {
    await q.query("UPDATE users SET full_name = ?, phone = ?, updated_at = NOW() WHERE id = ?", [
      full_name,
      phone || null,
      req.user.id,
    ]);
    res.json({ message: "Profile updated", name: full_name });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.changePassword = async (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password) {
    return res.status(400).json({ message: "Current and new password are required" });
  }
  if (String(new_password).length < 8) {
    return res.status(400).json({ message: "The new password must be at least 8 characters" });
  }
  try {
    const [rows] = await q.query("SELECT password FROM users WHERE id = ?", [req.user.id]);
    if (rows.length === 0) return res.status(404).json({ message: "Account not found" });
    const ok = await bcrypt.compare(current_password, rows[0].password);
    if (!ok) return res.status(400).json({ message: "Current password is incorrect" });

    const hash = await bcrypt.hash(new_password, 10);
    await q.query(
      "UPDATE users SET password = ?, must_change_password = ?, updated_at = NOW() WHERE id = ?",
      [hash, db.flag(false), req.user.id],
    );
    res.json({ message: "Password changed successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.ROLES = ROLES;
