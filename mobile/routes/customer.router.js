const express = require('express');
const router = express.Router(); 
const custormerController = require("../controller/customer.controller");
const jwt = require("jsonwebtoken");
const multer = require('multer')
const path = require('path');
const fs = require('fs');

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
//--------------------------------------------------------- Profile Image ----------------------------------------------------
// Configure Multer with custom destination and filename
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
      const id = getUserIDFromJWTAuth(req);
      const dirPath = path.join(__dirname, '../../public/images/user_profile', modDri(id));
      // Ensure the directory exists
      fs.mkdirSync(dirPath, { recursive: true });
      cb(null, dirPath); // Set the destination directory
  },
  filename: function (req, file, cb) {
    const uniqueName = generateUniqueFilename(file.originalname);
    cb(null, uniqueName); // Set the unique filename
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    const allowedMimeTypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/bmp',
      'image/webp',
      'image/svg+xml',
      'image/heic',
      'image/heif',
      'application/octet-stream' // <== เพิ่มไว้เผื่อ HEIC ส่งมาแบบนี้
    ];

    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type not allowed: ${file.mimetype}`));
    }
  }
});

//API for mobile
// User Auth
router.post("/login_company", custormerController.loginCompany)
router.get("/getCustomerInfoCompany",verifyToken, custormerController.getCustomerCompany)
router.get("/getCustomerInfo", verifyToken, custormerController.getCustomer);
router.post("/updateCustomerInfo", verifyToken, custormerController.updateCustomer);
router.post('/updateCustomerImage',verifyToken, upload.single('profile_image'), custormerController.updateCustomerImage);
router.post("/login/google", custormerController.loginGoogle);
router.post("/login/facebook", custormerController.loginFacebook);
router.post("/login/apple", custormerController.loginApple);
// User Auth2
router.post("/send_SMS_OTP_request", verifyToken, custormerController.sendOTPPhoneConfirm);
router.post('/verify_SMS_OTP', verifyToken, custormerController.verifyPhoneConfirm);
router.post("/send_OTP_request_email_confirm", verifyToken, custormerController.sendOTPEmailConfirm);
router.post("/verify_request_email_confirm", verifyToken, custormerController.verifyOTPEmailConfirm);
router.post("/send_OTP_request_delete_account", verifyToken, custormerController.sendOTPDeleteAccount);
router.get("/check_OTP_request_delete_account", verifyToken, custormerController.checkOTPDeleteAccount);
router.post("/verify_OTP_request_delete_account", verifyToken, custormerController.verifyOTPDeleteAccount);
// User forget password
router.post("/send_OTP_reset_password", custormerController.sendOTPResetPassword);
router.post("/verify_OTP_reset_password", custormerController.verifyOTPResetPassword);
router.put("/verify_OTP_final_reset_password", custormerController.verifyOTPFinalResetPassword)
// User management
router.post("/add_traveler",verifyToken, custormerController.addTraveler);
router.get("/get_traveler",verifyToken, custormerController.getTraveler);
router.delete("/delete_traveler/:traveler_id",verifyToken, custormerController.deleteTraveler);
router.put("/update_traveler/:traveler_id",verifyToken, custormerController.updateTraveler);
router.post("/add_address",verifyToken, custormerController.addAddress);
router.get("/get_address",verifyToken, custormerController.getAddress);
router.put("/update_address/:users_applications_address_id",verifyToken, custormerController.updateAddress);
router.delete("/delete_address/:users_applications_address_id",verifyToken, custormerController.deleteAddress);
router.post('/sendemailconfirm',verifyToken, custormerController.sendEmailConfirm);
router.get("/get_customer_setting",verifyToken, custormerController.getCustomerSetting);
router.put("/update_customer_setting",verifyToken, custormerController.updateCustomerSetting);
//---- sync -----
router.post("/sync/google", verifyToken, custormerController.syncGoogle);
router.post("/sync/facebook", verifyToken, custormerController.syncFacebook);
router.post("/sync/apple", verifyToken, custormerController.syncApple);
router.put('/cancel/sync/google',verifyToken, custormerController.cancelSyncGoogle);
router.put('/cancel/sync/facebook',verifyToken, custormerController.cancelSyncFacebook);
router.put('/cancel/sync/apple',verifyToken, custormerController.cancelSyncApple);
//tripplanner 
router.get("/get_tripplanner_affiliate_mobile",verifyToken, custormerController.getTripplannerAffiliateForUserMobile);
//Order
router.delete("/cancel_order/:order_id", verifyToken, custormerController.cancelOrder);



module.exports = router;