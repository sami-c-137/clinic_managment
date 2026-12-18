const express = require("express");
const router = express.Router();
const { authenticateUser, authorizeRoles } = require("../middleware/auth.middleware");
const {
  createAppointment, getAppointments, updateAppointmentStatus,
} = require("../controllers/appointment.controller");

router.use(authenticateUser);

router.get("/", authorizeRoles("Admin", "Doctor", "Receptionist"), getAppointments);
router.post("/", authorizeRoles("Admin", "Receptionist"), createAppointment);
router.put("/:id/status", authorizeRoles("Admin", "Doctor", "Receptionist"), updateAppointmentStatus);

module.exports = router;
