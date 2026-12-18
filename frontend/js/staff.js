// Admin: full staff / user account management
if (ready) (() => {
  let users = [];
  const me = getUser();
  const pager = new Pager("staffPager", 10, render);

  const strength = (pw) => {
    let s = 0;
    if (pw.length >= 8) s++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
    if (/\d/.test(pw)) s++;
    if (/[^A-Za-z0-9]/.test(pw)) s++;
    return s;
  };
  const drawStrength = () => {
    const s = strength(val("password"));
    const bar = document.getElementById("strengthBar");
    bar.style.width = `${s * 25}%`;
    bar.style.background = ["#b91c1c", "#b91c1c", "#d97706", "#65a30d", "#15803d"][s];
  };
  async function load() {
    try {
      users = await apiList("/users");
      cards();
      render();
    } catch (e) {
      document.getElementById("staffTable").innerHTML = `<tr><td class="empty-state" colspan="7">${esc(e.message)}</td></tr>`;
    }
  }

  function cards() {
    const active = users.filter((u) => u.status === "Active").length;
    const byRole = (r) => users.filter((u) => u.role === r).length;
    const c = (l, v, i, cls = "") => `<div class="card ${cls}"><div><h3>${l}</h3><p class="value">${v}</p></div><span class="material-icons stat-icon">${i}</span></div>`;
    document.getElementById("staffCards").innerHTML =
      c("Total accounts", users.length, "groups") + c("Active", active, "verified_user", "ok") +
      c("Inactive", users.length - active, "block", users.length - active ? "warn" : "") +
      c("Doctors", byRole("Doctor"), "medical_services") + c("Admins", byRole("Admin"), "admin_panel_settings");
  }

  function filtered() {
    const q = val("staffSearch").trim().toLowerCase();
    const role = val("roleFilter"), status = val("statusFilter");
    return users.filter((u) =>
      (!role || u.role === role) && (!status || u.status === status) &&
      (!q || [u.full_name, u.email, u.phone].some((v) => String(v || "").toLowerCase().includes(q))));
  }

  function render() {
    const body = document.getElementById("staffTable");
    const list = filtered();
    if (!list.length) {
      pager.slice([]);
      body.innerHTML = `<tr><td class="empty-state" colspan="7">No staff accounts match the filters.</td></tr>`;
      return;
    }
    body.innerHTML = pager.slice(list).map((u) => {
      const self = Number(u.id) === Number(me.id);
      return `<tr>
        <td><div class="person"><span class="avatar">${esc(initials(u.full_name))}</span><div>${esc(u.full_name)}${self ? ' <span class="badge brand">You</span>' : ""}<small>${esc(u.email)}</small></div></div></td>
        <td><span class="role-badge">${esc(u.role)}</span></td>
        <td>${esc(u.phone || "-")}</td>
        <td><label class="switch" title="${u.status === "Active" ? "Deactivate" : "Activate"} account">
          <input type="checkbox" data-status="${u.id}" ${u.status === "Active" ? "checked" : ""} ${self ? "disabled" : ""} />
          <span class="slider"></span></label> <small style="display:inline">${esc(u.status)}</small></td>
        <td>${u.last_login ? fmtDateTime(u.last_login) : '<span class="muted">Never</span>'}</td>
        <td>${fmtDate(u.created_at)}</td>
        <td><div class="row-actions">
          <button class="icon-btn" title="Edit" data-edit="${u.id}"><span class="material-icons">edit</span></button>
          <button class="icon-btn" title="Reset password" data-reset="${u.id}"><span class="material-icons">lock_reset</span></button>
          <button class="icon-btn danger" title="Delete" data-del="${u.id}" ${self ? "disabled" : ""}><span class="material-icons">delete</span></button>
        </div></td></tr>`;
    }).join("");
  }

  const byId = (id) => users.find((u) => Number(u.id) === Number(id));

  function openStaff(user) {
    document.getElementById("staffForm").reset();
    const editing = !!user;
    document.getElementById("staffModalTitle").textContent = editing ? "Edit staff account" : "Add staff account";
    document.getElementById("staffId").value = editing ? user.id : "";
    document.getElementById("passWrap").classList.toggle("hidden", editing);
    document.getElementById("mustWrap").classList.toggle("hidden", editing);
    document.getElementById("password").required = !editing;
    if (editing) {
      document.getElementById("full_name").value = user.full_name;
      document.getElementById("email").value = user.email;
      document.getElementById("phone").value = user.phone || "";
      document.getElementById("role").value = user.role;
    } else {
      document.getElementById("password").value = "";
      drawStrength();
    }
    toggleSpec();
    openModal("staffModal");
  }
  const toggleSpec = () => {
    const isDoc = val("role") === "Doctor" && !val("staffId");
    document.getElementById("specWrap").classList.toggle("hidden", !isDoc);
  };

  window.saveStaff = async () => {
    const id = val("staffId");
    const body = {
      full_name: val("full_name").trim(), email: val("email").trim(), phone: val("phone").trim(),
      role: val("role"), specialization: val("specialization").trim(),
    };
    if (!id) { body.password = val("password"); body.must_change_password = document.getElementById("must_change").checked; }
    await withBusy(document.getElementById("saveStaffBtn"), async () => {
      try {
        const r = id ? await api(`/users/${id}`, { method: "PUT", body }) : await api("/users", { method: "POST", body });
        ok(r.message);
        closeModal("staffModal");
        await load();
      } catch (e) { fail(e); }
    });
  };

  let resetId = null;
  window.resetPassword = async () => {
    try {
      const r = await api(`/users/${resetId}/reset-password`, {
        method: "POST", body: { password: val("newPass"), must_change_password: document.getElementById("resetForce").checked },
      });
      ok(r.message);
      closeModal("resetModal");
    } catch (e) { fail(e); }
  };

  document.getElementById("addStaffBtn").addEventListener("click", () => openStaff(null));
  document.getElementById("role").addEventListener("change", toggleSpec);
  document.getElementById("password").addEventListener("input", drawStrength);
  ["staffSearch", "roleFilter", "statusFilter"].forEach((id) =>
    document.getElementById(id).addEventListener("input", debounce(() => { pager.reset(); render(); }, 150)));

  document.getElementById("staffTable").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.edit) openStaff(byId(b.dataset.edit));
    if (b.dataset.reset) {
      const u = byId(b.dataset.reset);
      resetId = u.id;
      document.getElementById("resetWho").textContent = `Set a new password for ${u.full_name} (${u.email}).`;
      document.getElementById("newPass").value = "";
      openModal("resetModal");
    }
    if (b.dataset.del) {
      const u = byId(b.dataset.del);
      if (!(await confirmBox(`Delete the account for ${u.full_name}? This cannot be undone. Consider deactivating instead.`, { title: "Delete account", confirmText: "Delete", danger: true }))) return;
      try { ok((await api(`/users/${u.id}`, { method: "DELETE" })).message); await load(); } catch (err) { fail(err); }
    }
  });
  document.getElementById("staffTable").addEventListener("change", async (e) => {
    const t = e.target.closest("input[data-status]");
    if (!t) return;
    const u = byId(t.dataset.status);
    const status = t.checked ? "Active" : "Inactive";
    if (status === "Inactive" && !(await confirmBox(`Deactivate ${u.full_name}? They will be signed out and unable to log in.`, { title: "Deactivate account", confirmText: "Deactivate", danger: true }))) {
      t.checked = true; return;
    }
    try { ok((await api(`/users/${u.id}/status`, { method: "PATCH", body: { status } })).message); await load(); }
    catch (err) { fail(err); await load(); }
  });

  load();
})();
