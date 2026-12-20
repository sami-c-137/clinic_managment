if (ready) (() => {
  const user = getUser();
  const canBook = can("Admin", "Receptionist");
  let appts = [];
  let status = "";
  const pager = new Pager("apptPager", 10, render);
  const STATUSES = ["", "Scheduled", "Completed", "Cancelled", "No-show"];

  if (!canBook) document.querySelectorAll(".bookOnly").forEach((e) => e.classList.add("hidden"));
  if (user.role === "Doctor") document.getElementById("apptSub").textContent = "Your patient visits. Mark them completed, cancelled or no-show.";

  const chips = document.getElementById("statusChips");
  function drawChips() {
    chips.innerHTML = STATUSES.map((s) => `<button type="button" class="chip ${s === status ? "active" : ""}" data-s="${s}">${s || "All"}</button>`).join("");
  }
  chips.addEventListener("click", (e) => { const b = e.target.closest("[data-s]"); if (b) { status = b.dataset.s; pager.reset(); drawChips(); render(); } });

  async function load() {
    try { appts = await apiList("/appointments?limit=1000"); render(); }
    catch (e) { document.getElementById("apptTable").innerHTML = `<tr><td class="empty-state" colspan="7">${esc(e.message)}</td></tr>`; }
  }
  function render() {
    const q = val("apptSearch").trim().toLowerCase(), date = val("dateFilter");
    const list = appts.filter((a) => (!status || a.status === status) && (!date || String(a.appointment_date).slice(0, 10) === date) &&
      (!q || `${fullName(a)} ${a.doctor_name} ${a.reason || ""}`.toLowerCase().includes(q)));
    const body = document.getElementById("apptTable");
    if (!list.length) { pager.slice([]); body.innerHTML = `<tr><td class="empty-state" colspan="7">No appointments found.</td></tr>`; return; }
    body.innerHTML = pager.slice(list).map((a) => `<tr>
      <td class="nowrap">${fmtDate(a.appointment_date)}</td><td>${fmtTime(a.appointment_time)}</td>
      <td>${esc(fullName(a))}</td><td>${esc(a.doctor_name)}</td><td>${esc(a.reason || "-")}</td><td>${badge(a.status)}</td>
      <td>${a.status === "Scheduled" ? `<div class="row-actions">
        <button class="btn btn-sm btn-success" data-st="Completed" data-id="${a.id}">Complete</button>
        <button class="btn btn-sm btn-outline" data-st="No-show" data-id="${a.id}">No-show</button>
        <button class="btn btn-sm btn-outline" data-st="Cancelled" data-id="${a.id}">Cancel</button></div>` : ""}</td></tr>`).join("");
  }

  document.getElementById("apptTable").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-st]"); if (!b) return;
    if (b.dataset.st !== "Completed" && !(await confirmBox(`Mark this appointment as ${b.dataset.st}?`, { confirmText: "Yes", danger: true }))) return;
    try { ok((await api(`/appointments/${b.dataset.id}/status`, { method: "PUT", body: { status: b.dataset.st } })).message); load(); }
    catch (err) { fail(err); }
  });

  if (canBook) {
       function filterOptions(selectId, searchId) {
      const query = val(searchId).trim().toLowerCase();
      const select = document.getElementById(selectId);
      Array.from(select.options).forEach((option, index) => {
        option.hidden = index > 0 && !option.textContent.toLowerCase().includes(query);
        if (option.selected && option.hidden) select.value = "";
      });
    }
    [["patientSelect", "patientSelectSearch"], ["doctorSelect", "doctorSelectSearch"]].forEach(([selectId, searchId]) => {
      document.getElementById(searchId).addEventListener("input", () => filterOptions(selectId, searchId));
    });
    document.getElementById("addApptBtn").addEventListener("click", async () => {
      document.getElementById("apptForm").reset();
      appointment_date.min = todayISO(); appointment_date.value = todayISO();
      openModal("apptModal");
       try {
        await Promise.all([fillPatients("patientSelect"), fillDoctors("doctorSelect")]);
        filterOptions("patientSelect", "patientSelectSearch");
        filterOptions("doctorSelect", "doctorSelectSearch");
      } catch (e) { fail(e); }
    });
    window.saveAppointment = async () => {
      try {
        ok((await api("/appointments", { method: "POST", body: {
          patient_id: val("patientSelect"), doctor_id: val("doctorSelect"),
          appointment_date: val("appointment_date"), appointment_time: val("appointment_time"), reason: val("reason") } })).message);
        closeModal("apptModal"); load();
      } catch (e) { fail(e); }
    };
  }
  ["apptSearch", "dateFilter"].forEach((id) => document.getElementById(id).addEventListener("input", debounce(() => { pager.reset(); render(); })));
  document.getElementById("clearDate").addEventListener("click", () => { dateFilter.value = ""; pager.reset(); render(); });
  drawChips();
  load();
})();
