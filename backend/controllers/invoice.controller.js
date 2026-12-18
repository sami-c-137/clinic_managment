const db = require("../config/db");
const q = db.promise();

const money = (v) => Math.max(Number(v) || 0, 0);

exports.createInvoice = async (req, res) => {
  const { patient_id, appointment_id } = req.body;
  if (!patient_id) return res.status(400).json({ message: "Select a patient" });

  const consultation_fee = money(req.body.consultation_fee);
  const lab_fee = money(req.body.lab_fee);
  const medicine_fee = money(req.body.medicine_fee);
  const other_fee = money(req.body.other_fee);
  const total = consultation_fee + lab_fee + medicine_fee + other_fee;

  if (total <= 0) return res.status(400).json({ message: "The invoice total must be greater than zero" });

  const [result] = await q.query(
    `INSERT INTO invoices
     (patient_id, appointment_id, consultation_fee, lab_fee, medicine_fee, other_fee, total_amount)
     VALUES (?,?,?,?,?,?,?)`,
    [patient_id, appointment_id || null, consultation_fee, lab_fee, medicine_fee, other_fee, total],
  );
  res.json({ message: "Invoice created successfully", invoice_id: result.insertId, total_amount: total });
};

exports.getInvoices = async (req, res) => {
  const [rows] = await q.query(
    `SELECT invoices.*, patients.first_name, patients.last_name
     FROM invoices JOIN patients ON invoices.patient_id = patients.id
     ORDER BY invoices.created_at DESC, invoices.id DESC`,
  );
  res.json({ success: true, data: rows });
};

exports.updatePayment = async (req, res) => {
  const { status, payment_method } = req.body;
  if (!["Pending", "Paid", "Cancelled"].includes(status)) {
    return res.status(400).json({ message: "Invalid payment status" });
  }
  if (status === "Paid" && !payment_method) {
    return res.status(400).json({ message: "Choose a payment method" });
  }
  const paid = status === "Paid";
  const [result] = await q.query(
    `UPDATE invoices SET status=?, payment_method=?,
       paid_at = ${paid ? "NOW()" : "NULL"}, received_by = ?
     WHERE id=?`,
    [status, paid ? payment_method : null, paid ? req.user.id : null, req.params.id],
  );
  if (result.affectedRows === 0) return res.status(404).json({ message: "Invoice not found" });
  res.json({ message: "Payment updated successfully" });
};
