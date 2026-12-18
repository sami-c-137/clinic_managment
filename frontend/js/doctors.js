if (ready) (() => {
  const admin = can("Admin");
  let doctors = [];
  const pager = new Pager("doctorPager", 10, render);
  if (!admin) document.querySelectorAll(".adminOnly").forEach((e) => e.classList.add("hidden"));

  async function load() {
    try { doctors = await apiList("/doctors?limit=1000"); render(); }
    catch (e) { document.getElementById("doctorTable").innerHTML = `<tr><td class="empty-state" colspan="6">${esc(e.message)}</td></tr>`; }
  }
  function render() {
    const q = val("doctorSearch").trim().toLowerCase();
    const list = doctors.filter((d) => !q || `${d.full_name} ${d.specialization}`.toLowerCase().includes(q));
    const body = document.getElementById("doctorTable");
    if (!list.length) { pager.slice([]); body.innerHTML = `<tr><td class="empty-state" colspan="6">No doctors found.</td></tr>`; return; }
    body.innerHTML = pager.slice(list).map((d) => `<tr>
      <td><div class="person"><span class="avatar">${esc(initials(d.full_name))}</span><div>${esc(d.full_name)}<small>${esc(d.email || "")}</small></div></div></td>
      <td>${esc(d.specialization)}</td><td>${esc(d.phone || "-")}</td><td>${money(d.consultation_fee)}</td>
      <td>${esc(d.available_days || "-")}<small>${esc(d.available_time || "")}</small></td>
      <td>${admin ? `<div class="row-actions"><button class="icon-btn" data-edit="${d.id}" title="Edit"><span class="material-icons">edit</span></button>
        <button class="icon-btn danger" data-del="${d.id}" title="Delete"><span class="material-icons">delete</span></button></div>` : ""}</td></tr>`).join("");
  }
  const byId = (id) => doctors.find((d) => Number(d.id) === Number(id));

  function open(d) {
    document.getElementById("doctorForm").reset();
    document.getElementById("doctorModalTitle").textContent = d ? "Edit doctor" : "Add doctor";
    document.getElementById("doctorId").value = d ? d.id : "";
    if (d) {
      d_name.value = d.full_name; d_spec.value = d.specialization; d_phone.value = d.phone || ""; d_email.value = d.email || "";
      d_fee.value = d.consultation_fee || 0; d_days.value = d.available_days || ""; d_time.value = d.available_time || "";
    }
    openModal("doctorModal");
  }
  window.saveDoctor = async () => {
    const id = val("doctorId");
    const body = { full_name: val("d_name"), specialization: val("d_spec"), phone: val("d_phone"), email: val("d_email"),
      consultation_fee: val("d_fee"), available_days: val("d_days"), available_time: val("d_time") };
    try {
      ok((await api(id ? `/doctors/${id}` : "/doctors", { method: id ? "PUT" : "POST", body })).message);
      closeModal("doctorModal"); load();
    } catch (e) { fail(e); }
  };
  document.getElementById("addDoctorBtn").addEventListener("click", () => open(null));
  document.getElementById("doctorSearch").addEventListener("input", debounce(() => { pager.reset(); render(); }));
  document.getElementById("doctorTable").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.edit) open(byId(b.dataset.edit));
    if (b.dataset.del) {
      const d = byId(b.dataset.del);
      if (!(await confirmBox(`Delete ${d.full_name}?`, { title: "Delete doctor", confirmText: "Delete", danger: true }))) return;
      try { ok((await api(`/doctors/${d.id}`, { method: "DELETE" })).message); load(); } catch (err) { fail(err); }
    }
  });
  load();
})();
