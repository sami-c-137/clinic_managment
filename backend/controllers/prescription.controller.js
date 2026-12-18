const db = require("../config/db");
const q = db.promise();

// Create a prescription and all of its medicines atomically
exports.createPrescription = async (req, res) => {
  const { medical_record_id, medicines } = req.body;

  if (!medical_record_id) return res.status(400).json({ message: "Select a medical record" });
  if (!Array.isArray(medicines) || medicines.length === 0) {
    return res.status(400).json({ message: "Add at least one medicine" });
  }

  // A doctor may only prescribe on their own records
  if (req.user.role === "Doctor") {
    const [own] = await q.query(
      `SELECT medical_records.id FROM medical_records
       JOIN appointments ON medical_records.appointment_id = appointments.id
       WHERE medical_records.id = ? AND appointments.doctor_id = ?`,
      [medical_record_id, req.user.doctor_id || -1],
    );
    if (own.length === 0) return res.status(403).json({ message: "You can only prescribe on your own records" });
  }

  const conn = await db.promise().getConnection();
  try {
    await conn.beginTransaction();
    const [pres] = await conn.query("INSERT INTO prescriptions (medical_record_id) VALUES (?)", [medical_record_id]);

    const items = medicines.map((m) => [
      pres.insertId,
      m.medicine_id,
      m.dosage || null,
      m.frequency || null,
      m.duration || null,
      m.instructions || null,
      Math.max(parseInt(m.quantity, 10) || 1, 1),
    ]);
    await conn.query(
      `INSERT INTO prescription_items
       (prescription_id, medicine_id, dosage, frequency, duration, instructions, quantity) VALUES ?`,
      [items],
    );
    await conn.commit();
    res.json({ message: "Prescription created successfully", id: pres.insertId });
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
};

exports.getPrescriptions = async (req, res) => {
  const values = [];
  let where = "WHERE 1=1";
  if (req.user.role === "Doctor") { where += " AND appointments.doctor_id = ?"; values.push(req.user.doctor_id || -1); }
  if (req.query.status) { where += " AND prescriptions.status = ?"; values.push(req.query.status); }

  const [list] = await q.query(
    `SELECT prescriptions.id, prescriptions.status, prescriptions.created_at, prescriptions.dispensed_at,
            medical_records.diagnosis,
            patients.first_name, patients.last_name,
            doctors.full_name AS doctor_name
     FROM prescriptions
     JOIN medical_records ON prescriptions.medical_record_id = medical_records.id
     JOIN appointments ON medical_records.appointment_id = appointments.id
     JOIN patients ON appointments.patient_id = patients.id
     JOIN doctors ON appointments.doctor_id = doctors.id
     ${where}
     ORDER BY prescriptions.id DESC`,
    values,
  );

  if (list.length === 0) return res.json({ success: true, data: [] });

  const [items] = await q.query(
    `SELECT prescription_items.*, medicines.name AS medicine_name, medicines.quantity AS stock
     FROM prescription_items
     LEFT JOIN medicines ON prescription_items.medicine_id = medicines.id
     WHERE prescription_items.prescription_id IN (?)`,
    [list.map((p) => p.id)],
  );
  const byId = {};
  items.forEach((i) => (byId[i.prescription_id] = byId[i.prescription_id] || []).push(i));
  list.forEach((p) => (p.items = byId[p.id] || []));

  res.json({ success: true, data: list });
};

// Pharmacist hands the medicines to the patient: checks + reduces stock
exports.dispensePrescription = async (req, res) => {
  const conn = await db.promise().getConnection();
  try {
    await conn.beginTransaction();

    const [pres] = await conn.query("SELECT status FROM prescriptions WHERE id = ? FOR UPDATE", [req.params.id]);
    if (pres.length === 0) { await conn.rollback(); return res.status(404).json({ message: "Prescription not found" }); }
    if (pres[0].status !== "Pending") {
      await conn.rollback();
      return res.status(400).json({ message: `This prescription is already ${pres[0].status}` });
    }

    const [items] = await conn.query(
      `SELECT prescription_items.quantity, medicines.id AS medicine_id, medicines.name, medicines.quantity AS stock
       FROM prescription_items
       JOIN medicines ON prescription_items.medicine_id = medicines.id
       WHERE prescription_items.prescription_id = ? FOR UPDATE`,
      [req.params.id],
    );

    const short = items.filter((i) => i.stock < i.quantity);
    if (short.length) {
      await conn.rollback();
      return res.status(400).json({
        message: "Not enough stock for: " + short.map((i) => `${i.name} (have ${i.stock}, need ${i.quantity})`).join(", "),
      });
    }

    for (const i of items) {
      await conn.query("UPDATE medicines SET quantity = quantity - ? WHERE id = ?", [i.quantity, i.medicine_id]);
    }
    await conn.query(
      "UPDATE prescriptions SET status='Dispensed', dispensed_by=?, dispensed_at=NOW() WHERE id=?",
      [req.user.id, req.params.id],
    );
    await conn.commit();
    res.json({ message: "Prescription dispensed and stock updated" });
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
};

exports.cancelPrescription = async (req, res) => {
  const [result] = await q.query(
    "UPDATE prescriptions SET status='Cancelled' WHERE id=? AND status='Pending'",
    [req.params.id],
  );
  if (result.affectedRows === 0) return res.status(400).json({ message: "Only pending prescriptions can be cancelled" });
  res.json({ message: "Prescription cancelled" });
};
