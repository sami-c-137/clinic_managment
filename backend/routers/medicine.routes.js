const express = require("express");
const router = express.Router();
const { authenticateUser, authorizeRoles } = require("../middleware/auth.middleware");
const {
  createMedicine, getMedicines, updateMedicine, addStock, deleteMedicine,
} = require("../controllers/medicine.controller");

router.use(authenticateUser);

router.get("/", authorizeRoles("Admin", "Doctor", "Pharmacist"), getMedicines);
router.post("/", authorizeRoles("Admin", "Pharmacist"), createMedicine);
router.put("/:id", authorizeRoles("Admin", "Pharmacist"), updateMedicine);
router.patch("/:id/stock", authorizeRoles("Admin", "Pharmacist"), addStock);
router.delete("/:id", authorizeRoles("Admin", "Pharmacist"), deleteMedicine);

module.exports = router;
