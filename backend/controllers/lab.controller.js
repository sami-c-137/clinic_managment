const db = require("../config/db");
const q = db.promise();

const PRIORITIES = ["Routine", "Urgent", "STAT"];
const doctorScope = (user) => (user.role === "Doctor" ? user.doctor_id || -1 : null);

// -----------------------------------------------------------------
// ORDER one or MANY tests in a single request
//   { patient_id, doctor_id?, test_type_ids:[1,4,7], priority, clinical_notes }
//   (the old single `test_type_id` still works)
// -----------------------------------------------------------------
exports.createLabTest = async (req, res) => {
  const { patient_id } = req.body;
  const priority = PRIORITIES.includes(req.body.priority) ? req.body.priority : "Routine";
  const clinical_notes = String(req.body.clinical_notes || "").trim() || null;

  let typeIds = req.body.test_type_ids;
  if (!Array.isArray(typeIds)) typeIds = req.body.test_type_id ? [req.body.test_type_id] : [];
  typeIds = [...new Set(typeIds.map(Number).filter(Boolean))];

  const doctor_id = req.user.role === "Doctor" ? req.user.doctor_id : req.body.doctor_id;

  if (!patient_id) return res.status(400).json({ message: "Select a patient" });
  if (!doctor_id) {
    return res.status(400).json({
      message: req.user.role === "Doctor"
        ? "Your account is not linked to a doctor profile. Ask the administrator."
        : "Select the requesting doctor",
    });
  }
  if (typeIds.length === 0) return res.status(400).json({ message: "Tick at least one test" });

  const [types] = await q.query("SELECT id, name FROM lab_test_types WHERE id IN (?)", [typeIds]);
  if (types.length === 0) return res.status(400).json({ message: "The selected tests do not exist" });

  const values = types.map((t) => [patient_id, doctor_id, t.id, t.name, priority, clinical_notes]);
  const [result] = await q.query(
    "INSERT INTO lab_tests (patient_id, doctor_id, test_type_id, test_name, priority, clinical_notes) VALUES ?",
    [values],
  );

  res.json({
    message: `${types.length} lab test${types.length > 1 ? "s" : ""} requested successfully`,
    ids: result.insertIds,
    count: types.length,
  });
};

// -----------------------------------------------------------------
// LIST orders (doctors only see their own)
// -----------------------------------------------------------------
exports.getLabTests = async (req, res) => {
  const values = [];
  let where = "WHERE 1=1";
  const scope = doctorScope(req.user);
  if (scope !== null) { where += " AND lab_tests.doctor_id = ?"; values.push(scope); }

  const [rows] = await q.query(
    `SELECT lab_tests.*,
       COALESCE(lab_tests.test_type_id,
         (SELECT t.id FROM lab_test_types t WHERE t.name = lab_tests.test_name LIMIT 1)) AS resolved_test_type_id,
       (SELECT t.category FROM lab_test_types t WHERE t.id = COALESCE(lab_tests.test_type_id,
         (SELECT t2.id FROM lab_test_types t2 WHERE t2.name = lab_tests.test_name LIMIT 1))) AS category,
       (SELECT string_agg(p.parameter_name || ': ' || r.value, ', ' ORDER BY p.sort_order, p.id)
          FROM lab_results r JOIN lab_test_parameters p ON r.parameter_id = p.id
          WHERE r.lab_test_id = lab_tests.id) AS result_summary,
       (SELECT COUNT(*) FROM lab_results r WHERE r.lab_test_id = lab_tests.id
          AND r.flag IN ('High','Low','Abnormal')) AS abnormal_count,
       patients.first_name, patients.last_name,
       doctors.full_name AS doctor_name
     FROM lab_tests
     JOIN patients ON lab_tests.patient_id = patients.id
     JOIN doctors ON lab_tests.doctor_id = doctors.id
     ${where}
     ORDER BY (lab_tests.status = 'Pending') DESC,
              CASE lab_tests.priority WHEN 'STAT' THEN 1 WHEN 'Urgent' THEN 2 WHEN 'Routine' THEN 3 ELSE 4 END,
              lab_tests.id DESC`,
    values,
  );
  res.json({ success: true, data: rows });
};

exports.getLabTestTypes = async (req, res) => {
  const [rows] = await q.query(
    `SELECT t.*, (SELECT COUNT(*) FROM lab_test_parameters p WHERE p.test_type_id = t.id) AS parameter_count
     FROM lab_test_types t ORDER BY t.category, t.name`,
  );
  res.json({ success: true, data: rows });
};

exports.getTestParameters = async (req, res) => {
  const [rows] = await q.query(
    "SELECT * FROM lab_test_parameters WHERE test_type_id = ? ORDER BY sort_order, id",
    [req.params.testId],
  );
  res.json({ success: true, data: rows });
};

// Work out High / Low / Abnormal / Normal for one entered value
function flagFor(param, value) {
  const v = String(value).trim();
  if (param.input_type === "number") {
    const n = Number(v);
    if (Number.isNaN(n)) return null;
    if (param.ref_min !== null && param.ref_min !== undefined && n < Number(param.ref_min)) return "Low";
    if (param.ref_max !== null && param.ref_max !== undefined && n > Number(param.ref_max)) return "High";
    return param.ref_min !== null || param.ref_max !== null ? "Normal" : null;
  }
  if (param.input_type === "radio" || param.input_type === "select") {
    const list = String(param.abnormal_values || (param.input_type === "radio" ? "Abnormal" : ""))
      .split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (list.length === 0) return null;
    return list.includes(v.toLowerCase()) ? "Abnormal" : "Normal";
  }
  return null;
}

// -----------------------------------------------------------------
// SAVE results (re-saving replaces earlier values so mistakes can be fixed)
// -----------------------------------------------------------------
exports.saveLabResults = async (req, res) => {
  const { lab_test_id, results } = req.body;
  if (!lab_test_id || !Array.isArray(results) || results.length === 0) {
    return res.status(400).json({ message: "A lab test and at least one result are required" });
  }

  const [tests] = await q.query("SELECT id, status FROM lab_tests WHERE id = ?", [lab_test_id]);
  if (tests.length === 0) return res.status(404).json({ message: "Lab test not found" });
  if (tests[0].status === "Cancelled") return res.status(400).json({ message: "This order was cancelled" });

  const filled = results.filter(
    (r) => r && r.parameter_id && r.value !== undefined && r.value !== null && String(r.value).trim() !== "",
  );
  if (filled.length === 0) return res.status(400).json({ message: "Enter at least one result value" });

  const [params] = await q.query("SELECT * FROM lab_test_parameters WHERE id IN (?)", [filled.map((r) => r.parameter_id)]);
  const byId = Object.fromEntries(params.map((p) => [p.id, p]));

  const values = filled
    .filter((r) => byId[r.parameter_id])
    .map((r) => [lab_test_id, r.parameter_id, String(r.value).trim(), flagFor(byId[r.parameter_id], r.value), req.user.id]);

  const conn = await db.promise().getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("DELETE FROM lab_results WHERE lab_test_id = ?", [lab_test_id]);
    await conn.query("INSERT INTO lab_results (lab_test_id, parameter_id, value, flag, entered_by) VALUES ?", [values]);
    await conn.query(
      "UPDATE lab_tests SET status='Completed', completed_at=NOW(), performed_by=? WHERE id=?",
      [req.user.id, lab_test_id],
    );
    await conn.commit();
    res.json({ message: "Lab results saved successfully" });
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
};

// Legacy free-text result (kept for old clients)
exports.updateLabResult = async (req, res) => {
  const { result } = req.body;
  await q.query(
    "UPDATE lab_tests SET result=?, status='Completed', completed_at=NOW(), performed_by=? WHERE id=?",
    [result, req.user.id, req.params.id],
  );
  res.json({ message: "Lab result updated" });
};

exports.cancelLabTest = async (req, res) => {
  const scope = doctorScope(req.user);
  const [rows] = await q.query("SELECT doctor_id, status FROM lab_tests WHERE id = ?", [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: "Lab test not found" });
  if (scope !== null && rows[0].doctor_id !== scope) {
    return res.status(403).json({ message: "This order belongs to another doctor" });
  }
  if (rows[0].status !== "Pending") return res.status(400).json({ message: "Only pending orders can be cancelled" });
  await q.query("UPDATE lab_tests SET status='Cancelled' WHERE id=?", [req.params.id]);
  res.json({ message: "Lab order cancelled" });
};

// -----------------------------------------------------------------
// REPORT (feeds the printable lab report page)
// -----------------------------------------------------------------
exports.getLabReport = async (req, res) => {
  const [rows] = await q.query(
    `SELECT
        lab_tests.id, lab_tests.status, lab_tests.created_at, lab_tests.completed_at,
        lab_tests.priority, lab_tests.clinical_notes,
        patients.id AS patient_id, patients.first_name, patients.last_name,
        patients.gender, patients.date_of_birth, patients.phone,
        doctors.id AS doctor_id, doctors.full_name AS doctor_name,
        lab_test_types.name AS test_name, lab_test_types.category, lab_test_types.specimen,
        technician.full_name AS technician_name,
        lab_test_parameters.parameter_name, lab_test_parameters.unit,
        lab_test_parameters.reference_range, lab_results.value, lab_results.flag
     FROM lab_tests
     JOIN patients ON lab_tests.patient_id = patients.id
     JOIN doctors ON lab_tests.doctor_id = doctors.id
     JOIN lab_test_types ON lab_test_types.id = COALESCE(
        lab_tests.test_type_id,
        (SELECT l.id FROM lab_test_types AS l WHERE l.name = lab_tests.test_name LIMIT 1))
     LEFT JOIN users AS technician ON technician.id = lab_tests.performed_by
     LEFT JOIN lab_results ON lab_tests.id = lab_results.lab_test_id
     LEFT JOIN lab_test_parameters ON lab_results.parameter_id = lab_test_parameters.id
     WHERE lab_tests.id = ?
     ORDER BY lab_test_parameters.sort_order, lab_test_parameters.id`,
    [req.params.id],
  );

  if (rows.length === 0) return res.status(404).json({ message: "Lab report not found" });

  const scope = doctorScope(req.user);
  if (scope !== null && rows[0].doctor_id !== scope) {
    return res.status(403).json({ message: "This report belongs to another doctor" });
  }
  res.json({ success: true, data: rows });
};
