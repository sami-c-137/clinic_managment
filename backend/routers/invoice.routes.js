const express = require("express");
const router = express.Router();
const { authenticateUser, authorizeRoles } = require("../middleware/auth.middleware");
const { createInvoice, getInvoices, updatePayment } = require("../controllers/invoice.controller");

router.use(authenticateUser, authorizeRoles("Admin", "Receptionist"));

router.post("/", createInvoice);
router.get("/", getInvoices);
router.put("/:id", updatePayment);

module.exports = router;
