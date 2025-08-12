const express = require('express');
const router = express.Router(); // Corrected

const addressController = require("../controller/address.controller");

router.get("/country", addressController.country);
router.get("/province", addressController.province);
router.get("/amphur/:id", addressController.amphur);
router.get("/district/:id", addressController.district);
router.get("/prefix", addressController.prefix);

router.get("/name/country/:id", addressController.nameCountry)
router.get("/name/province/:id", addressController.nameProvince)
router.get("/name/amphur/:id", addressController.nameAmphur)
router.get("/name/district/:id", addressController.nameDistrict);
router.get("/name/prefix/:id", addressController.namePrefix);

module.exports = router;