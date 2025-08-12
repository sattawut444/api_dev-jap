const express = require('express');
const router = express.Router();
const translationController = require("../controller/translation.controller");

//Home Page
router.get("/:lang", translationController.index);


module.exports = router;