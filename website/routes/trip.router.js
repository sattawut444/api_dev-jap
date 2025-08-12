// trip.route.js
const express = require('express');
const router = express.Router();
const tripController = require('../controller/trip.controller');

router.post("/chat", tripController.chat);
router.post("/chat/message", tripController.chatMessage);
router.post("/chat/bot/message", tripController.botMessage);
router.get('/chat/user', tripController.chatUser);
router.get("/chat/room/:session_id", tripController.chatRoom);

router.delete("/chat/room/:session_id", tripController.deleteChatRoom);
router.put("/chat/room/:session_id", tripController.updateChatRoom);

router.delete("/chat/room/:session_id", tripController.deleteChatRoom);
router.get("/chat/current-room", tripController.currentChatroom);

router.post("/save-itinerary-from-line", tripController.saveItineraryFromLine);
router.get("/itinerary/:id", tripController.itineraryID);
router.put("/itinerary", tripController.updateItinerary);
router.post("/itinerary/download-pdf", tripController.itineraryDownloadPDF);
router.get("/itinerary/view-pdf/:id", tripController.itineraryViewPDF);
router.get("/detial_iitineraries_user",tripController.detialItinerariesUser);
router.get("/overview",tripController.overview);
router.post("/itinerary/save", tripController.saveTrip);

router.get("/overview", tripController.overview);
router.get("/orders", tripController.orders);
router.get("/order-detail/:invoice", tripController.orderDetail);
router.delete("/cancel-order/:invoice", tripController.cancelOrder);
router.get("/detail/:id", tripController.tripDetail);
router.post("/save-order", tripController.saveOrder);
router.post("/like-trip", tripController.likeTrip);

router.get("/all-cities", tripController.allCities);
router.get("/all-categories", tripController.allCategories);
router.get("/all-locations", tripController.allLocations);
router.post("/save-itinerary-from-filter", tripController.saveItineraryFromFilter);
router.get("/recommeded-trips", tripController.recommendedTrips);
router.get("/favorite-trips", tripController.favoriteTrips);


module.exports = router;
