/* =====================================================================
   DDU Health Clinic - shared front-end helpers
   Loaded by every role page. Provides: API client, login guard,
   role based sidebar + top bar, toasts, confirm dialog, modals, pager.
   ===================================================================== */

// Backend API URL

// Production (Vercel/Netlify): Render backend URL

const API = window.location.hostname === "localhost"
  ? "http://localhost:3000/api"
  : "https://clinic-managment-j1rn.onrender.com/api";

const CLINIC_NAME = "DDU Health Clinic";

const ROLE_DIR = {
  Admin: "admin",
  Doctor: "doctor",
  Receptionist: "receptionist",
  Pharmacist: "pharmacist",
  "Lab Technician": "lab-technician",
};

/* ---- which pages each role sees in its sidebar ------------------- */
const PAGES = {
  dashboard: { label: "Dashboard", icon: "dashboard" },
  staff: { label: "Staff Accounts", icon: "manage_accounts" },
  doctors: { label: "Doctors", icon: "medical_services" },
  patients: { label: "Patients", icon: "groups" },
  appointments: { label: "Appointments", icon: "event" },
  "medical-records": { label: "Medical Records", icon: "description" },
  prescriptions: { label: "Prescriptions", icon: "medication" },
  medicines: { label: "Pharmacy Stock", icon: "inventory_2" },
  lab: { label: "Laboratory", icon: "science" },
  referrals: { label: "Referrals", icon: "forward_to_inbox" },
  billing: { label: "Billing & Payments", icon: "payments" },
  profile: { label: "My Account", icon: "account_circle" },
};

const MENUS = {
  Admin: [
    ["Overview", ["dashboard"]],
    ["Administration", ["staff", "doctors"]],
    ["Clinic", ["patients", "appointments", "medical-records", "referrals"]],
    ["Services", ["prescriptions", "lab", "medicines", "billing"]],
  ],
  Doctor: [
    ["Overview", ["dashboard"]],
    ["Consultation", ["appointments", "patients", "medical-records", "prescriptions"]],
    ["Requests", ["lab", "referrals"]],
  ],
  Receptionist: [
    ["Overview", ["dashboard"]],
    ["Front desk", ["patients", "appointments", "doctors", "billing"]],
  ],
  Pharmacist: [
    ["Overview", ["dashboard"]],
    ["Pharmacy", ["prescriptions", "medicines"]],
  ],
  "Lab Technician": [
    ["Overview", ["dashboard"]],
    ["Laboratory", ["lab"]],
  ],
};

/* ---- shared theme toggle ----------------------------------------- */
function applyTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("theme", next);
  const button = document.getElementById("themeToggle");
  if (button) {
    const dark = next === "dark";
    button.setAttribute("aria-pressed", String(dark));
    button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    button.setAttribute("title", dark ? "Switch to light mode" : "Switch to dark mode");
    button.innerHTML = `<span class="material-icons">${dark ? "light_mode" : "dark_mode"}</span>`;
  }
}

applyTheme(localStorage.getItem("theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

/* ---- session ------------------------------------------------------ */
const getToken = () => localStorage.getItem("token");
function getUser() {
  try {
    return JSON.parse(localStorage.getItem("user")) || null;
  } catch {
    return null;
  }
}
function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.location.href = `${rootPath()}login.html`;
}
// ../../ from frontend/<role>/page.html  (or ../ from frontend/page.html)
function rootPath() {
  return "../../";
}
const can = (...roles) => roles.includes((getUser() || {}).role);

/* ---- API client --------------------------------------------------- */
async function api(path, { method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken()}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running on port 3000?");
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    /* empty body */
  }

  if (response.status === 401) {
    toast(data.message || "Session expired", "error");
    setTimeout(logout, 900);
    throw new Error(data.message || "Session expired");
  }
  if (response.status === 403 && /deactivated/i.test(data.message || "")) {
    toast(data.message, "error");
    setTimeout(logout, 900);
    throw new Error(data.message);
  }
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
  return data;
}
const apiList = async (path) => (await api(path)).data || [];

/* ---- formatting --------------------------------------------------- */
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function parseDate(v) {
  if (!v) return null;
  const s = String(v);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : new Date(s);
  return isNaN(d) ? null : d;
}
const fmtDate = (v) => {
  const d = parseDate(v);
  return d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "-";
};
const fmtDateTime = (v) => {
  const d = parseDate(v);
  return d ? `${fmtDate(v)}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : "-";
};
const fmtTime = (t) => (t ? String(t).slice(0, 5) : "-");
const money = (n) => `${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ETB`;
const fullName = (o) => `${o.first_name || ""} ${o.last_name || ""}`.trim();
function age(dob) {
  const d = parseDate(dob);
  if (!d) return "";
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  if (now < new Date(now.getFullYear(), d.getMonth(), d.getDate())) a--;
  return a;
}
const initials = (name) =>
  String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const pad = (n, len = 4) => String(n).padStart(len, "0");

const BADGE = {
  Scheduled: "info", Completed: "success", Cancelled: "danger", "No-show": "warning",
  Pending: "warning", Paid: "success", Sent: "info", Accepted: "brand", Dispensed: "success",
  Active: "success", Inactive: "danger",
  Routine: "", Urgent: "warning", STAT: "danger", Emergency: "danger",
};
const badge = (text, kind) =>
  `<span class="badge ${kind ?? BADGE[text] ?? ""}">${esc(text)}</span>`;

const debounce = (fn, ms = 200) => {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
};
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const val = (id) => (document.getElementById(id) || {}).value ?? "";

/* ---- toast / confirm / modal ------------------------------------- */
function toast(message, type = "info") {
  let box = document.getElementById("toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    box.className = "toasts";
    document.body.appendChild(box);
  }
  const icon = type === "success" ? "check_circle" : type === "error" ? "error" : "info";
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.setAttribute("role", "status");
  el.innerHTML = `<span class="material-icons">${icon}</span><span>${esc(message)}</span>`;
  box.appendChild(el);
  setTimeout(() => el.remove(), type === "error" ? 6000 : 3500);
}
const ok = (m) => toast(m, "success");
const fail = (e) => toast(e && e.message ? e.message : String(e), "error");

function openModal(id) {
  const m = document.getElementById(id);
  if (m) { m.classList.add("open"); const f = m.querySelector("input:not([type=hidden]),select,textarea"); if (f) setTimeout(() => f.focus(), 50); }
}
function closeModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.remove("open");
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") $$(".modal.open").forEach((m) => m.classList.remove("open"));
});
document.addEventListener("mousedown", (e) => {
  if (e.target.classList && e.target.classList.contains("modal")) e.target.classList.remove("open");
});

// Promise based replacement for window.confirm
function confirmBox(message, { title = "Please confirm", confirmText = "Confirm", danger = false } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal open";
    wrap.style.zIndex = 400;
    wrap.innerHTML = `
      <div class="modal-content narrow" role="alertdialog" aria-modal="true">
        <div class="modal-head"><h3>${esc(title)}</h3></div>
        <div class="modal-body"><p style="margin:0">${esc(message)}</p></div>
        <div class="modal-foot">
          <button type="button" class="btn btn-outline" data-r="0">Cancel</button>
          <button type="button" class="btn ${danger ? "btn-danger" : ""}" data-r="1">${esc(confirmText)}</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    const done = (r) => { wrap.remove(); resolve(r); };
    wrap.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-r]");
      if (b) done(b.dataset.r === "1");
      else if (e.target === wrap) done(false);
    });
    wrap.querySelector('[data-r="1"]').focus();
  });
}

// Disable a button while an async action runs
async function withBusy(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); } finally { if (btn) btn.disabled = false; }
}

/* ---- client side pager ------------------------------------------- */
class Pager {
  constructor(containerId, size, onChange) {
    this.el = document.getElementById(containerId);
    this.size = size;
    this.page = 1;
    this.onChange = onChange;
  }
  reset() { this.page = 1; }
  slice(items) {
    const pages = Math.max(Math.ceil(items.length / this.size), 1);
    if (this.page > pages) this.page = pages;
    const start = (this.page - 1) * this.size;
    this.draw(items.length, pages, start);
    return items.slice(start, start + this.size);
  }
  draw(total, pages, start) {
    if (!this.el) return;
    if (total <= this.size) {
      this.el.innerHTML = total ? `<span>${total} record${total === 1 ? "" : "s"}</span>` : "";
      return;
    }
    const btns = [];
    const add = (label, page, extra = "") =>
      btns.push(`<button type="button" data-p="${page}" ${extra}>${label}</button>`);
    add("‹", this.page - 1, this.page === 1 ? "disabled" : "");
    for (let p = 1; p <= pages; p++) {
      if (p === 1 || p === pages || Math.abs(p - this.page) <= 1) add(p, p, p === this.page ? 'class="current"' : "");
      else if (btns[btns.length - 1] !== "<span>…</span>") btns.push("<span>…</span>");
    }
    add("›", this.page + 1, this.page === pages ? "disabled" : "");
    this.el.innerHTML = `<span>Showing ${start + 1}–${Math.min(start + this.size, total)} of ${total}</span><div class="pages">${btns.join("")}</div>`;
    this.el.querySelectorAll("button[data-p]").forEach((b) =>
      b.addEventListener("click", () => { this.page = Number(b.dataset.p); this.onChange(); }),
    );
  }
}

/* ---- page shell: guard + sidebar + top bar ------------------------ */
function currentPage() {
  return (document.body.dataset.page || location.pathname.split("/").pop().replace(".html", ""));
}
function currentDir() {
  const parts = location.pathname.split("/").filter(Boolean);
  return parts[parts.length - 2] || "";
}

function initPage() {
  const user = getUser();
  if (!getToken() || !user) {
    window.location.replace(`${rootPath()}login.html`);
    return false;
  }
  const dir = ROLE_DIR[user.role];
  if (!dir) { logout(); return false; }
  if (currentDir() !== dir) {
    window.location.replace(`../${dir}/dashboard.html`);
    return false;
  }
  if (user.must_change_password && currentPage() !== "profile") {
    window.location.replace("profile.html?force=1");
    return false;
  }
  buildShell(user);
  return true;
}

function buildShell(user) {
  const page = currentPage();
  const groups = MENUS[user.role] || [["Menu", ["dashboard"]]];
  const side = document.getElementById("sidebar");
  const top = document.getElementById("topbar");

  if (side) {
    const items = groups
      .map(([label, keys]) => `
        <div class="menu-label">${esc(label)}</div>
        ${keys.map((k) => {
          const p = PAGES[k];
          const active = k === page || (page === "referral-print" && k === "referrals") || (page === "lab-report" && k === "lab");
          return `<li class="${active ? "active" : ""}"><a href="${k}.html" ${active ? 'aria-current="page"' : ""}>
              <span class="material-icons">${p.icon}</span>${p.label}</a></li>`;
        }).join("")}`)
      .join("");
    side.innerHTML = `
      <a class="brand" href="dashboard.html">
        <img src="../images/images3.png" alt="Dire Dawa University logo" />
        <span><strong>${CLINIC_NAME}</strong><small>${esc(user.role)}</small></span>
      </a>
      <ul class="menu">${items}</ul>
      <div class="sidebar-foot">
        <ul class="menu" style="margin:0 0 6px"><li class="${page === "profile" ? "active" : ""}"><a href="profile.html"><span class="material-icons">account_circle</span>My Account</a></li></ul>
        <button type="button" id="logoutBtn"><span class="material-icons">logout</span>Logout</button>
      </div>`;
    document.getElementById("logoutBtn").addEventListener("click", async () => {
      if (await confirmBox("Do you want to log out?", { title: "Log out", confirmText: "Log out" })) logout();
    });
  }

  if (top) {
    const title = document.body.dataset.title || (PAGES[page] || {}).label || "";
    const dateStr = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    top.innerHTML = `
      <div class="topbar-left">
        <button type="button" class="icon-btn menu-toggle" id="menuToggle" aria-label="Open menu"><span class="material-icons">menu</span></button>
        <div><h1>${esc(title)}</h1><span class="date">${dateStr}</span></div>
      </div>
      <div class="topbar-right">
        <button type="button" class="theme-toggle icon-btn" id="themeToggle" aria-label="Switch theme"></button>
        <a class="profile" href="profile.html" title="My account">
          <span class="avatar">${esc(initials(user.name))}</span>
          <div><strong id="userName">${esc(user.name)}</strong><small>${esc(user.role)}</small></div>
        </a>
      </div>`;
    document.getElementById("menuToggle").addEventListener("click", () => document.body.classList.add("nav-open"));
    document.getElementById("themeToggle").addEventListener("click", () => {
      applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    });
    applyTheme(document.documentElement.dataset.theme);
  }
  const back = document.getElementById("sidebarBackdrop");
  if (back) back.addEventListener("click", () => document.body.classList.remove("nav-open"));

  document.title = `${(document.body.dataset.title || "")} - ${CLINIC_NAME}`;
}

const ready = initPage();

/* ---- small shared loaders for dropdowns ---------------------------- */
async function fillPatients(selectId, placeholder = "Select a patient") {
  const sel = document.getElementById(selectId);
  const list = await apiList("/patients?limit=1000");
  sel.innerHTML = `<option value="">${placeholder}</option>` +
    list.map((p) => `<option value="${p.id}">${esc(fullName(p))} (PT-${pad(p.id)})</option>`).join("");
  return list;
}
async function fillDoctors(selectId, placeholder = "Select a doctor") {
  const sel = document.getElementById(selectId);
  const list = await apiList("/doctors?limit=1000");
  sel.innerHTML = `<option value="">${placeholder}</option>` +
    list.map((d) => `<option value="${d.id}">${esc(d.full_name)}${d.specialization ? " — " + esc(d.specialization) : ""}</option>`).join("");
  return list;
}
