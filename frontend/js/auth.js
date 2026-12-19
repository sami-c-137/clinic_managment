// Login page logic. API base is defined here (common.js is only for signed-in pages).
// API base URL.
//  - On your own computer / local network: the backend on port 3000.
//  - Deployed (Vercel): "/api", which vercel.json forwards to the Render backend.
//  - Set window.API_URL before this script to point somewhere else.
const API =
  https://clinic-managment-j1rn.onrender.com/api/auth/login
  (/^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname) || !location.protocol.startsWith("http")
    ? `${location.protocol.startsWith("http") ? location.protocol : "http:"}//${location.hostname || "localhost"}:3000/api`
    : "/api");

const ROLE_HOME = {
  Admin: "frontend/admin/dashboard.html",
  Doctor: "frontend/doctor/dashboard.html",
  Receptionist: "frontend/receptionist/dashboard.html",
  Pharmacist: "frontend/pharmacist/dashboard.html",
  "Lab Technician": "frontend/lab-technician/dashboard.html",
};

// Already signed in? Go straight to your own dashboard.
(function redirectIfSignedIn() {
  try {
    const user = JSON.parse(localStorage.getItem("user"));
    if (localStorage.getItem("token") && user && ROLE_HOME[user.role] && !location.search.includes("logout")) {
      window.location.replace(ROLE_HOME[user.role]);
    }
  } catch { /* ignore */ }
})();

function togglePassword() {
  const input = document.getElementById("password");
  const icon = document.querySelector(".toggle-pass .material-symbols-outlined");
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  icon.textContent = show ? "visibility_off" : "visibility";
}

async function login() {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const message = document.getElementById("message");
  const button = document.querySelector("#loginForm button[type=submit]");

  message.textContent = "";
  button.disabled = true;
  button.textContent = "Signing in…";

  try {
    const response = await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await response.json();

    if (!response.ok) {
      message.textContent = data.message || "Login failed";
      return;
    }

    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));

    const home = ROLE_HOME[data.user.role];
    if (!home) {
      message.textContent = "Your account has no valid role. Contact the administrator.";
      return;
    }
    window.location.href = home;
  } catch {
    message.textContent = "Cannot reach the server. Make sure the backend is running.";
  } finally {
    button.disabled = false;
    button.textContent = "Login";
  }
}
