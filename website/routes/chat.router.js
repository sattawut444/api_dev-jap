const express = require('express');
const router = express.Router(); // Corrected

const chatController = require("../controller/chart.controller");
router.get("/products", chatController.Products);
router.get("/packagechat", chatController.PackageChat);



module.exports = router;
