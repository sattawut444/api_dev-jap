// trip.route.js
const express = require('express');
const router = express.Router();
const tripController = require('../controller/trip.controller');
const jwt = require("jsonwebtoken");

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

//Chat session flow
router.post("/chat", verifyToken, tripController.chat);
router.post("/chat/message", verifyToken, tripController.chatMessage);
router.post("/chat/bot/message", verifyToken, tripController.botMessage);
router.get('/chat/user', verifyToken, tripController.chatUser);
router.get("/chat/room/:session_id", verifyToken, tripController.chatRoom);
router.get("/chat/current-room", verifyToken, tripController.currentChatroom);

router.delete("/chat/room/:session_id", verifyToken, tripController.deleteChatRoom);
router.put("/chat/room/:session_id", verifyToken, tripController.updateChatRoom);

router.get("/itinerary/:id", verifyToken, tripController.itineraryID);
router.put("/itinerary", verifyToken, tripController.updateItinerary);
router.post("/itinerary/download-pdf", verifyToken, tripController.itineraryDownloadPDF);

router.post("/itinerary/save", verifyToken, tripController.saveTrip);

router.get("/detail_iitineraries_user", verifyToken, tripController.detailItinerariesUser);
router.get("/overview", verifyToken, tripController.overview);
router.get("/orders", verifyToken, tripController.orders);
router.get("/order-detail/:invoice", verifyToken, tripController.orderDetail);
router.delete("/cancel-order/:invoice", tripController.cancelOrder);

//อันนี้หลังจาก part สุดท้าย
router.get("/detail/:id", tripController.tripDetail);
router.post("/like-trip", verifyToken, tripController.likeTrip);

router.get("/all-cities", tripController.allCities);
router.get("/all-categories", tripController.allCategories);
router.get("/all-locations", tripController.allLocations);
router.post("/save-itinerary-from-filter", tripController.saveItineraryFromFilter);
router.get("/recommeded-trips", tripController.recommendedTrips);
router.get("/favorite-trips", verifyToken, tripController.favoriteTrips);



module.exports = router;
