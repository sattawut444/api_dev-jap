const express = require('express');
const router = express.Router(); // Corrected

const productsController = require("../controller/productAiralo.controller");

router.get('/getCountry', productsController.GetCountry);
router.get('/getProductCount', productsController.productCount);
router.get("/getCountry/search/:search?", productsController.GetSearch);
router.get("/getProduct", productsController.GetProduct);
router.get("/getDetail/:id", productsController.GetDetail);
router.get("/getDevices/:brand?", productsController.GetDevices);



module.exports = router;