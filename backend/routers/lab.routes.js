const express = require("express");
const router = express.Router();
const {
  createLabTest, getLabTests, getLabTestTypes, getTestParameters,
  saveLabResults, updateLabResult, cancelLabTest, getLabReport,
} = require("../controllers/lab.controller");
const { authenticateUser, authorizeRoles } = require("../middleware/auth.middleware");

router.use(authenticateUser);

const viewers = ["Admin", "Doctor", "Lab Technician"];

router.post("/", authorizeRoles("Admin", "Doctor"), createLabTest);
router.get("/", authorizeRoles(...viewers), getLabTests);
router.get("/types", authorizeRoles(...viewers), getLabTestTypes);
router.get("/parameters/:testId", authorizeRoles(...viewers), getTestParameters);
router.post("/results", authorizeRoles("Admin", "Lab Technician"), saveLabResults);
router.get("/report/:id", authorizeRoles(...viewers), getLabReport);
router.put("/:id/cancel", authorizeRoles("Admin", "Doctor"), cancelLabTest);
router.put("/:id", authorizeRoles("Admin", "Lab Technician"), updateLabResult);

module.exports = router;
