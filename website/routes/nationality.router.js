const express = require('express');
const router = express.Router(); // Corrected

const nationalityController = require("../controller/nationality.controller");

router.get("/", nationalityController.getAll);

module.exports = router;