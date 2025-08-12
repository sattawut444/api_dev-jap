const express = require('express');
const router = express.Router();
const reviewController = require("../controller/review.controller");
const multer = require('multer');
const path = require('path');
const fs = require('fs');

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
//---------------------------------------------------------  Image ----------------------------------------------------
// Configure Multer with custom destination and filename
const storageImage = multer.diskStorage({
  destination: function (req, file, cb) {
    const {products_reviews_id} = req.query;
    const id = products_reviews_id;
      const dirPath = path.join(__dirname, '../../public/images/review', modDri(id));
      // Ensure the directory exists
      fs.mkdirSync(dirPath, { recursive: true });
      cb(null, dirPath); // Set the destination directory
  },
  filename: function (req, file, cb) {
    const uniqueName = generateUniqueFilename(file.originalname);
    cb(null, uniqueName); // Set the unique filename
  }
});
const uploadImage = multer({
  storage: storageImage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    const allowedExtensions = /\.(jpeg|jpg|png|svg|webp|gif|heic|heif|bmp|tiff?)$/i;
    const fileExt = path.extname(file.originalname || '').toLowerCase();
    const extnameValid = allowedExtensions.test(fileExt);

    const mimetypeValid = file.mimetype?.startsWith('image/') || file.mimetype === 'application/octet-stream';

    if (extnameValid && mimetypeValid) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported image format.'));
    }
  }
});
//---------------------------------------------------------  Video ----------------------------------------------------
// Configure Multer with custom destination and filename
const storageVideo = multer.diskStorage({
    destination: function (req, file, cb) {
        const {products_reviews_id} = req.query;
        const id = products_reviews_id;
        const dirPath = path.join(__dirname, '../../public/videos/review', modDri(id));
        // Ensure the directory exists
        fs.mkdirSync(dirPath, { recursive: true });
        cb(null, dirPath); // Set the destination directory
    },
    filename: function (req, file, cb) {
      const uniqueName = generateUniqueFilename(file.originalname);
      cb(null, uniqueName); // Set the unique filename
    }
  });
  const uploadVideo = multer({
    storage: storageVideo,
    limits: { fileSize: 100 * 1024 * 1024 }, // Limit file size to 100MB
    fileFilter: function (req, file, cb) {
      const fileTypes = /\.(mp4|avi|mkv|mov)$/i;
      const extname = fileTypes.test(path.extname(file.originalname || '').toLowerCase());
    
      const mimetype = file.mimetype?.startsWith('video/') || file.mimetype === 'application/octet-stream';
    
      if (extname && mimetype) {
        cb(null, true);
      } else {
        cb(new Error('Only MP4, AVI, MKV, and MOV video formats are allowed'));
      }
    }
});

router.get("/get_product_wating_for_review/:user_id", reviewController.getProductWatingForReview);
router.get("/get_product_wating_for_review_count/:user_id", reviewController.getProductWatingForReviewCount);
router.post("/check_access_permissions", reviewController.checkAccessPermissions);
router.post("/create_review", reviewController.createReview);
router.post("/create_review_images", uploadImage.single('image'), reviewController.createReviewImages);
router.post("/create_review_videos", uploadVideo.single('video'), reviewController.createReviewVideos);
//Get revie products
router.get("/get_review/:products_id", reviewController.getReviewHistory);
router.get("/get_review_count/:products_id", reviewController.getReviewHistoryCount);
//--get count of each option
router.get("/get_review_count_option/:products_id", reviewController.getReviewHistoryOptionCount)

router.get("/get_review_user/:user_id", reviewController.getReviewHistoryUser);
router.get("/get_review_user_count/:user_id", reviewController.getReviewHistoryUserCount)
router.put("/edit_review", reviewController.editReview);
router.delete("/delete_review_images", reviewController.deleteReviewImages);
router.delete("/delete_review_videos", reviewController.deleteReviewVideos);
router.get("/get_product_score/:products_id", reviewController.getProductScore);
router.get("/get_review_home", reviewController.getReviewHome);

module.exports = router;