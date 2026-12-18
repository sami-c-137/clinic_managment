const express = require("express");
const router = express.Router();
const { authenticateUser, authorizeRoles } = require("../middleware/auth.middleware");
const {
  getDoctors, createDoctor, updateDoctor, deleteDoctor, searchDoctors,
} = require("../controllers/doctor.controller");

router.use(authenticateUser);

router.get("/", authorizeRoles("Admin", "Doctor", "Receptionist"), getDoctors);
router.get("/search", authorizeRoles("Admin", "Doctor", "Receptionist"), searchDoctors);
router.post("/", authorizeRoles("Admin"), createDoctor);
router.put("/:id", authorizeRoles("Admin"), updateDoctor);
router.delete("/:id", authorizeRoles("Admin"), deleteDoctor);

module.exports = router;
