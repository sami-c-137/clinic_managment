const db = require("../config/db");
const q = db.promise();

exports.createRecord = async (req, res) => {
  const { appointment_id, diagnosis, symptoms, treatment, notes } = req.body;
  if (!appointment_id || !String(diagnosis || "").trim()) {
    return res.status(400).json({ message: "Select an appointment and enter a diagnosis" });
  }

  const [appt] = await q.query("SELECT doctor_id FROM appointments WHERE id = ?", [appointment_id]);
  if (appt.length === 0) return res.status(404).json({ message: "Appointment not found" });
  if (req.user.role === "Doctor" && appt[0].doctor_id !== req.user.doctor_id) {
    return res.status(403).json({ message: "You can only write records for your own appointments" });
  }

  const [result] = await q.query(
    `INSERT INTO medical_records (appointment_id, diagnosis, symptoms, treatment, notes)
     VALUES (?,?,?,?,?)`,
    [appointment_id, diagnosis, symptoms || null, treatment || null, notes || null],
  );
  // A written record means the consultation took place
  await q.query("UPDATE appointments SET status='Completed' WHERE id=? AND status='Scheduled'", [appointment_id]);

  res.json({ message: "Medical record created successfully", id: result.insertId });
};

exports.getRecords = async (req, res) => {
  let where = "";
  const values = [];
  if (req.user.role === "Doctor") { where = "WHERE appointments.doctor_id = ?"; values.push(req.user.doctor_id || -1); }

  const [rows] = await q.query(
    `SELECT medical_records.*, appointments.patient_id, appointments.doctor_id,
            appointments.appointment_date,
            patients.first_name, patients.last_name, doctors.full_name AS doctor_name
     FROM medical_records
     JOIN appointments ON medical_records.appointment_id = appointments.id
     JOIN patients ON appointments.patient_id = patients.id
     JOIN doctors ON appointments.doctor_id = doctors.id
     ${where}
     ORDER BY medical_records.id DESC`,
    values,
  );
  res.json({ success: true, data: rows });
};
