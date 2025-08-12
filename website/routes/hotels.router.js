const express = require('express');
const router = express.Router(); // Corrected

const hotelsController = require("../controller/hotels.controller");

router.get("/list", hotelsController.GetHotelsList);
router.get("/room/:id", hotelsController.GetHotelsRooms);
router.get("/detail/:id", hotelsController.GetHotelDetail);
router.post("/hotel-stock", hotelsController.GetStockForHotel);
module.exports = router;