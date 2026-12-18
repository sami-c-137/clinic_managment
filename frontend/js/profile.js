if (ready) (async () => {
  const user = getUser();
  if (new URLSearchParams(location.search).get("force") || user.must_change_password) forceNote.classList.remove("hidden");

  async function load() {
    try {
      const { data: u } = await api("/auth/me");
      p_name.value = u.name; p_email.value = u.email; p_phone.value = u.phone || ""; p_role.value = u.role;
      p_last.value = u.last_login ? fmtDateTime(u.last_login) : "This is your first login";
    } catch (e) { fail(e); }
  }
  window.saveProfile = async () => {
    try {
      const r = await api("/auth/profile", { method: "PUT", body: { full_name: val("p_name"), phone: val("p_phone") } });
      const u = getUser(); u.name = r.name; u.phone = val("p_phone"); localStorage.setItem("user", JSON.stringify(u));
      document.getElementById("userName").textContent = r.name;
      ok(r.message);
    } catch (e) { fail(e); }
  };
  const draw = () => {
    const pw = val("nw"); let s = 0;
    if (pw.length >= 8) s++; if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++; if (/\d/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw)) s++;
    strengthBar.style.width = `${s * 25}%`; strengthBar.style.background = ["#b91c1c", "#b91c1c", "#d97706", "#65a30d", "#15803d"][s];
  };
  nw.addEventListener("input", draw);
  window.changePassword = async () => {
    if (val("nw") !== val("nw2")) return toast("The new passwords do not match", "error");
    try {
      ok((await api("/auth/password", { method: "PUT", body: { current_password: val("cur"), new_password: val("nw") } })).message);
      const u = getUser(); u.must_change_password = false; localStorage.setItem("user", JSON.stringify(u));
      passForm.reset(); draw();
      if (!forceNote.classList.contains("hidden")) setTimeout(() => (location.href = "dashboard.html"), 900);
    } catch (e) { fail(e); }
  };
  load();
})();
