const express = require("express");
const router = express.Router();
const {
  createPrescription, getPrescriptions, dispensePrescription, cancelPrescription,
} = require("../controllers/prescription.controller");
const { authenticateUser, authorizeRoles } = require("../middleware/auth.middleware");

router.use(authenticateUser);

router.post("/", authorizeRoles("Admin", "Doctor"), createPrescription);
router.get("/", authorizeRoles("Admin", "Doctor", "Pharmacist"), getPrescriptions);
router.put("/:id/dispense", authorizeRoles("Admin", "Pharmacist"), dispensePrescription);
router.put("/:id/cancel", authorizeRoles("Admin", "Doctor"), cancelPrescription);

module.exports = router;
