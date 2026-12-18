if (ready) (async () => {
  const sheet = document.getElementById("sheet");
  const id = new URLSearchParams(location.search).get("id");
  if (!id) { sheet.innerHTML = `<p class="empty-state">No lab test selected.</p>`; return; }
  try {
    const { data } = await api(`/lab-tests/report/${id}`);
    const r = data[0];
    const rows = data.filter((x) => x.parameter_name);
    const abnormal = rows.some((x) => ["High", "Low", "Abnormal"].includes(x.flag));
    document.title = `LAB-${pad(r.id, 5)} - Lab report`;
    sheet.innerHTML = `
      <div class="sheet-head">
        <img src="../images/images3.png" alt="Dire Dawa University logo" />
        <div class="org"><h1>${CLINIC_NAME}</h1><p>Clinical Laboratory · Dire Dawa University</p></div>
        <div class="doc-no"><strong>LAB-${pad(r.id, 5)}</strong>Requested: ${fmtDate(r.created_at)}</div>
      </div>
      <h2 class="sheet-title">Laboratory Report<small>${esc(r.test_name)}${r.category ? " · " + esc(r.category) : ""}</small></h2>
      <div class="sheet-grid">
        <div class="sheet-box"><h4>Patient</h4>
          <p><span class="lbl">Name</span><strong>${esc(fullName(r))}</strong></p>
          <p><span class="lbl">Patient No.</span>PT-${pad(r.patient_id)}</p>
          <p><span class="lbl">Gender / Age</span>${esc(r.gender || "-")}${r.date_of_birth ? " / " + age(r.date_of_birth) + " yrs" : ""}</p>
          <p><span class="lbl">Phone</span>${esc(r.phone || "-")}</p></div>
        <div class="sheet-box"><h4>Request</h4>
          <p><span class="lbl">Requested by</span>${esc(r.doctor_name)}</p>
          <p><span class="lbl">Priority</span>${esc(r.priority || "Routine")}</p>
          <p><span class="lbl">Specimen</span>${esc(r.specimen || "-")}</p>
          <p><span class="lbl">Reported</span>${r.completed_at ? fmtDateTime(r.completed_at) : "—"}</p>
          <p><span class="lbl">Status</span>${esc(r.status)}</p></div>
      </div>
      ${r.clinical_notes ? `<div class="sheet-section"><h4>Clinical notes</h4><div class="body">${esc(r.clinical_notes)}</div></div>` : ""}
      ${rows.length ? `<table><thead><tr><th>Test / Parameter</th><th>Result</th><th>Unit</th><th>Reference range</th><th>Flag</th></tr></thead><tbody>
        ${rows.map((x) => `<tr><td>${esc(x.parameter_name)}</td><td class="${["High","Low","Abnormal"].includes(x.flag) ? "flag-" + x.flag : ""}"><strong>${esc(x.value)}</strong></td>
          <td>${esc(x.unit || "")}</td><td>${esc(x.reference_range || "")}</td><td class="${x.flag ? "flag-" + x.flag : ""}">${esc(x.flag || "")}</td></tr>`).join("")}</tbody></table>
        ${abnormal ? `<p class="flag-High">⚑ One or more results are outside the reference range / abnormal.</p>` : ""}`
        : `<p class="empty-state">Results have not been entered yet.</p>`}
      <div class="sheet-sign"><div>Lab technician<br><strong>${esc(r.technician_name || "")}</strong></div><div>Verified by</div><div>Official stamp / date</div></div>
      <div class="sheet-foot">${CLINIC_NAME} · Confidential medical document · Printed ${fmtDateTime(new Date())}</div>`;
  } catch (e) {
    sheet.innerHTML = `<p class="empty-state">${esc(e.message)}</p>`;
  }
})();
