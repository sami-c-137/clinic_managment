const express = require("express");
const router = express.Router();
const { authenticateUser, authorizeRoles } = require("../middleware/auth.middleware");
const {
  createReferral, getReferrals, getReferral, updateReferralStatus,
} = require("../controllers/referral.controller");

router.use(authenticateUser, authorizeRoles("Admin", "Doctor"));

router.post("/", createReferral);
router.get("/", getReferrals);
router.get("/:id", getReferral);
router.put("/:id/status", updateReferralStatus);

module.exports = router;
