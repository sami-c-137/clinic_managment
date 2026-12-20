if (ready) (() => {
  let records = [];
  const pager = new Pager("recordPager", 10, render);
  if (!can("Doctor")) document.querySelectorAll(".promptRx").forEach((e) => e.classList.add("hidden"));

  async function load() {
    try { records = await apiList("/medical-records"); render(); }
    catch (e) { document.getElementById("recordTable").innerHTML = `<tr><td class="empty-state" colspan="6">${esc(e.message)}</td></tr>`; }
  }
  function render() {
    const q = val("recordSearch").trim().toLowerCase();
    const list = records.filter((r) => !q || `${fullName(r)} ${r.doctor_name} ${r.diagnosis}`.toLowerCase().includes(q));
    const body = document.getElementById("recordTable");
    if (!list.length) { pager.slice([]); body.innerHTML = `<tr><td class="empty-state" colspan="6">No medical records yet.</td></tr>`; return; }
    body.innerHTML = pager.slice(list).map((r) => `<tr>
      <td>MR-${pad(r.id)}</td><td>${fmtDate(r.appointment_date || r.created_at)}</td><td>${esc(fullName(r))}</td><td>${esc(r.doctor_name)}</td>
      <td>${esc(r.diagnosis)}</td><td><button class="btn btn-sm btn-outline" data-view="${r.id}">View</button></td></tr>`).join("");
  }
  document.getElementById("recordTable").addEventListener("click", (e) => {
    const b = e.target.closest("[data-view]"); if (!b) return;
    const r = records.find((x) => String(x.id) === b.dataset.view);
    document.getElementById("recordDetail").innerHTML = `<dl class="kv">
      <dt>Patient</dt><dd>${esc(fullName(r))}</dd><dt>Doctor</dt><dd>${esc(r.doctor_name)}</dd>
      <dt>Date</dt><dd>${fmtDate(r.appointment_date || r.created_at)}</dd><dt>Diagnosis</dt><dd>${esc(r.diagnosis)}</dd>
      <dt>Symptoms</dt><dd>${esc(r.symptoms || "-")}</dd><dt>Treatment</dt><dd>${esc(r.treatment || "-")}</dd><dt>Notes</dt><dd>${esc(r.notes || "-")}</dd></dl>`;
    document.getElementById("recordRx").href = `prescriptions.html?record=${r.id}`;
    openModal("recordView");
  });
   function filterAppointments() {
    const query = val("appointmentSelectSearch").trim().toLowerCase();
    const select = document.getElementById("appointmentSelect");
    Array.from(select.options).forEach((option, index) => {
      option.hidden = index > 0 && !option.textContent.toLowerCase().includes(query);
      if (option.selected && option.hidden) select.value = "";
    });
  }
  document.getElementById("appointmentSelectSearch").addEventListener("input", filterAppointments);
  document.getElementById("addRecordBtn").addEventListener("click", async () => {
    document.getElementById("recordForm").reset();
    openModal("recordModal");
    try {
      const [appts, recs] = await Promise.all([apiList("/appointments?limit=1000"), apiList("/medical-records")]);
      const done = new Set(recs.map((r) => r.appointment_id));
      const open = appts.filter((a) => !done.has(a.id) && a.status !== "Cancelled");
      appointmentSelect.innerHTML = `<option value="">${open.length ? "Select appointment" : "No appointment is waiting for a record"}</option>` +
        open.map((a) => `<option value="${a.id}">${fmtDate(a.appointment_date)} ${fmtTime(a.appointment_time)} — ${esc(fullName(a))} (${esc(a.doctor_name)})</option>`).join("");
    } catch (e) { fail(e); }
  });
  window.saveRecord = async () => {
    try {
      ok((await api("/medical-records", { method: "POST", body: {
        appointment_id: val("appointmentSelect"), diagnosis: val("diagnosis"), symptoms: val("symptoms"), treatment: val("treatment"), notes: val("notes") } })).message);
      closeModal("recordModal"); load();
    } catch (e) { fail(e); }
  };
  document.getElementById("recordSearch").addEventListener("input", debounce(() => { pager.reset(); render(); }));
  load();
})();
