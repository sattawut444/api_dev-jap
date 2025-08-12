const express = require('express');
const router = express.Router();
const comboController = require("../controller/combo.controller")

router.get("/tags/:product_params", comboController.getGroupComboList);
router.post("/groupProduct", comboController.getComboPlans);
router.get("/tagsReveiw/:product_params", comboController.getGroupComboListReveiw);
router.post("/groupProductReveiw", comboController.getComboPlansReveiw);
router.post('/checkForCombo',comboController.checkForProductInCombo);
module.exports = router;