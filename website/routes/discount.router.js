const express = require('express');
const router = express.Router();
const discountController = require("../controller/discount.controller");

router.get("/", discountController.index);

module.exports = router;