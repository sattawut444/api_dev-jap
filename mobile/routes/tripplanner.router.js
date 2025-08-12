const express = require('express');
const router = express.Router(); // Corrected
const jwt = require("jsonwebtoken");
const tripplannerController = require("../controller/tripplanner.controller");
const multer = require("multer");
const path = require('path');
const fs = require('fs');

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

const getUserIDFromJWTAuth = (req) => {
  // ตัด "Bearer " ออก โดยใช้ replace
  let authHeader = req.headers["authorization"];
  let token_key = authHeader.replace("Bearer ", "");

  let profile_id = null;
  jwt.verify(token_key, process.env.SECRETKEY, (err, decoded) => {
    if (err) {
      res
        .status(400)
        .json({ error: "ข้อมูลของคุณหมดอายุแล้ว กรุณาลองใหม่อีกครั้ง" });
    } else {
      profile_id = decoded.profile_id;
    }
  });
  return profile_id
}

// Function to generate directory path based on ID
function modDri(numId) {
  const sub1 = numId % 16;
  const sub1Hex = sub1.toString(16).padStart(2, '0').toUpperCase();
  const sub2 = numId % 4096;
  const sub2Hex = sub2.toString(16).padStart(3, '0').toUpperCase();
  const sub3Hex = numId.toString(16).padStart(6, '0').toUpperCase();

  return `${sub1Hex}/${sub2Hex}/${sub3Hex}`;
}

function generateUniqueFilename(originalName) {
  const timestamp = Date.now(); // Current timestamp in milliseconds
  const randomDigits = Math.floor(100000 + Math.random() * 900000); // Random 6-digit number
  const ext = path.extname(originalName); // Get the original file extension

  return `${timestamp}-${randomDigits}${ext}`; // Combine timestamp, random number, and extension
}

//--------------------------------------------------------- Map Image ----------------------------------------------------
// Configure Multer with custom destination and filename
const storageMap = multer.diskStorage({
  destination: function (req, file, cb) {
      const id = getUserIDFromJWTAuth(req);
      const dirPath = path.join(__dirname, '../../public/images/trip-map-thumbnail', modDri(id));
      // Ensure the directory exists
      fs.mkdirSync(dirPath, { recursive: true });
      cb(null, dirPath); // Set the destination directory
  },
  filename: function (req, file, cb) {
    const uniqueName = generateUniqueFilename(file.originalname);
    cb(null, uniqueName); // Set the unique filename
  }
});
const uploadMap = multer({
  storage: storageMap,
  limits: { fileSize: 100 * 1024 * 1024 }, // Limit file size to 100MB
  fileFilter: function (req, file, cb) {
    // Allowed file extensions
    const fileTypes = /\.(jpeg|jpg|png|svg|webp)$/;
    const extname = fileTypes.test(path.extname(file.originalname).toLowerCase());

    // Allowed MIME types
    const mimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/svg+xml', 'image/webp'];
    const mimetype = mimeTypes.includes(file.mimetype);

    if (extname && mimetype) {
      cb(null, true); // Accept the file
    } else {
      cb(new Error('Only JPEG, JPG, PNG, SVG, and WEBP images are allowed'));
    }
  }
});

// Profile Dashboard
router.get("/user/get_profile", verifyToken, tripplannerController.getTripProfile);
router.get("/user/get_transfer_data", verifyToken, tripplannerController.getUserTransferData);
router.post("/user/upload_transfer_data", verifyToken, tripplannerController.uploadTranferData);
router.post("/user/req_point_to_money", verifyToken, tripplannerController.requestPointToMoney);
router.get("/user/get_withdrawal_history", verifyToken, tripplannerController.getWithdrawalHistory);
router.get("/user/get_withdrawal_approve", verifyToken, tripplannerController.getWithdrawalApprove);


//Creating process
router.get("/check_created_basket_trip_planner", verifyToken, tripplannerController.checkCreatedBasketTripplanner);
router.post("/create", verifyToken, tripplannerController.createTrip);
router.delete("/back", verifyToken, tripplannerController.back);
router.get("/get_trip_detail", verifyToken, tripplannerController.tripDetail);
router.post("/add_product", verifyToken, tripplannerController.addProduct);
router.delete("/delete_product/:basket_trip_planner_product_id", verifyToken, tripplannerController.deleteProduct);
router.delete("/delete_popular_jr_product/:basket_trip_planner_popular_product_id", verifyToken, tripplannerController.deletePopularJRProduct);
router.delete("/delete_detail_item/:trip_planner_list_detail_id", verifyToken, tripplannerController.deleteDetailItem);
router.post("/update_list_detail_time", verifyToken, tripplannerController.updateDetailTime);
router.post("/update_esim_buy_status", verifyToken, tripplannerController.updateEsimBuyStatus);
router.post("/capture_map_thumbnail", verifyToken, tripplannerController.captureMapThumbnail);
router.post("/upload_map_image", verifyToken, uploadMap.single('map_image'), tripplannerController.uploadMapImage);
router.post("/finish_upload_map_image", verifyToken, tripplannerController.finishUploadMapImage);
router.get("/get_trip_detail_table", verifyToken, tripplannerController.tripDetailTable);
router.get("/get_trip_expense_detail_table", verifyToken, tripplannerController.tripExpenseDetailTable);
router.post("/save_trip", verifyToken, tripplannerController.saveTrip);
router.get("/download_trip_info_pdf", tripplannerController.downloadTripInfoPDF);


module.exports = router;

