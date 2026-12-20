if (ready) (() => {
  let invoices = [], status = "", payId = null;
  const pager = new Pager("invPager", 10, render);
  const STATUSES = ["", "Pending", "Paid", "Cancelled"];
  const chips = document.getElementById("invChips");
  const drawChips = () => (chips.innerHTML = STATUSES.map((s) => `<button type="button" class="chip ${s === status ? "active" : ""}" data-s="${s}">${s || "All"}</button>`).join(""));
  chips.addEventListener("click", (e) => { const b = e.target.closest("[data-s]"); if (b) { status = b.dataset.s; pager.reset(); drawChips(); render(); } });

  async function load() {
    try { invoices = await apiList("/invoices"); cards(); render(); }
    catch (e) { invTable.innerHTML = `<tr><td class="empty-state" colspan="7">${esc(e.message)}</td></tr>`; }
  }
  function cards() {
    const sum = (s) => invoices.filter((i) => i.status === s).reduce((t, i) => t + Number(i.total_amount), 0);
    const c = (l, v, i, cls = "", sub = "") => `<div class="card ${cls}"><div><h3>${l}</h3><p class="value">${v}</p>${sub ? `<span class="sub">${sub}</span>` : ""}</div><span class="material-icons stat-icon">${i}</span></div>`;
    billCards.innerHTML = c("Collected", money(sum("Paid")), "payments", "ok") +
      c("Waiting for payment", money(sum("Pending")), "hourglass_top", "warn", `${invoices.filter((i) => i.status === "Pending").length} invoices`) +
      c("Invoices", invoices.length, "receipt_long");
  }
  function render() {
    const q = val("invSearch").trim().toLowerCase();
    const rows = invoices.filter((i) => (!status || i.status === status) && (!q || `${fullName(i)} INV-${pad(i.id)}`.toLowerCase().includes(q)));
    if (!rows.length) { pager.slice([]); invTable.innerHTML = `<tr><td class="empty-state" colspan="7">No invoices found.</td></tr>`; return; }
    invTable.innerHTML = pager.slice(rows).map((i) => `<tr>
      <td>INV-${pad(i.id)}</td><td>${fmtDate(i.created_at)}</td><td>${esc(fullName(i))}</td>
      <td><strong>${money(i.total_amount)}</strong><small>Consult ${money(i.consultation_fee)} · Lab ${money(i.lab_fee)} · Meds ${money(i.medicine_fee)}${Number(i.other_fee) ? ` · Other ${money(i.other_fee)}` : ""}</small></td>
      <td>${badge(i.status)}</td><td>${esc(i.payment_method || "-")}${i.paid_at ? `<small>${fmtDateTime(i.paid_at)}</small>` : ""}</td>
      <td>${i.status === "Pending" ? `<div class="row-actions"><button class="btn btn-sm btn-success" data-pay="${i.id}">Record payment</button>
        <button class="btn btn-sm btn-outline" data-cancel="${i.id}">Cancel</button></div>` : ""}</td></tr>`).join("");
  }
  const total = () => ["consultation_fee", "lab_fee", "medicine_fee", "other_fee"].reduce((s, f) => s + (Number(val(f)) || 0), 0);
  ["consultation_fee", "lab_fee", "medicine_fee", "other_fee"].forEach((f) => document.getElementById(f).addEventListener("input", () => (invTotal.textContent = money(total()))));
   function filterPatients() {
    const query = val("patientSelectSearch").trim().toLowerCase();
    const select = document.getElementById("patientSelect");
    Array.from(select.options).forEach((option, index) => {
      option.hidden = index > 0 && !option.textContent.toLowerCase().includes(query);
      if (option.selected && option.hidden) select.value = "";
    });
  }
  document.getElementById("patientSelectSearch").addEventListener("input", filterPatients);
  addInvoiceBtn.addEventListener("click", async () => {
    invForm.reset(); invTotal.textContent = money(0); openModal("invModal");
    try { await fillPatients("patientSelect"); filterPatients(); } catch (e) { fail(e); }
  });
  window.saveInvoice = async () => {
    try {
      const body = { patient_id: val("patientSelect") };
      ["consultation_fee", "lab_fee", "medicine_fee", "other_fee"].forEach((f) => (body[f] = val(f)));
      ok((await api("/invoices", { method: "POST", body })).message); closeModal("invModal"); load();
    } catch (e) { fail(e); }
  };
  window.savePayment = async () => {
    try { ok((await api(`/invoices/${payId}`, { method: "PUT", body: { status: "Paid", payment_method: val("payMethod") } })).message); closeModal("payModal"); load(); }
    catch (e) { fail(e); }
  };
  invTable.addEventListener("click", async (e) => {
    const p = e.target.closest("[data-pay]"), c = e.target.closest("[data-cancel]");
    if (p) { payId = p.dataset.pay; const i = invoices.find((x) => String(x.id) === payId); payWho.textContent = `INV-${pad(i.id)} · ${fullName(i)} · ${money(i.total_amount)}`; openModal("payModal"); }
    if (c && (await confirmBox("Cancel this invoice?", { confirmText: "Cancel invoice", danger: true }))) {
      try { ok((await api(`/invoices/${c.dataset.cancel}`, { method: "PUT", body: { status: "Cancelled" } })).message); load(); } catch (err) { fail(err); }
    }
  });
  document.getElementById("invSearch").addEventListener("input", debounce(() => { pager.reset(); render(); }));
  drawChips(); load();
})();
