if (ready) (() => {
  let meds = [];
  const pager = new Pager("medPager", 10, render);
  const soon = () => { const d = new Date(); d.setDate(d.getDate() + 30); return d; };
  const isLow = (m) => Number(m.quantity) <= Number(m.reorder_level || 0);
  const isExpiring = (m) => m.expiry_date && parseDate(m.expiry_date) <= soon();

  async function load() {
    try { meds = await apiList("/medicines"); cards(); render(); }
    catch (e) { medTable.innerHTML = `<tr><td class="empty-state" colspan="6">${esc(e.message)}</td></tr>`; }
  }
  function cards() {
    const c = (l, v, i, cls = "") => `<div class="card ${cls}"><div><h3>${l}</h3><p class="value">${v}</p></div><span class="material-icons stat-icon">${i}</span></div>`;
    const low = meds.filter(isLow).length, exp = meds.filter(isExpiring).length;
    medCards.innerHTML = c("Medicines", meds.length, "medication") + c("Low stock", low, "inventory_2", low ? "danger" : "ok") +
      c("Expiring ≤ 30 days", exp, "event_busy", exp ? "warn" : "ok") + c("Stock value", money(meds.reduce((s, m) => s + m.quantity * m.price, 0)), "payments");
  }
  function render() {
    const q = val("medSearch").trim().toLowerCase(), f = val("stockFilter");
    const rows = meds.filter((m) => (!q || `${m.name} ${m.category || ""}`.toLowerCase().includes(q)) &&
      (!f || (f === "low" && isLow(m)) || (f === "expiring" && isExpiring(m))));
    if (!rows.length) { pager.slice([]); medTable.innerHTML = `<tr><td class="empty-state" colspan="6">No medicines found.</td></tr>`; return; }
    medTable.innerHTML = pager.slice(rows).map((m) => `<tr>
      <td>${esc(m.name)}<small>${esc(m.description || "")}</small></td><td>${esc(m.category || "-")}</td>
      <td>${badge(`${m.quantity}${m.unit ? " " + m.unit : ""}`, isLow(m) ? "danger" : "success")}${isLow(m) ? `<small>Reorder at ${m.reorder_level}</small>` : ""}</td>
      <td>${money(m.price)}</td><td>${m.expiry_date ? `${fmtDate(m.expiry_date)}${isExpiring(m) ? ' <span class="badge warning">soon</span>' : ""}` : "-"}</td>
      <td><div class="row-actions">
        <button class="btn btn-sm btn-outline" data-stock="${m.id}">+ Stock</button>
        <button class="icon-btn" data-edit="${m.id}" title="Edit"><span class="material-icons">edit</span></button>
        <button class="icon-btn danger" data-del="${m.id}" title="Delete"><span class="material-icons">delete</span></button></div></td></tr>`).join("");
  }
  const byId = (id) => meds.find((m) => String(m.id) === String(id));
  function open(m) {
    medicineForm.reset();
    medicineModalTitle.textContent = m ? "Edit medicine" : "Add medicine";
    medId.value = m ? m.id : "";
    if (m) { m_name.value = m.name; m_category.value = m.category || ""; m_unit.value = m.unit || ""; m_qty.value = m.quantity; m_price.value = m.price;
      m_reorder.value = m.reorder_level; m_expiry.value = m.expiry_date ? String(m.expiry_date).slice(0, 10) : ""; m_desc.value = m.description || ""; }
    openModal("medicineModal");
  }
  window.saveMedicine = async () => {
    const id = val("medId");
    const body = { name: val("m_name"), category: val("m_category"), unit: val("m_unit"), quantity: val("m_qty"), price: val("m_price"),
      reorder_level: val("m_reorder"), expiry_date: val("m_expiry"), description: val("m_desc") };
    try { ok((await api(id ? `/medicines/${id}` : "/medicines", { method: id ? "PUT" : "POST", body })).message); closeModal("medicineModal"); load(); }
    catch (e) { fail(e); }
  };
  let stockId = null;
  window.addStock = async () => {
    try { ok((await api(`/medicines/${stockId}/stock`, { method: "PATCH", body: { amount: val("stockAmount") } })).message); closeModal("stockModal"); load(); }
    catch (e) { fail(e); }
  };
  addMedicineBtn.addEventListener("click", () => open(null));
  medTable.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.edit) open(byId(b.dataset.edit));
    if (b.dataset.stock) { stockId = b.dataset.stock; stockWho.textContent = byId(stockId).name; stockAmount.value = ""; openModal("stockModal"); }
    if (b.dataset.del) {
      const m = byId(b.dataset.del);
      if (!(await confirmBox(`Delete ${m.name} from the inventory?`, { title: "Delete medicine", confirmText: "Delete", danger: true }))) return;
      try { ok((await api(`/medicines/${m.id}`, { method: "DELETE" })).message); load(); } catch (err) { fail(err); }
    }
  });
  ["medSearch", "stockFilter"].forEach((id) => document.getElementById(id).addEventListener("input", debounce(() => { pager.reset(); render(); })));
  load();
})();
