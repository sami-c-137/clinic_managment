const jwt = require("jsonwebtoken");
const db = require("../config/db");

// Verify the token AND make sure the account still exists and is Active,
// so a deactivated / deleted account loses access immediately.
const authenticateUser = (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : null;

  if (!token) {
    return res.status(401).json({ message: "Authentication token required" });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({ message: "Session expired. Please log in again." });
  }

  db.query(
    "SELECT id, full_name, email, role, status, doctor_id FROM users WHERE id = ?",
    [decoded.id],
    (err, rows) => {
      if (err) return res.status(500).json({ message: err.message });

      if (rows.length === 0) {
        return res.status(401).json({ message: "This account no longer exists" });
      }
      if (rows[0].status !== "Active") {
        return res.status(403).json({ message: "This account has been deactivated" });
      }

      const u = rows[0];
      req.user = {
        id: u.id,
        name: u.full_name,
        email: u.email,
        role: u.role,
        doctor_id: u.doctor_id,
      };
      next();
    },
  );
};

// Check user role
const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Access denied for your role" });
    }
    next();
  };
};

module.exports = { authenticateUser, authorizeRoles };
