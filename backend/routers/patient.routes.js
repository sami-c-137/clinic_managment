const express = require("express");
const router = express.Router();
const { authenticateUser, authorizeRoles } = require("../middleware/auth.middleware");
const {
  createPatient,
  getPatients,
  getPatient,
  updatePatient,
} = require("../controllers/patient.controller");

router.use(authenticateUser);

router.get("/", authorizeRoles("Admin", "Doctor", "Receptionist"), getPatients);
router.get("/:id", authorizeRoles("Admin", "Doctor", "Receptionist"), getPatient);
router.post("/", authorizeRoles("Admin", "Doctor", "Receptionist"), createPatient);
router.put("/:id", authorizeRoles("Admin", "Receptionist"), updatePatient);

module.exports = router;
