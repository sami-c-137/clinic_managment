if (ready) (async () => {
  const sheet = document.getElementById("sheet");
  const id = new URLSearchParams(location.search).get("id");
  if (!id) { sheet.innerHTML = `<p class="empty-state">No referral selected.</p>`; return; }
  try {
    const { data: r } = await api(`/referrals/${id}`);
    const year = String(r.referral_date || r.created_at || "").slice(0, 4) || new Date().getFullYear();
    const refNo = `REF-${year}-${pad(r.id, 5)}`;
    const pri = r.priority || "Routine";
    const sec = (title, text) => `<div class="sheet-section"><h4>${title}</h4><div class="body">${esc(text || "—")}</div></div>`;
    document.title = `${refNo} - Referral letter`;
    sheet.innerHTML = `
      <div class="sheet-head">
        <img src="../images/images3.png" alt="Dire Dawa University logo" />
        <div class="org"><h1>${CLINIC_NAME}</h1><p>Dire Dawa University · Dire Dawa, Ethiopia</p></div>
        <div class="doc-no"><strong>${refNo}</strong>Date: ${fmtDate(r.referral_date || r.created_at)}</div>
      </div>
      <h2 class="sheet-title">Patient Referral Letter<small>Priority: <span class="sheet-priority ${esc(pri)}">${esc(pri)}</span></small></h2>
      <p><strong>To:</strong> ${esc(r.referred_doctor ? "Dr. " + r.referred_doctor.replace(/^Dr\.?\s*/i, "") + ", " : "The Receiving Physician, ")}${esc(r.referred_department ? r.referred_department + " Department, " : "")}<strong>${esc(r.referred_facility)}</strong></p>
      <p>Dear Colleague, kindly see and manage the patient described below. Thank you for your assistance.</p>
      <div class="sheet-grid">
        <div class="sheet-box"><h4>Patient</h4>
          <p><span class="lbl">Name</span><strong>${esc(fullName(r))}</strong></p>
          <p><span class="lbl">Patient No.</span>PT-${pad(r.patient_id)}</p>
          <p><span class="lbl">Gender / Age</span>${esc(r.gender || "-")}${r.date_of_birth ? " / " + age(r.date_of_birth) + " yrs" : ""}</p>
          <p><span class="lbl">Blood group</span>${esc(r.blood_group || "-")}</p>
          <p><span class="lbl">Phone</span>${esc(r.patient_phone || "-")}</p>
          <p><span class="lbl">Address</span>${esc(r.patient_address || "-")}</p></div>
        <div class="sheet-box"><h4>Referring doctor</h4>
          <p><span class="lbl">Name</span><strong>${esc(r.doctor_name)}</strong></p>
          <p><span class="lbl">Specialty</span>${esc(r.doctor_specialization || "-")}</p>
          <p><span class="lbl">Phone</span>${esc(r.doctor_phone || "-")}</p>
          <p><span class="lbl">Email</span>${esc(r.doctor_email || "-")}</p>
          <p><span class="lbl">Status</span>${esc(r.status)}</p></div>
      </div>
      ${sec("Reason for referral", r.reason)}
      ${sec("Diagnosis", r.diagnosis)}
      ${sec("Clinical summary / findings", r.clinical_summary)}
      ${sec("Treatment given so far", r.treatment_given)}
      ${r.notes ? sec("Additional notes", r.notes) : ""}
      <div class="sheet-sign"><div>Referring doctor<br><strong>${esc(r.doctor_name)}</strong></div><div>Signature</div><div>Official stamp / date</div></div>
      <div class="sheet-foot">${CLINIC_NAME} · Confidential medical document · Printed ${fmtDateTime(new Date())}</div>`;
  } catch (e) {
    sheet.innerHTML = `<p class="empty-state">${esc(e.message)}</p>`;
  }
})();
