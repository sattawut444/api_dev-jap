const express = require('express');
const router = express.Router(); // Corrected

const checkserverController = require("../controller/checkserver.controller");

router.get("/", checkserverController.checkstatus);
module.exports = router;