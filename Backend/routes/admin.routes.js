const express = require("express");
const router = express.Router();
const { getDashboard, getAllUsers } = require("../controllers/admin.controller");
const { protect, isAdmin } = require("../middleware/auth.middleware");

router.use(protect, isAdmin);

router.get("/dashboard", getDashboard);
router.get("/users", getAllUsers);

module.exports = router;
