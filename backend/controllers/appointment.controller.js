const db = require("../config/db");
const q = db.promise();

const STATUSES = ["Scheduled", "Completed", "Cancelled", "No-show"];

const doctorScope = (user) => (user.role === "Doctor" ? user.doctor_id || -1 : null);

exports.getAppointments = async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 1000);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const offset = (page - 1) * limit;

  let where = "WHERE 1=1";
  const values = [];

  const scope = doctorScope(req.user);
  if (scope !== null) { where += " AND appointments.doctor_id = ?"; values.push(scope); }
  if (req.query.date) { where += " AND appointments.appointment_date = ?"; values.push(req.query.date); }
  if (req.query.status) { where += " AND appointments.status = ?"; values.push(req.query.status); }

  const base = `FROM appointments
    JOIN patients ON appointments.patient_id = patients.id
    JOIN doctors ON appointments.doctor_id = doctors.id ${where}`;

  const [rows] = await q.query(
    `SELECT appointments.*, patients.first_name, patients.last_name, doctors.full_name AS doctor_name
     ${base} ORDER BY appointment_date DESC, appointment_time DESC LIMIT ? OFFSET ?`,
    [...values, limit, offset],
  );
  const [[count]] = await q.query(`SELECT COUNT(*) AS total ${base}`, values);

  res.json({
    success: true, page, limit,
    total: count.total,
    totalPages: Math.ceil(count.total / limit),
    data: rows,
  });
};

exports.createAppointment = async (req, res) => {
  const { patient_id, doctor_id, appointment_date, appointment_time } = req.body;
  const reason = String(req.body.reason || "").trim() || null;

  if (!patient_id || !doctor_id || !appointment_date || !appointment_time) {
    return res.status(400).json({ message: "Patient, doctor, date and time are required" });
  }

  const [clash] = await q.query(
    `SELECT id FROM appointments
     WHERE doctor_id=? AND appointment_date=? AND appointment_time=? AND status='Scheduled'`,
    [doctor_id, appointment_date, appointment_time],
  );
  if (clash.length > 0) {
    return res.status(400).json({ message: "Doctor already has an appointment at this time" });
  }

  const [result] = await q.query(
    `INSERT INTO appointments (patient_id, doctor_id, appointment_date, appointment_time, reason)
     VALUES (?,?,?,?,?)`,
    [patient_id, doctor_id, appointment_date, appointment_time, reason],
  );
  res.json({ message: "Appointment created successfully", id: result.insertId });
};

exports.updateAppointmentStatus = async (req, res) => {
  const { status } = req.body;
  if (!STATUSES.includes(status)) return res.status(400).json({ message: "Invalid status" });

  const [rows] = await q.query("SELECT doctor_id FROM appointments WHERE id = ?", [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: "Appointment not found" });

  const scope = doctorScope(req.user);
  if (scope !== null && rows[0].doctor_id !== scope) {
    return res.status(403).json({ message: "This appointment belongs to another doctor" });
  }

  await q.query("UPDATE appointments SET status = ? WHERE id = ?", [status, req.params.id]);
  res.json({ message: `Appointment marked as ${status}` });
};
