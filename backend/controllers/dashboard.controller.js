const db = require("../config/db");
const q = db.promise();

const one = async (sql, params = []) => {
  const [[row]] = await q.query(sql, params);
  return Object.values(row)[0] || 0;
};
const rows = async (sql, params = []) => (await q.query(sql, params))[0];

// One endpoint, a different payload for every role
exports.getDashboard = async (req, res) => {
  const { role } = req.user;
  let stats = {};
  let lists = {};

  if (role === "Admin") {
    stats = {
      patients: await one("SELECT COUNT(*) FROM patients"),
      doctors: await one("SELECT COUNT(*) FROM doctors"),
      appointments: await one("SELECT COUNT(*) FROM appointments"),
      todayAppointments: await one("SELECT COUNT(*) FROM appointments WHERE appointment_date = CURRENT_DATE"),
      revenue: await one("SELECT COALESCE(SUM(total_amount),0) FROM invoices WHERE status='Paid'"),
      pendingPayments: await one("SELECT COUNT(*) FROM invoices WHERE status='Pending'"),
      activeStaff: await one("SELECT COUNT(*) FROM users WHERE status='Active'"),
      inactiveStaff: await one("SELECT COUNT(*) FROM users WHERE status<>'Active'"),
      pendingLab: await one("SELECT COUNT(*) FROM lab_tests WHERE status='Pending'"),
      pendingPrescriptions: await one("SELECT COUNT(*) FROM prescriptions WHERE status='Pending'"),
      lowStock: await one("SELECT COUNT(*) FROM medicines WHERE quantity <= reorder_level"),
    };
    lists = {
      payments: await rows(
        `SELECT invoices.id, invoices.total_amount, invoices.status, patients.first_name, patients.last_name
         FROM invoices JOIN patients ON invoices.patient_id = patients.id
         ORDER BY invoices.id DESC LIMIT 5`),
      staff: await rows(
        "SELECT id, full_name, role, status, last_login FROM users ORDER BY created_at DESC, id DESC LIMIT 6"),
      referrals: await rows(
        `SELECT referrals.id, referrals.referred_facility, referrals.status,
                patients.first_name, patients.last_name, doctors.full_name AS doctor_name
         FROM referrals
         JOIN patients ON referrals.patient_id = patients.id
         JOIN doctors ON referrals.from_doctor_id = doctors.id
         ORDER BY referrals.id DESC LIMIT 5`),
    };
  }

  if (role === "Doctor") {
    const d = req.user.doctor_id || -1;
    stats = {
      todayAppointments: await one("SELECT COUNT(*) FROM appointments WHERE doctor_id=? AND appointment_date=CURRENT_DATE", [d]),
      upcoming: await one("SELECT COUNT(*) FROM appointments WHERE doctor_id=? AND appointment_date>CURRENT_DATE AND status='Scheduled'", [d]),
      myPatients: await one("SELECT COUNT(DISTINCT patient_id) FROM appointments WHERE doctor_id=?", [d]),
      pendingLab: await one("SELECT COUNT(*) FROM lab_tests WHERE doctor_id=? AND status='Pending'", [d]),
      readyLab: await one("SELECT COUNT(*) FROM lab_tests WHERE doctor_id=? AND status='Completed' AND completed_at >= NOW() - INTERVAL '7 days'", [d]),
      referrals: await one("SELECT COUNT(*) FROM referrals WHERE from_doctor_id=?", [d]),
    };
    lists = {
      today: await rows(
        `SELECT appointments.id, appointments.appointment_time, appointments.status, appointments.reason,
                patients.first_name, patients.last_name
         FROM appointments JOIN patients ON appointments.patient_id = patients.id
         WHERE appointments.doctor_id=? AND appointments.appointment_date=CURRENT_DATE
         ORDER BY appointments.appointment_time`, [d]),
      labResults: await rows(
        `SELECT lab_tests.id, lab_tests.test_name, lab_tests.completed_at, patients.first_name, patients.last_name
         FROM lab_tests JOIN patients ON lab_tests.patient_id = patients.id
         WHERE lab_tests.doctor_id=? AND lab_tests.status='Completed'
         ORDER BY lab_tests.completed_at DESC, lab_tests.id DESC LIMIT 6`, [d]),
    };
  }

  if (role === "Receptionist") {
    stats = {
      todayAppointments: await one("SELECT COUNT(*) FROM appointments WHERE appointment_date=CURRENT_DATE"),
      scheduledToday: await one("SELECT COUNT(*) FROM appointments WHERE appointment_date=CURRENT_DATE AND status='Scheduled'"),
      patients: await one("SELECT COUNT(*) FROM patients"),
      pendingPayments: await one("SELECT COUNT(*) FROM invoices WHERE status='Pending'"),
      collectedToday: await one("SELECT COALESCE(SUM(total_amount),0) FROM invoices WHERE status='Paid' AND DATE(paid_at)=CURRENT_DATE"),
    };
    lists = {
      today: await rows(
        `SELECT appointments.id, appointments.appointment_time, appointments.status,
                patients.first_name, patients.last_name, doctors.full_name AS doctor_name
         FROM appointments
         JOIN patients ON appointments.patient_id = patients.id
         JOIN doctors ON appointments.doctor_id = doctors.id
         WHERE appointments.appointment_date=CURRENT_DATE ORDER BY appointments.appointment_time`),
      invoices: await rows(
        `SELECT invoices.id, invoices.total_amount, patients.first_name, patients.last_name
         FROM invoices JOIN patients ON invoices.patient_id = patients.id
         WHERE invoices.status='Pending' ORDER BY invoices.id DESC LIMIT 6`),
    };
  }

  if (role === "Pharmacist") {
    stats = {
      pendingPrescriptions: await one("SELECT COUNT(*) FROM prescriptions WHERE status='Pending'"),
      dispensedToday: await one("SELECT COUNT(*) FROM prescriptions WHERE status='Dispensed' AND DATE(dispensed_at)=CURRENT_DATE"),
      lowStock: await one("SELECT COUNT(*) FROM medicines WHERE quantity <= reorder_level"),
      expiringSoon: await one("SELECT COUNT(*) FROM medicines WHERE expiry_date IS NOT NULL AND expiry_date <= CURRENT_DATE + INTERVAL '30 days'"),
    };
    lists = {
      pending: await rows(
        `SELECT prescriptions.id, prescriptions.created_at, patients.first_name, patients.last_name,
                doctors.full_name AS doctor_name
         FROM prescriptions
         JOIN medical_records ON prescriptions.medical_record_id = medical_records.id
         JOIN appointments ON medical_records.appointment_id = appointments.id
         JOIN patients ON appointments.patient_id = patients.id
         JOIN doctors ON appointments.doctor_id = doctors.id
         WHERE prescriptions.status='Pending' ORDER BY prescriptions.id DESC LIMIT 6`),
      lowStock: await rows(
        "SELECT id, name, quantity, reorder_level FROM medicines WHERE quantity <= reorder_level ORDER BY quantity LIMIT 6"),
    };
  }

  if (role === "Lab Technician") {
    stats = {
      pending: await one("SELECT COUNT(*) FROM lab_tests WHERE status='Pending'"),
      urgent: await one("SELECT COUNT(*) FROM lab_tests WHERE status='Pending' AND priority IN ('Urgent','STAT')"),
      completedToday: await one("SELECT COUNT(*) FROM lab_tests WHERE status='Completed' AND DATE(completed_at)=CURRENT_DATE"),
      completedTotal: await one("SELECT COUNT(*) FROM lab_tests WHERE status='Completed'"),
    };
    lists = {
      queue: await rows(
        `SELECT lab_tests.id, lab_tests.test_name, lab_tests.priority, lab_tests.created_at,
                patients.first_name, patients.last_name, doctors.full_name AS doctor_name
         FROM lab_tests
         JOIN patients ON lab_tests.patient_id = patients.id
         JOIN doctors ON lab_tests.doctor_id = doctors.id
         WHERE lab_tests.status='Pending'
         ORDER BY CASE lab_tests.priority WHEN 'STAT' THEN 1 WHEN 'Urgent' THEN 2 WHEN 'Routine' THEN 3 ELSE 4 END, lab_tests.id LIMIT 8`),
    };
  }

  res.json({ success: true, role, stats, lists });
};
