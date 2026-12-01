const express = require("express");
const router = express.Router();
const { getWallet, addFunds, getTransactions } = require("../controllers/wallet.controller");
const { protect } = require("../middleware/auth.middleware");

router.use(protect);

router.get("/", getWallet);
router.post("/add-funds", addFunds);
router.get("/transactions", getTransactions);

module.exports = router;
