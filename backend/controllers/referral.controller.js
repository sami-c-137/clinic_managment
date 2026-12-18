const db = require("../config/db");
const q = db.promise();

const STATUSES = ["Pending", "Sent", "Accepted", "Completed", "Cancelled"];
const PRIORITIES = ["Routine", "Urgent", "Emergency"];
const doctorScope = (user) => (user.role === "Doctor" ? user.doctor_id || -1 : null);
const text = (v) => (String(v || "").trim() || null);

const SELECT = `
  SELECT referrals.*,
         patients.first_name, patients.last_name, patients.gender, patients.date_of_birth,
         patients.phone AS patient_phone, patients.address AS patient_address,
         patients.blood_group,
         doctors.full_name AS doctor_name, doctors.specialization AS doctor_specialization,
         doctors.phone AS doctor_phone, doctors.email AS doctor_email
  FROM referrals
  JOIN patients ON referrals.patient_id = patients.id
  JOIN doctors ON referrals.from_doctor_id = doctors.id`;

exports.createReferral = async (req, res) => {
  const b = req.body;
  const from_doctor_id = req.user.role === "Doctor" ? req.user.doctor_id : b.from_doctor_id;
  const priority = PRIORITIES.includes(b.priority) ? b.priority : "Routine";

  if (!b.patient_id) return res.status(400).json({ message: "Select a patient" });
  if (!from_doctor_id) {
    return res.status(400).json({
      message: req.user.role === "Doctor"
        ? "Your account is not linked to a doctor profile. Ask the administrator."
        : "Select the referring doctor",
    });
  }
  if (!text(b.referred_facility) || !text(b.reason)) {
    return res.status(400).json({ message: "Referral facility and reason are required" });
  }

  const [result] = await q.query(
    `INSERT INTO referrals
     (patient_id, from_doctor_id, referred_doctor, referred_facility, referred_department,
      reason, diagnosis, clinical_summary, treatment_given, notes, priority, status, referral_date)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,'Pending', COALESCE(?, CURRENT_DATE))`,
    [
      b.patient_id, from_doctor_id, text(b.referred_doctor), text(b.referred_facility),
      text(b.referred_department), text(b.reason), text(b.diagnosis), text(b.clinical_summary),
      text(b.treatment_given), text(b.notes), priority, b.referral_date || null,
    ],
  );
  res.json({ message: "Referral created successfully", id: result.insertId });
};

exports.getReferrals = async (req, res) => {
  const values = [];
  let where = "WHERE 1=1";
  const scope = doctorScope(req.user);
  if (scope !== null) { where += " AND referrals.from_doctor_id = ?"; values.push(scope); }

  const [rows] = await q.query(`${SELECT} ${where} ORDER BY referrals.id DESC`, values);
  res.json({ success: true, data: rows });
};

// One referral, everything needed to print the letter
exports.getReferral = async (req, res) => {
  const [rows] = await q.query(`${SELECT} WHERE referrals.id = ?`, [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: "Referral not found" });

  const scope = doctorScope(req.user);
  if (scope !== null && rows[0].from_doctor_id !== scope) {
    return res.status(403).json({ message: "This referral belongs to another doctor" });
  }
  res.json({ success: true, data: rows[0] });
};

exports.updateReferralStatus = async (req, res) => {
  const { status } = req.body;
  if (!STATUSES.includes(status)) return res.status(400).json({ message: "Invalid status" });

  const [rows] = await q.query("SELECT from_doctor_id FROM referrals WHERE id = ?", [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: "Referral not found" });
  const scope = doctorScope(req.user);
  if (scope !== null && rows[0].from_doctor_id !== scope) {
    return res.status(403).json({ message: "This referral belongs to another doctor" });
  }

  await q.query("UPDATE referrals SET status = ? WHERE id = ?", [status, req.params.id]);
  res.json({ message: `Referral marked as ${status}` });
};
