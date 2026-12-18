const express = require("express");
const router = express.Router();
const { authenticateUser, authorizeRoles } = require("../middleware/auth.middleware");
const { createRecord, getRecords } = require("../controllers/medicalRecord.controller");

router.use(authenticateUser, authorizeRoles("Admin", "Doctor"));

router.post("/", createRecord);
router.get("/", getRecords);

module.exports = router;
