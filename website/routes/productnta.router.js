const express = require('express');
const router = express.Router(); // Corrected

const productsntaController = require("../controller/productnta.controller");

router.get("/", productsntaController.getProducs);

module.exports = router;