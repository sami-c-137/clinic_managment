require("dotenv").config();
const express = require("express");
const cors = require("cors");

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is not set. Refusing to start without it.");
  process.exit(1);
}

require("./config/db");

const authRoutes = require("./routers/auth.routes");
const { authenticateUser } = require("./middleware/auth.middleware");
const doctorRoutes = require("./routers/doctor.routes");
const patientRoutes = require("./routers/patient.routes");
const appointmentRoutes = require("./routers/appointment.routes");
const medicalRecordRoutes = require("./routers/medicalRecord.routes");
const medicineRoutes = require("./routers/medicine.routes");
const prescriptionRoutes = require("./routers/prescription.routes");
const labRoutes = require("./routers/lab.routes");
const invoiceRoutes = require("./routers/invoice.routes");
const dashboardRoutes = require("./routers/dashboard.routes");
const referralRoutes = require("./routers/referral.routes");
const userRoutes = require("./routers/user.routes");

const app = express();
app.set("trust proxy", 1); // Render sits behind a proxy

// FRONTEND_URL = your Vercel URL(s), comma separated. Leave empty only for local development.
const allowed = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((s) => s.trim().replace(/\/$/, ""))
  .filter(Boolean);
if (allowed.length === 0) console.warn("FRONTEND_URL is not set: CORS is open to every origin.");

app.use(
  cors({
    origin: allowed.length ? allowed : true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(express.json({ limit: "1mb" }));

// Health checks (used by Render)
app.get("/health", (req, res) => res.json({ status: "ok" }));
app.get("/api/health", (req, res) => res.json({ message: "Clinic Management API Running" }));

app.use("/api/auth", authRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/patients", patientRoutes);
app.use("/api/medical-records", medicalRecordRoutes);
app.use("/api/medicines", medicineRoutes);
app.use("/api/prescriptions", prescriptionRoutes);
app.use("/api/lab-tests", labRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/referrals", referralRoutes);
app.use("/api/users", userRoutes);
app.get("/api/test", authenticateUser, (req, res) => {
  res.json({ message: "You are authorized", user: req.user });
});

// Unknown API route -> JSON 404
app.use("/api", (req, res) => res.status(404).json({ message: "API route not found" }));

// Any error thrown inside a controller -> JSON 500 instead of an HTML page
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: err.message || "Server error" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => console.log(`Server running on port ${PORT}`));
