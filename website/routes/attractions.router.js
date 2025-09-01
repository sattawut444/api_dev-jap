const express = require('express');
const router = express.Router(); // Corrected
const attractionsController = require('../controller/attractions.controller');
router.get('/', attractionsController.getAttractions);
module.exports = router;