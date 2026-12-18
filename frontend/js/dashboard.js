// Role based dashboard: one script, a different layout for every role.
if (ready) (async () => {
  const user = getUser();
  const root = document.getElementById("dash");

  const card = (label, value, icon, cls = "", sub = "") => `
    <div class="card ${cls}"><div><h3>${label}</h3><p class="value">${value}</p>${sub ? `<span class="sub">${sub}</span>` : ""}</div>
    <span class="material-icons stat-icon">${icon}</span></div>`;

  const panel = (title, link, linkText, inner) => `
    <section class="panel"><div class="panel-head"><h2>${title}</h2>
    ${link ? `<a class="panel-link" href="${link}">${linkText}<span class="material-icons">arrow_forward</span></a>` : ""}</div>
    <div class="table-wrap">${inner}</div></section>`;

  const tbl = (heads, rows, empty) => `<table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.length ? rows.join("") : `<tr><td class="empty-state" colspan="${heads.length}">${empty}</td></tr>`}</tbody></table>`;

  try {
    const { stats: s, lists: l } = await api("/dashboard");
    let html = `<div class="alert"><span class="material-icons">waving_hand</span><span>Welcome back, <strong>${esc(user.name)}</strong>.</span></div>`;

    if (user.role === "Admin") {
      html += `<section class="cards">
        ${card("Patients", s.patients, "groups")}
        ${card("Doctors", s.doctors, "medical_services")}
        ${card("Appointments today", s.todayAppointments, "event", "", `${s.appointments} in total`)}
        ${card("Revenue (paid)", money(s.revenue), "payments", "ok")}
        ${card("Pending payments", s.pendingPayments, "hourglass_top", "warn")}
        ${card("Active staff", s.activeStaff, "badge", "", `${s.inactiveStaff} inactive`)}
        ${card("Lab orders pending", s.pendingLab, "science", "warn")}
        ${card("Low-stock medicines", s.lowStock, "inventory_2", s.lowStock ? "danger" : "")}
      </section>
      <div class="dashboard-grid">
        ${panel("Recent payments", "billing.html", "Billing", tbl(["Patient", "Amount", "Status"],
          l.payments.map((p) => `<tr><td>${esc(fullName(p))}</td><td>${money(p.total_amount)}</td><td>${badge(p.status)}</td></tr>`), "No invoices yet."))}
        ${panel("Staff accounts", "staff.html", "Manage staff", tbl(["Name", "Role", "Status"],
          l.staff.map((u) => `<tr><td>${esc(u.full_name)}</td><td><span class="role-badge">${esc(u.role)}</span></td><td>${badge(u.status)}</td></tr>`), "No staff."))}
      </div>
      ${panel("Recent referrals", "referrals.html", "All referrals", tbl(["Patient", "Doctor", "Facility", "Status"],
        l.referrals.map((r) => `<tr><td>${esc(fullName(r))}</td><td>${esc(r.doctor_name)}</td><td>${esc(r.referred_facility)}</td><td>${badge(r.status)}</td></tr>`), "No referrals yet."))}`;
    }

    if (user.role === "Doctor") {
      html += `<section class="cards">
        ${card("Today's appointments", s.todayAppointments, "event")}
        ${card("Upcoming", s.upcoming, "event_upcoming")}
        ${card("My patients", s.myPatients, "groups")}
        ${card("Lab orders pending", s.pendingLab, "science", "warn")}
        ${card("Results ready (7 days)", s.readyLab, "task_alt", "ok")}
        ${card("Referrals made", s.referrals, "forward_to_inbox")}
      </section>
      <div class="dashboard-grid">
        ${panel("Today's schedule", "appointments.html", "All appointments", tbl(["Time", "Patient", "Reason", "Status"],
          l.today.map((a) => `<tr><td>${fmtTime(a.appointment_time)}</td><td>${esc(fullName(a))}</td><td>${esc(a.reason || "-")}</td><td>${badge(a.status)}</td></tr>`), "No appointments today."))}
        ${panel("Latest lab results", "lab.html", "Laboratory", tbl(["Patient", "Test", "Done", ""],
          l.labResults.map((r) => `<tr><td>${esc(fullName(r))}</td><td>${esc(r.test_name)}</td><td>${fmtDate(r.completed_at)}</td><td><a href="lab-report.html?id=${r.id}">View</a></td></tr>`), "No completed results yet."))}
      </div>`;
      if (!user.doctor_id) html = `<div class="alert danger"><span class="material-icons">warning</span><span>Your account is not linked to a doctor profile yet. Ask the administrator to link it.</span></div>` + html;
    }

    if (user.role === "Receptionist") {
      html += `<section class="cards">
        ${card("Appointments today", s.todayAppointments, "event", "", `${s.scheduledToday} still scheduled`)}
        ${card("Registered patients", s.patients, "groups")}
        ${card("Pending invoices", s.pendingPayments, "hourglass_top", "warn")}
        ${card("Collected today", money(s.collectedToday), "payments", "ok")}
      </section>
      <div class="dashboard-grid">
        ${panel("Today's appointments", "appointments.html", "Manage", tbl(["Time", "Patient", "Doctor", "Status"],
          l.today.map((a) => `<tr><td>${fmtTime(a.appointment_time)}</td><td>${esc(fullName(a))}</td><td>${esc(a.doctor_name)}</td><td>${badge(a.status)}</td></tr>`), "No appointments today."))}
        ${panel("Unpaid invoices", "billing.html", "Billing", tbl(["Patient", "Amount"],
          l.invoices.map((i) => `<tr><td>${esc(fullName(i))}</td><td>${money(i.total_amount)}</td></tr>`), "Nothing to collect."))}
      </div>`;
    }

    if (user.role === "Pharmacist") {
      html += `<section class="cards">
        ${card("Prescriptions to dispense", s.pendingPrescriptions, "medication", "warn")}
        ${card("Dispensed today", s.dispensedToday, "task_alt", "ok")}
        ${card("Low-stock medicines", s.lowStock, "inventory_2", s.lowStock ? "danger" : "")}
        ${card("Expiring in 30 days", s.expiringSoon, "event_busy", s.expiringSoon ? "danger" : "")}
      </section>
      <div class="dashboard-grid">
        ${panel("Waiting for dispensing", "prescriptions.html", "Open queue", tbl(["No.", "Patient", "Doctor"],
          l.pending.map((p) => `<tr><td>RX-${pad(p.id)}</td><td>${esc(fullName(p))}</td><td>${esc(p.doctor_name)}</td></tr>`), "The queue is empty."))}
        ${panel("Low stock", "medicines.html", "Inventory", tbl(["Medicine", "In stock", "Reorder at"],
          l.lowStock.map((m) => `<tr><td>${esc(m.name)}</td><td>${badge(m.quantity, "danger")}</td><td>${m.reorder_level}</td></tr>`), "Stock levels are healthy."))}
      </div>`;
    }

    if (user.role === "Lab Technician") {
      html += `<section class="cards">
        ${card("Pending orders", s.pending, "pending_actions", "warn")}
        ${card("Urgent / STAT", s.urgent, "priority_high", s.urgent ? "danger" : "")}
        ${card("Completed today", s.completedToday, "task_alt", "ok")}
        ${card("Completed in total", s.completedTotal, "science")}
      </section>
      ${panel("Work queue (most urgent first)", "lab.html", "Open laboratory", tbl(["Order", "Patient", "Test", "Priority", "Requested by"],
        l.queue.map((q) => `<tr><td>#${q.id}</td><td>${esc(fullName(q))}</td><td>${esc(q.test_name)}</td><td>${badge(q.priority)}</td><td>${esc(q.doctor_name)}</td></tr>`), "No pending lab orders."))}`;
    }

    root.innerHTML = html;
  } catch (e) {
    root.innerHTML = `<div class="alert danger"><span class="material-icons">error</span><span>${esc(e.message)}</span></div>`;
  }
})();
