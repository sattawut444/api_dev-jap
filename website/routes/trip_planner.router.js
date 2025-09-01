const express = require('express');
const router = express.Router(); // Corrected
const tripplannerController = require("../controller/tripplanner.controller");
const n8nController = require("../controller/n8n.controller");

const multer = require("multer");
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


//--------------------------------------------------------- Map Image ----------------------------------------------------
// Configure Multer with custom destination and filename
const storageMap = multer.diskStorage({
  destination: function (req, file, cb) {
      const id = req.query.user_id;
      const dirPath = path.join(__dirname, '../../public/images/trip-map-thumbnail', modDri(id));
      fs.mkdirSync(dirPath, { recursive: true });
  
      cb(null, dirPath); // success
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

//--------------------------------------------------------- Trip Banner Image ----------------------------------------------------
// Configure Multer with custom destination and filename
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const id = req.params.id;
    const dirPath = path.join(__dirname, '../../public/images/trip-banner', modDri(id));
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
  storage: storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // Limit file size to 20MB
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

//ข้อมูลทั่วไปสำหรับ tripplanner
router.get("/tripplanner_province", tripplannerController.getprovince);
router.post("/get_tourism_trip", tripplannerController.getTourismTrip);
router.post("/get_tourism_trip_for_id", tripplannerController.getTourismTripForID);
router.post("/get_tourism_trip_product", tripplannerController.getTourismTripProduct);
router.get("/get_transport_trip", tripplannerController.getTransporttrip);
router.get("/get_tags", tripplannerController.getTags);
router.post("/tripplanner_province_id", tripplannerController.getprovinceid);
router.get("/get_yen_rate", tripplannerController.getYenRate);
router.get("/get_point_rate", tripplannerController.getPointRate);

//กระบวนการสร้างทริป
router.get("/check_created_basket_trip_planner", tripplannerController.checkCreatedBasketTripplanner);
router.post("/create", tripplannerController.createTrip);
router.delete("/back", tripplannerController.back);
router.get("/get_trip_detail", tripplannerController.tripDetail);
router.post("/capture_map_thumbnail", tripplannerController.captureMapThumbnail);
router.post("/upload_map_image", uploadMap.single('map_image'), tripplannerController.uploadMapImage);
router.post("/finish_upload_map_image", tripplannerController.finishUploadMapImage);
router.get("/get_trip_detail_table", tripplannerController.tripDetailTable);
router.get("/get_trip_expense_detail_table", tripplannerController.tripExpenseDetailTable);
router.post("/save_trip", tripplannerController.saveTrip);
router.get("/download_trip_info_pdf", tripplannerController.downloadTripInfoPDF);

//การดำเนินการต่างๆตอนสร้างทริป
router.post("/update_esim_buy_status", tripplannerController.updateEsimBuyStatus);
router.put("/tripplanner_edit_time", tripplannerController.editTripPlannerTimeForUser);
router.delete("/tripplanner_delete_item", tripplannerController.deleteTripPlannerItemForUser);
router.delete("/trippplanner_delete_product", tripplannerController.deleteProductTripPlannerForUser);
router.delete("/trippplanner_delete_popular_product", tripplannerController.deletePopularProductTripPlannerForUser);
router.post("/trippplanner_add_product", tripplannerController.addProductTripPlannerForUser);
router.post("/add_trip_planner_plan_tourism", tripplannerController.addTripPlannerPlanToursim);
router.post("/add_trip_planner_plan_hotel", tripplannerController.addTripPlannerPlanHotel);
router.post("/add_trip_planner_plan_transport", tripplannerController.addTripPlannerPlanTransport);


//หน้าโปรไฟล์ หลังสร้างทริปสำเร็จ
router.get("/get_trips_for_user", tripplannerController.getTripsForUser);
router.get("/get_trip_detail_for_user/:trip_planner_id", tripplannerController.getTripDetailForUser);
router.put("/update_tripplanner_share_status", tripplannerController.updateShareStatusForUser);
router.put("/update_tripplanner_highlights", tripplannerController.updateHighlightsForUsers);
router.put("/update_tripplanner_detail", tripplannerController.updateDetailForUsers);
router.post("/trippplanner_add_product_affiliate", tripplannerController.addProductTripPlannerAffiliateForUser);
router.delete("/delete_tripplanner_product_tripplanner", tripplannerController.deleteProductInTripplannerForUsers);
router.delete("/delete_tripplanner_popular_product_tripplanner", tripplannerController.deletePopularProductInTripplannerForUsers);
//หน้าโปรไฟล์ หลังสร้างทริปสำเร็จ - การเงิน
router.get("/get_banks", tripplannerController.getBanks);
router.get("/get_single_bank/:id", tripplannerController.getSingleBank)
router.get("/get_users_applications_transfers", tripplannerController.getUsersApplicationsTransfers)
router.post("/save_user_banks", tripplannerController.saveUserTransferBanksInfo);
//การเงิน - การถอนเงิน
router.get("/get_withdrawals", tripplannerController.getwithdrawals);
router.get("/get_withdrawals_count", tripplannerController.getwithdrawalsCount)
router.post("/req_transfer_point_to_money", tripplannerController.reqTransferPointToMoney);
router.get("/get_withdrawals_history", tripplannerController.getwithdrawalsHistory);
router.get("/get_withdrawals_history_count", tripplannerController.getwithdrawalHistorysCount)

//หลังจากแชร์ทริปเสร็จจากโปรไฟล์
// Dashboard
router.get("/get_shared_trips", tripplannerController.getSharedTrips);
router.get("/get_popular_provinces", tripplannerController.getPopularProvince);
router.get("/get_shared_trips_for_category_province", tripplannerController.getShareTripsForCategoryProvince);
// รายละเอยีด Trip
router.get("/get_shared_trip_detail/:trip_planner_id", tripplannerController.getSharedTripDetail);
router.post("/increase_view", tripplannerController.increaseView);
// Preview
router.get("/get_trip_detail_token", tripplannerController.getTripDetailToken);
// การเดินการต่างๆ
router.post("/upload_trip_image/:id", upload.single('image'), tripplannerController.uploadTripImage);
//โมบาย - trip planner
router.post("/check_in_trip_planner", tripplannerController.CheckInTripPlanner);
router.post("/get_trip_planner_for_user_mobile", tripplannerController.GetTripPlannerForUserMobile);
router.get("/get_trip_planner_detail_for_user_mobile/:id", tripplannerController.GetTripPlannerDetailForUserMobile)
// หน้าแรก(Home)
router.get("/get_tripplanner_type", tripplannerController.getTripplannerTypeGroup);
router.post("/get_popular_trip", tripplannerController.getPopularTrip);
router.post("/get_popular_recommended_trip", tripplannerController.getPopularRecommendedTrip);
router.get("/all_tripplanner_products_filter", tripplannerController.allTripplannerProductsFilter);
router.get("/all_tripplanner_products_filter_count", tripplannerController.allTripplannerProductsFilterCount);
router.get("/img/:id", tripplannerController.img);
router.get("/get_trip_user_itinerary_by_id/:id", tripplannerController.getTripUserItineraryById);

router.post("/best-local-products", n8nController.Bestlocalproducts);
router.post("/get_price_product", n8nController.GetPriceProduct);
router.get("/get_list_data_product", n8nController.GetListDataProduct);
router.get("/get_tourism_trip", n8nController.GetTourismTrip);

module.exports = router;