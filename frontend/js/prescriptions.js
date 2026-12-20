if (ready) (() => {
  const user = getUser();
  const canWrite = can("Admin", "Doctor");
  const canDispense = can("Admin", "Pharmacist");
  let list = [], status = "", meds = [], cart = [];
  const pager = new Pager("rxPager", 10, render);
  const STATUSES = ["", "Pending", "Dispensed", "Cancelled"];

  if (!canWrite) document.querySelectorAll(".writeOnly").forEach((e) => e.classList.add("hidden"));
  if (user.role === "Pharmacist") { rxSub.textContent = "Dispense prescriptions. Stock is reduced automatically."; status = "Pending"; }

  const chips = document.getElementById("rxChips");
  const drawChips = () => (chips.innerHTML = STATUSES.map((s) => `<button type="button" class="chip ${s === status ? "active" : ""}" data-s="${s}">${s || "All"}</button>`).join(""));
  chips.addEventListener("click", (e) => { const b = e.target.closest("[data-s]"); if (b) { status = b.dataset.s; pager.reset(); drawChips(); render(); } });

  async function load() {
    try { list = await apiList("/prescriptions"); render(); }
    catch (e) { rxTable.innerHTML = `<tr><td class="empty-state" colspan="7">${esc(e.message)}</td></tr>`; }
  }
  function render() {
    const q = val("rxSearch").trim().toLowerCase();
    const rows = list.filter((p) => (!status || p.status === status) &&
      (!q || `${fullName(p)} ${p.doctor_name} ${p.items.map((i) => i.medicine_name).join(" ")}`.toLowerCase().includes(q)));
    if (!rows.length) { pager.slice([]); rxTable.innerHTML = `<tr><td class="empty-state" colspan="7">No prescriptions found.</td></tr>`; return; }
    rxTable.innerHTML = pager.slice(rows).map((p) => `<tr>
      <td class="nowrap">RX-${pad(p.id)}</td><td>${fmtDate(p.created_at)}</td>
      <td>${esc(fullName(p))}<small>${esc(p.diagnosis || "")}</small></td><td>${esc(p.doctor_name)}</td>
      <td>${p.items.length ? `<ul class="rx-items">${p.items.map((i) => `<li>${esc(i.medicine_name || "?")} ×${i.quantity} — ${esc([i.dosage, i.frequency, i.duration].filter(Boolean).join(", "))}${canDispense && p.status === "Pending" && i.stock < i.quantity ? ' <span class="badge danger">low stock</span>' : ""}</li>`).join("")}</ul>` : '<span class="muted">No items</span>'}</td>
      <td>${badge(p.status)}</td>
      <td><div class="row-actions">
        ${canDispense && p.status === "Pending" && p.items.length ? `<button class="btn btn-sm btn-success" data-disp="${p.id}">Dispense</button>` : ""}
        ${canWrite && p.status === "Pending" ? `<button class="btn btn-sm btn-outline" data-cancel="${p.id}">Cancel</button>` : ""}</div></td></tr>`).join("");
  }
  rxTable.addEventListener("click", async (e) => {
    const d = e.target.closest("[data-disp]"), c = e.target.closest("[data-cancel]");
    try {
      if (d) {
        if (!(await confirmBox("Hand these medicines to the patient and reduce stock?", { title: "Dispense prescription", confirmText: "Dispense" }))) return;
        ok((await api(`/prescriptions/${d.dataset.disp}/dispense`, { method: "PUT" })).message); load();
      }
      if (c) {
        if (!(await confirmBox("Cancel this prescription?", { confirmText: "Cancel it", danger: true }))) return;
        ok((await api(`/prescriptions/${c.dataset.cancel}/cancel`, { method: "PUT" })).message); load();
      }
    } catch (err) { fail(err); }
  });

  /* ---- new prescription (doctor / admin) ---- */
  const drawCart = () => (medicineList.innerHTML = cart.map((m, i) => `<li><span><strong>${esc(m.name)}</strong> ×${m.quantity} — ${esc([m.dosage, m.frequency, m.duration].filter(Boolean).join(", "))}</span>
    <button type="button" class="icon-btn danger" data-rm="${i}" aria-label="Remove"><span class="material-icons">close</span></button></li>`).join(""));
   function filterOptions(selectId, searchId) {
    const query = val(searchId).trim().toLowerCase();
    const select = document.getElementById(selectId);
    Array.from(select.options).forEach((option, index) => {
      option.hidden = index > 0 && !option.textContent.toLowerCase().includes(query);
      if (option.selected && option.hidden) select.value = "";
    });
  }
  [["recordSelect", "recordSelectSearch"], ["medicineSelect", "medicineSelectSearch"]].forEach(([selectId, searchId]) => {
    document.getElementById(searchId).addEventListener("input", () => filterOptions(selectId, searchId));
  });
  async function openNew(recordId) {
    cart = []; drawCart();
    document.getElementById("recordSelectSearch").value = "";
    document.getElementById("medicineSelectSearch").value = "";
    ["dosage", "frequency", "duration", "instructions"].forEach((f) => (document.getElementById(f).value = ""));
    rxQty.value = 1;
    openModal("rxModal");
    try {
      const [recs, m] = await Promise.all([apiList("/medical-records"), apiList("/medicines")]);
      meds = m;
      recordSelect.innerHTML = `<option value="">Select medical record</option>` +
        recs.map((r) => `<option value="${r.id}">MR-${pad(r.id)} — ${esc(fullName(r))} — ${esc(r.diagnosis)}</option>`).join("");
      medicineSelect.innerHTML = `<option value="">Select medicine</option>` +
        m.map((x) => `<option value="${x.id}" ${x.quantity <= 0 ? "disabled" : ""}>${esc(x.name)} (${x.quantity} in stock)</option>`).join("");
      if (recordId) recordSelect.value = recordId;
    } catch (e) { fail(e); }
  }
  addMedBtn.addEventListener("click", () => {
    const m = meds.find((x) => String(x.id) === medicineSelect.value);
    if (!m) return toast("Select a medicine first", "error");
    cart.push({ medicine_id: m.id, name: m.name, dosage: val("dosage"), frequency: val("frequency"), duration: val("duration"),
      instructions: val("instructions"), quantity: Math.max(parseInt(val("rxQty"), 10) || 1, 1) });
    drawCart();
    ["dosage", "frequency", "duration", "instructions"].forEach((f) => (document.getElementById(f).value = ""));
    medicineSelect.value = ""; rxQty.value = 1;
  });
  medicineList.addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (b) { cart.splice(Number(b.dataset.rm), 1); drawCart(); } });
  saveRxBtn.addEventListener("click", () => {
    if (!val("recordSelect")) return toast("Select a medical record", "error");
    if (!cart.length) return toast("Add at least one medicine", "error");
    withBusy(saveRxBtn, async () => {
      try {
        ok((await api("/prescriptions", { method: "POST", body: { medical_record_id: val("recordSelect"), medicines: cart } })).message);
        closeModal("rxModal"); load();
      } catch (e) { fail(e); }
    });
  });
  addRxBtn.addEventListener("click", () => openNew());
  document.getElementById("rxSearch").addEventListener("input", debounce(() => { pager.reset(); render(); }));

  drawChips();
  load();
  const pre = new URLSearchParams(location.search).get("record");
  if (pre && canWrite) openNew(pre);
})();
