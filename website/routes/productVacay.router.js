const express = require('express');
const router = express.Router(); // Corrected

const productsController = require("../controller/productVacay.controller");

//ใช้ทั้ง Vacay แลพ Airalo
router.get("/categories", productsController.GetCategories);

router.get("/getProduct", productsController.GetProduct);
router.get("/getDetail/:id", productsController.GetDetail);
router.get("/orderDetail", productsController.OrderDetail);
router.post("/orderCreate", productsController.OrderCreate);

module.exports = router; 