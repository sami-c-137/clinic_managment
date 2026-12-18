const express = require("express");
const router = express.Router();
const { authenticateUser, authorizeRoles } = require("../middleware/auth.middleware");
const {
  createUser,
  getUsers,
  updateUser,
  setStatus,
  resetPassword,
  deleteUser,
} = require("../controllers/user.controller");

// Everything here is Admin only
router.use(authenticateUser, authorizeRoles("Admin"));

router.get("/", getUsers);
router.post("/", createUser);
router.put("/:id", updateUser);
router.patch("/:id/status", setStatus);
router.post("/:id/reset-password", resetPassword);
router.delete("/:id", deleteUser);

module.exports = router;
