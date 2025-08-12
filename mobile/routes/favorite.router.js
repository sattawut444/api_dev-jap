const express = require('express');
const router = express.Router(); // Corrected
const jwt = require("jsonwebtoken");
const favoriteController = require("../controller/favorite.controller");

//JWT Authorization for mobile app (verify token)
function verifyToken(req, res, next) {
    const token = req.headers['authorization']?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    jwt.verify(token, process.env.SECRETKEY, (err, decoded) => {
      if (err) {
        return res.status(403).json({ message: 'Invalid token' });
      }
      req.user = decoded;
      next();
    });
}

//Product detail page
router.get("/get_product/:product_id",verifyToken, favoriteController.getFavorites);
router.post("/add_favorites", verifyToken, favoriteController.addfavorites);
router.delete("/delete_favorites/:product_id", verifyToken, favoriteController.deleteFavorites);
//User page
router.get("/get_user_favorite", verifyToken, favoriteController.getUserFavorites);


module.exports = router;

