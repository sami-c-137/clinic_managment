if (ready) (() => {
  const isAdmin = can("Admin");
  let refs = [], status = "";
  const pager = new Pager("refPager", 10, render);
  const STATUSES = ["", "Pending", "Sent", "Accepted", "Completed", "Cancelled"];
  if (!isAdmin) document.querySelectorAll(".adminOnly").forEach((e) => e.classList.add("hidden"));

  const chips = document.getElementById("refChips");
  const drawChips = () => (chips.innerHTML = STATUSES.map((s) => `<button type="button" class="chip ${s === status ? "active" : ""}" data-s="${s}">${s || "All"}</button>`).join(""));
  chips.addEventListener("click", (e) => { const b = e.target.closest("[data-s]"); if (b) { status = b.dataset.s; pager.reset(); drawChips(); render(); } });

  const refNo = (r) => `REF-${String(r.referral_date || r.created_at || "").slice(0, 4) || new Date().getFullYear()}-${pad(r.id, 5)}`;

  async function load() {
    try { refs = await apiList("/referrals"); render(); }
    catch (e) { refTable.innerHTML = `<tr><td class="empty-state" colspan="8">${esc(e.message)}</td></tr>`; }
  }
  function render() {
    const q = val("refSearch").trim().toLowerCase();
    const rows = refs.filter((r) => (!status || r.status === status) &&
      (!q || `${fullName(r)} ${r.referred_facility} ${r.doctor_name} ${refNo(r)}`.toLowerCase().includes(q)));
    if (!rows.length) { pager.slice([]); refTable.innerHTML = `<tr><td class="empty-state" colspan="8">No referrals found.</td></tr>`; return; }
    refTable.innerHTML = pager.slice(rows).map((r) => `<tr>
      <td class="nowrap">${refNo(r)}</td><td>${fmtDate(r.referral_date || r.created_at)}</td><td>${esc(fullName(r))}</td><td>${esc(r.doctor_name)}</td>
      <td>${esc(r.referred_facility)}<small>${esc([r.referred_department, r.referred_doctor].filter(Boolean).join(" · "))}</small></td>
      <td>${badge(r.priority || "Routine")}</td>
      <td><select data-st="${r.id}" aria-label="Status" style="width:auto;padding:5px 8px">${STATUSES.slice(1).map((s) => `<option ${s === r.status ? "selected" : ""}>${s}</option>`).join("")}</select></td>
      <td><a class="btn btn-sm" href="referral-print.html?id=${r.id}"><span class="material-icons">print</span>Print</a></td></tr>`).join("");
  }
  refTable.addEventListener("change", async (e) => {
    const s = e.target.closest("select[data-st]"); if (!s) return;
    try { ok((await api(`/referrals/${s.dataset.st}/status`, { method: "PUT", body: { status: s.value } })).message); load(); } catch (err) { fail(err); load(); }
  });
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

  addRefBtn.addEventListener("click", async () => {
    refForm.reset(); referral_date.value = todayISO(); openModal("refModal");
   try {
      await Promise.all([fillPatients("patientSelect"), isAdmin ? fillDoctors("doctorSelect", "Select referring doctor") : null]);
      filterOptions("patientSelect", "patientSelectSearch");
      if (isAdmin) filterOptions("doctorSelect", "doctorSelectSearch");
    } catch (e) { fail(e); }
  });
  window.saveReferral = async () => {
    const body = { patient_id: val("patientSelect"), priority: (document.querySelector('input[name="priority"]:checked') || {}).value };
    if (isAdmin) body.from_doctor_id = val("doctorSelect");
    ["referred_facility", "referred_department", "referred_doctor", "referral_date", "reason", "diagnosis", "clinical_summary", "treatment_given", "notes"].forEach((f) => (body[f] = val(f)));
    if (isAdmin && !body.from_doctor_id) return toast("Select the referring doctor", "error");
    try {
      const r = await api("/referrals", { method: "POST", body });
      ok(r.message); closeModal("refModal");
      if (await confirmBox("Open the printable referral letter now?", { title: "Referral saved", confirmText: "Print letter" })) location.href = `referral-print.html?id=${r.id}`;
      else load();
    } catch (e) { fail(e); }
  };
  document.getElementById("refSearch").addEventListener("input", debounce(() => { pager.reset(); render(); }));
  drawChips(); load();
})();
