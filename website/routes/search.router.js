const express = require('express');
const router = express.Router(); // Corrected

const searchController = require("../controller/search.controller");

router.get("/get_search", searchController.getSearch);
router.post("/upload_search_history", searchController.uploadSearchHistory);
router.delete("/delete_search_history", searchController.deleteSearchHistory);
router.post("/product", searchController.product);
router.post("/orderhistory", searchController.orderHistory);
router.post("/airport",searchController.airport);
router.post("/favorite_product",searchController.favoriteProduct);
router.post("/review", searchController.review);

module.exports = router;