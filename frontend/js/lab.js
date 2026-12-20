// Laboratory: selectable multi-test order form + parameter driven result forms.
// Admin and Doctor order tests, Lab Technician (and Admin) enter results, all can print the report.
if (ready) (() => {
  const user = getUser();
  const canOrder = can("Admin", "Doctor");
  const canResult = can("Admin", "Lab Technician");
  const isAdmin = can("Admin");
  let orders = [], types = [], status = user.role === "Lab Technician" ? "Pending" : "";
  let currentOrder = null, params = [];
  const pager = new Pager("labPager", 10, render);
  const STATUSES = ["", "Pending", "Completed", "Cancelled"];

  if (!canOrder) document.querySelectorAll(".orderOnly").forEach((e) => e.classList.add("hidden"));
  if (!isAdmin) document.querySelectorAll(".adminOnly").forEach((e) => e.classList.add("hidden"));
  labSub.textContent = canResult && !canOrder ? "Work through the queue, enter results and print reports." :
    "Order tests, follow their progress and print reports.";

  const chips = document.getElementById("labChips");
  const drawChips = () => (chips.innerHTML = STATUSES.map((s) => `<button type="button" class="chip ${s === status ? "active" : ""}" data-s="${s}">${s || "All"}</button>`).join(""));
  chips.addEventListener("click", (e) => { const b = e.target.closest("[data-s]"); if (b) { status = b.dataset.s; pager.reset(); drawChips(); render(); } });

  /* ---------------- list ---------------- */
  async function load() {
    try { orders = await apiList("/lab-tests"); cards(); render(); }
    catch (e) { labTable.innerHTML = `<tr><td class="empty-state" colspan="9">${esc(e.message)}</td></tr>`; }
  }
  function cards() {
    const pend = orders.filter((o) => o.status === "Pending");
    const c = (l, v, i, cls = "") => `<div class="card ${cls}"><div><h3>${l}</h3><p class="value">${v}</p></div><span class="material-icons stat-icon">${i}</span></div>`;
    labCards.innerHTML = c("Pending", pend.length, "pending_actions", pend.length ? "warn" : "") +
      c("Urgent / STAT", pend.filter((o) => o.priority !== "Routine").length, "priority_high", pend.some((o) => o.priority !== "Routine") ? "danger" : "") +
      c("Completed", orders.filter((o) => o.status === "Completed").length, "task_alt", "ok") + c("All orders", orders.length, "science");
  }
  function render() {
    const q = val("labSearch").trim().toLowerCase();
    const rows = orders.filter((o) => (!status || o.status === status) && (!q || `${fullName(o)} ${o.test_name} ${o.doctor_name}`.toLowerCase().includes(q)));
    if (!rows.length) { pager.slice([]); labTable.innerHTML = `<tr><td class="empty-state" colspan="9">No lab orders found.</td></tr>`; return; }
    labTable.innerHTML = pager.slice(rows).map((o) => {
      const typeId = o.resolved_test_type_id || o.test_type_id;
      const result = o.status === "Completed"
        ? (o.abnormal_count ? `<span class="badge danger">${o.abnormal_count} abnormal</span>` : '<span class="badge success">Normal</span>')
        : '<span class="muted">—</span>';
      return `<tr>
        <td class="nowrap">#${o.id}</td><td>${fmtDate(o.created_at)}</td><td>${esc(fullName(o))}</td>
        <td>${esc(o.test_name)}${o.category ? `<small>${esc(o.category)}</small>` : ""}</td>
        <td>${badge(o.priority || "Routine")}</td><td>${esc(o.doctor_name)}</td><td>${badge(o.status)}</td><td>${result}</td>
        <td><div class="row-actions">
          ${canResult && o.status === "Pending" ? (typeId ? `<button class="btn btn-sm" data-enter="${o.id}">Enter results</button>` : `<span class="badge warning">No test type</span>`) : ""}
          ${o.status === "Completed" ? `<a class="btn btn-sm btn-outline" href="lab-report.html?id=${o.id}"><span class="material-icons">print</span>Report</a>` : ""}
          ${canResult && o.status === "Completed" ? `<button class="btn btn-sm btn-ghost" data-enter="${o.id}">Edit</button>` : ""}
          ${canOrder && o.status === "Pending" ? `<button class="btn btn-sm btn-ghost" data-cancel="${o.id}">Cancel</button>` : ""}
        </div></td></tr>`;
    }).join("");
  }
  labTable.addEventListener("click", async (e) => {
    const en = e.target.closest("[data-enter]"), ca = e.target.closest("[data-cancel]");
    if (en) openResults(orders.find((o) => String(o.id) === en.dataset.enter));
    if (ca && (await confirmBox("Cancel this lab order?", { confirmText: "Cancel order", danger: true }))) {
      try { ok((await api(`/lab-tests/${ca.dataset.cancel}/cancel`, { method: "PUT" })).message); load(); } catch (err) { fail(err); }
    }
  });
  document.getElementById("labSearch").addEventListener("input", debounce(() => { pager.reset(); render(); }));

  /* ---------------- ORDER FORM (tick boxes) ---------------- */
  const selected = () => [...document.querySelectorAll("#testGroups input:checked")].map((i) => Number(i.value));
  const updateCount = () => { const n = selected().length; selCount.textContent = `${n} test${n === 1 ? "" : "s"} selected`; };

  function drawTests() {
    const groups = {};
    types.forEach((t) => (groups[t.category || "Other"] = groups[t.category || "Other"] || []).push(t));
    testGroups.innerHTML = Object.keys(groups).sort().map((g) => `<div class="test-group"><h4>${esc(g)}</h4><div class="check-grid">
      ${groups[g].map((t) => `<label class="check-card" data-name="${esc((t.name + " " + g).toLowerCase())}">
        <input type="checkbox" value="${t.id}" /><span><span class="t">${esc(t.name)}</span>
        <small>${esc(t.specimen || "")}${Number(t.price) ? ` · ${money(t.price)}` : ""}${t.parameter_count ? "" : " · no result fields"}</small></span></label>`).join("")}
      </div></div>`).join("") || '<p class="empty-state">No test types are configured yet. Run 003_seed_lab_catalog.sql.</p>';
    updateCount();
  }
  testGroups.addEventListener("change", updateCount);
  clearTests.addEventListener("click", () => { testGroups.querySelectorAll("input").forEach((i) => (i.checked = false)); updateCount(); });
  testSearch.addEventListener("input", () => {
    const q = testSearch.value.trim().toLowerCase();
    testGroups.querySelectorAll(".check-card").forEach((c) => c.classList.toggle("hidden", !!q && !c.dataset.name.includes(q)));
    testGroups.querySelectorAll(".test-group").forEach((g) => g.classList.toggle("hidden", !g.querySelector(".check-card:not(.hidden)")));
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
  addLabBtn.addEventListener("click", async () => {
    labForm.reset(); testSearch.value = ""; openModal("labModal");
    try {
      const jobs = [fillPatients("patientSelect"), apiList("/lab-tests/types").then((t) => { types = t; drawTests(); })];
      if (isAdmin) jobs.push(fillDoctors("doctorSelect", "Select requesting doctor"));
      await Promise.all(jobs);
      filterOptions("patientSelect", "patientSelectSearch");
      if (isAdmin) filterOptions("doctorSelect", "doctorSelectSearch");
    } catch (e) { fail(e); }
  });
  window.saveLabOrder = async () => {
    const ids = selected();
    if (!val("patientSelect")) return toast("Select a patient", "error");
    if (!ids.length) return toast("Tick at least one test", "error");
    if (isAdmin && !val("doctorSelect")) return toast("Select the requesting doctor", "error");
    await withBusy(saveLabBtn, async () => {
      try {
        const body = { patient_id: val("patientSelect"), test_type_ids: ids, clinical_notes: val("clinical_notes"),
          priority: (document.querySelector('input[name="labPriority"]:checked') || {}).value };
        if (isAdmin) body.doctor_id = val("doctorSelect");
        ok((await api("/lab-tests", { method: "POST", body })).message);
        closeModal("labModal"); load();
      } catch (e) { fail(e); }
    });
  };

  /* ---------------- RESULT FORM ---------------- */
  function flagFor(p, v) {
    v = String(v ?? "").trim();
    if (v === "") return "";
    if (p.input_type === "number") {
      const n = Number(v); if (Number.isNaN(n)) return "";
      if (p.ref_min !== null && p.ref_min !== undefined && n < Number(p.ref_min)) return "Low";
      if (p.ref_max !== null && p.ref_max !== undefined && n > Number(p.ref_max)) return "High";
      return p.ref_min !== null || p.ref_max !== null ? "Normal" : "";
    }
    if (p.input_type === "radio" || p.input_type === "select") {
      const list = String(p.abnormal_values || (p.input_type === "radio" ? "Abnormal" : "")).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
      return list.length ? (list.includes(v.toLowerCase()) ? "Abnormal" : "Normal") : "";
    }
    return "";
  }
  function input(p, existing) {
    const v = existing ?? "";
    const base = `data-id="${p.id}" class="labInput"`;
    if (p.input_type === "number") return `<input type="number" step="any" ${base} value="${esc(v)}" aria-label="${esc(p.parameter_name)}" />`;
    if (p.input_type === "select") {
      const opts = String(p.options || "").split(",").map((s) => s.trim()).filter(Boolean);
      return `<select ${base} aria-label="${esc(p.parameter_name)}"><option value="">Select…</option>${opts.map((o) => `<option ${o === v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    }
    if (p.input_type === "radio") {
      return `<div class="seg">${["Normal", "Abnormal"].map((o) => `<label><input type="radio" name="r${p.id}" ${base} value="${o}" ${o === v ? "checked" : ""} />${o}</label>`).join("")}</div>`;
    }
    return `<input type="text" ${base} value="${esc(v)}" aria-label="${esc(p.parameter_name)}" />`;
  }
  function refresh(row) {
    const p = params.find((x) => String(x.id) === row.dataset.pid);
    const el = row.querySelector(".labInput:checked") || row.querySelector(".labInput:not([type=radio])");
    const f = el ? flagFor(p, el.value) : "";
    row.querySelector(".result-flag").innerHTML = f ? `<span class="flag-${f}">${f}</span>` : "";
    const field = row.querySelector("input:not([type=radio]),select");
    if (field) field.classList.toggle("val-abnormal", ["High", "Low", "Abnormal"].includes(f));
  }

  async function openResults(order) {
    currentOrder = order;
    const typeId = order.resolved_test_type_id || order.test_type_id;
    resultHead.innerHTML = `<div><strong>${esc(order.test_name)}</strong> · Order #${order.id} · ${badge(order.priority || "Routine")}</div>
      <div>Patient: <strong>${esc(fullName(order))}</strong> · Requested by ${esc(order.doctor_name)}</div>
      ${order.clinical_notes ? `<div class="muted">Clinical notes: ${esc(order.clinical_notes)}</div>` : ""}`;
    resultBody.innerHTML = `<tr><td colspan="5" class="empty-state">Loading result fields…</td></tr>`;
    openModal("resultModal");
    try {
      params = await apiList(`/lab-tests/parameters/${typeId}`);
      let existing = {};
      if (order.status === "Completed") {
        (await apiList(`/lab-tests/report/${order.id}`).catch(() => [])).forEach((r) => r.parameter_name && (existing[r.parameter_name] = r.value));
      }
      if (!params.length) { resultBody.innerHTML = `<tr><td colspan="5" class="empty-state">No result fields are configured for this test.</td></tr>`; return; }
      resultBody.innerHTML = params.map((p) => `<tr data-pid="${p.id}">
        <td><strong>${esc(p.parameter_name)}</strong></td><td>${input(p, existing[p.parameter_name])}</td>
        <td>${esc(p.unit || "")}</td><td>${esc(p.reference_range || "")}</td><td class="result-flag"></td></tr>`).join("");
      resultBody.querySelectorAll("tr").forEach(refresh);
    } catch (e) { resultBody.innerHTML = `<tr><td colspan="5" class="empty-state">${esc(e.message)}</td></tr>`; }
  }
  resultBody.addEventListener("input", (e) => { const r = e.target.closest("tr"); if (r) refresh(r); });
  resultBody.addEventListener("change", (e) => { const r = e.target.closest("tr"); if (r) refresh(r); });

  saveResultBtn.addEventListener("click", () => {
    const results = [];
    resultBody.querySelectorAll("tr[data-pid]").forEach((row) => {
      const el = row.querySelector(".labInput:checked") || row.querySelector(".labInput:not([type=radio])");
      if (el && String(el.value).trim() !== "") results.push({ parameter_id: row.dataset.pid, value: el.value });
    });
    if (!results.length) return toast("Enter at least one result", "error");
    withBusy(saveResultBtn, async () => {
      try {
        ok((await api("/lab-tests/results", { method: "POST", body: { lab_test_id: currentOrder.id, results } })).message);
        closeModal("resultModal"); load();
        if (await confirmBox("Open the printable report now?", { title: "Results saved", confirmText: "Open report" })) location.href = `lab-report.html?id=${currentOrder.id}`;
      } catch (e) { fail(e); }
    });
  });

  drawChips();
  load();
})();
