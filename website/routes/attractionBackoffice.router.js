const express = require('express');
const router = express.Router(); // Corrected
const attractionBackofficeController = require("../controller/attractionBackoffice.controller");

router.post("/scandatastatus", attractionBackofficeController.ScanDataStatus);
router.get("/getordersattraction/:id", attractionBackofficeController.GetOrdersAttraction);

module.exports = router;