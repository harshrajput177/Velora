const express = require("express");
const router = express.Router();
const {
  getWallet,
  addFunds,
  getTransactions,
  getSubscription,
  activateSubscription
} = require("../controllers/wallet.controller");
const { protect } = require("../middleware/auth.middleware");

router.use(protect);

router.get("/", getWallet);
router.post("/add-funds", addFunds);
router.get("/transactions", getTransactions);
router.get("/subscription", getSubscription);
router.post("/subscription", activateSubscription);

module.exports = router;
