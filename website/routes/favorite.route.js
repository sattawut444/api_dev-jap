const express = require('express');
const router = express.Router();
const favoriteController = require("../controller/favorites.controller")


router.get("/:id", favoriteController.getFavorites);
router.post("/add_favorites", favoriteController.addfavorites);
router.delete("/delete_favorites", favoriteController.deleteFavorites);
router.get("/get_user_favorite/:user_id", favoriteController.getUserFavorites);
router.get("/get_user_favorite_count/:user_id", favoriteController.getUserFavoritesCount);

module.exports = router;