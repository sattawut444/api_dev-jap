const express = require('express');
const router = express.Router(); // Corrected
const jwt = require("jsonwebtoken");
const searchController = require("../controller/search.controller");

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

router.post("/favorite_product", verifyToken, searchController.favoriteProduct);


module.exports = router;

