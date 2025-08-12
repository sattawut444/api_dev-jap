const express = require('express');
const router = express.Router(); // Corrected

const productsPackageControler = require('../controller/productsPackage.controler')
router.get(`/get_package/:slug`,productsPackageControler.getPackageForId)
router.get(`/get_packageALL`,productsPackageControler.getPackageForALL)


module.exports = router; 