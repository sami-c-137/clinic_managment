if (ready) (() => {
  const canEdit = can("Admin", "Receptionist");
  let patients = [];
  const pager = new Pager("patientPager", 10, render);

  async function load() {
    try { patients = await apiList("/patients?limit=1000"); render(); }
    catch (e) { document.getElementById("patientTable").innerHTML = `<tr><td class="empty-state" colspan="7">${esc(e.message)}</td></tr>`; }
  }
  function render() {
    const q = val("patientSearch").trim().toLowerCase();
    const list = patients.filter((p) => !q || `${fullName(p)} ${p.phone || ""} PT-${pad(p.id)} ${p.id}`.toLowerCase().includes(q));
    const body = document.getElementById("patientTable");
    if (!list.length) { pager.slice([]); body.innerHTML = `<tr><td class="empty-state" colspan="7">No patients found.</td></tr>`; return; }
    body.innerHTML = pager.slice(list).map((p) => `<tr>
      <td class="nowrap">PT-${pad(p.id)}</td>
      <td><div class="person"><span class="avatar">${esc(initials(fullName(p)))}</span><div>${esc(fullName(p))}<small>${esc(p.email || "")}</small></div></div></td>
      <td>${esc(p.gender || "-")}${p.date_of_birth ? ` · ${age(p.date_of_birth)} yrs` : ""}</td>
      <td>${esc(p.phone || "-")}</td><td>${p.blood_group ? badge(p.blood_group, "danger") : "-"}</td><td>${esc(p.address || "-")}</td>
      <td>${canEdit ? `<button class="icon-btn" data-edit="${p.id}" title="Edit"><span class="material-icons">edit</span></button>` : ""}</td></tr>`).join("");
  }
  function open(p) {
    document.getElementById("patientForm").reset();
    const today = new Date();
    document.getElementById("date_of_birth").max = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");
    document.getElementById("patientModalTitle").textContent = p ? "Edit patient" : "Register patient";
    patientId.value = p ? p.id : "";
    if (p) ["first_name","last_name","gender","phone","email","address","blood_group","emergency_contact"].forEach((f) => (document.getElementById(f).value = p[f] || ""));
    if (p) date_of_birth.value = p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : "";
    openModal("patientModal");
  }
  window.savePatient = async () => {
    const id = val("patientId");
    const body = {};
    ["first_name","last_name","gender","date_of_birth","phone","email","address","blood_group","emergency_contact"].forEach((f) => (body[f] = val(f)));
    try {
      ok((await api(id ? `/patients/${id}` : "/patients", { method: id ? "PUT" : "POST", body })).message);
      closeModal("patientModal"); load();
    } catch (e) { fail(e); }
  };
  document.getElementById("addPatientBtn").addEventListener("click", () => open(null));
  document.getElementById("patientSearch").addEventListener("input", debounce(() => { pager.reset(); render(); }));
  document.getElementById("patientTable").addEventListener("click", (e) => {
    const b = e.target.closest("[data-edit]"); if (b) open(patients.find((p) => String(p.id) === b.dataset.edit));
  });
  load();
})();
