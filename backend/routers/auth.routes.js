const express = require("express");
const router = express.Router();
const { authenticateUser } = require("../middleware/auth.middleware");
const {
  register,
  login,
  me,
  updateProfile,
  changePassword,
} = require("../controllers/auth.controller");

router.post("/register", register); // only works while the users table is empty
router.post("/login", login);

router.get("/me", authenticateUser, me);
router.put("/profile", authenticateUser, updateProfile);
router.put("/password", authenticateUser, changePassword);

module.exports = router;
