const express = require('express');
const router = express.Router(); // Corrected
const hotelsBackofficeController = require("../controller/hotelsBackoffice.controller");

const multer = require('multer');
const path = require('path');
const fs = require('fs');
require('../../passport');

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
// กำหนดการตั้งค่า multer สำหรับการอัพโหลดไฟล์
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const hotelId = req.body.hotel_id;
    const hotelPlans = req.body.id;
    const roomCode = req.body.room_code;
    let id = 0
    if (!hotelId && !hotelPlans) {
      console.error("Error accessing session:", err);
      return res.status(500).json({ "Internal server error": err });
    }
    if (hotelPlans) {
      id = hotelPlans
    } else if (hotelId) {
      id = hotelId
    }
    const room_code = roomCode;
    let dirPath = ''
    if(room_code){
      dirPath = path.join(__dirname, '../../public/images/room_imges', modDri(id));
    }else{
      dirPath = path.join(__dirname, '../../public/images/hotel_imges', modDri(id));
    }
    // Ensure the directory exists
    fs.mkdirSync(dirPath, { recursive: true });
    cb(null, dirPath); // Set the destination directory
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname)); // ใช้ timestamp เพื่อไม่ให้ชื่อไฟล์ซ้ำ
  }
});

// ตั้งค่าการอัพโหลด
const upload = multer({
  storage: storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // จำกัดขนาดไฟล์ไม่เกิน 20MB
  fileFilter: function (req, file, cb) {
    // Allowed file extensions (รองรับ PDF หรือไฟล์ภาพ)
    const fileTypes = /\.(jpeg|jpg|png|svg|webp)$/;
    const extname = fileTypes.test(path.extname(file.originalname).toLowerCase());

    // Allowed MIME types (รองรับ MIME type สำหรับภาพและ PDF)
    const mimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/svg+xml', 'image/webp'];
    const mimetype = mimeTypes.includes(file.mimetype);

    // ตรวจสอบทั้งนามสกุลไฟล์และ MIME type
    if (extname && mimetype) {
      cb(null, true);  // ยอมรับไฟล์
    } else {
      cb(new Error('Only JPEG, JPG, PNG, SVG, and WEBP images are allowed'));
    }
  }
});

router.post("/login", hotelsBackofficeController.LoginUser);
router.post("/resetpassword", hotelsBackofficeController.ResetPassword);
router.post("/addroom",upload.array('profile_image',10),hotelsBackofficeController.AddRooms);
router.put("/updateroom",upload.array('profile_image',10), hotelsBackofficeController.UpdateRoom);
router.delete("/deleteroom/:id", hotelsBackofficeController.DeleteRoom);
router.get("/getfacilities", hotelsBackofficeController.GetFacilities);
router.get("/type", hotelsBackofficeController.GetType);
router.get("/addtype", hotelsBackofficeController.GetCreateType);
router.get("/typeid", hotelsBackofficeController.GetTypID);
router.post("/addroomtype", hotelsBackofficeController.AddRoomsType);
router.get("/profile/:id", hotelsBackofficeController.GetProfile);
router.get("/profilehotel/:id", hotelsBackofficeController.GetProfileHotel);
router.put("/updateprofile", hotelsBackofficeController.UpdateProfile);
router.put("/updateprofilehotel", hotelsBackofficeController.UpdateProfileHotel);
router.post("/addmuseum", hotelsBackofficeController.AddMuseum);
router.put("/updatemuseum", hotelsBackofficeController.UpdateMuseum);
router.get("/room/:id", hotelsBackofficeController.GetRoomList);
router.post("/addstock", hotelsBackofficeController.AddStock);
router.put("/editstock", hotelsBackofficeController.EditStock);
router.put("/editstockstatus", hotelsBackofficeController.EditStockStatus);
router.delete("/deletestock/:id", hotelsBackofficeController.DeleteStock);
router.get("/roomlist", hotelsBackofficeController.GetRoomListRoomCode);
router.get("/museum/:id", hotelsBackofficeController.GetMuseumList);
router.get("/order/:id", hotelsBackofficeController.GetOrders);
router.get("/orderconfirm/:id", hotelsBackofficeController.GetOrdersConfirm);
router.get("/ordercancelled/:id", hotelsBackofficeController.GetOrdersCancelled);
router.put("/UpdateStatusConfirm", hotelsBackofficeController.UpdateStatusConfirm);
router.post("/UpdateOrderPDF",upload.single('file'),hotelsBackofficeController.UpdateOrderPDF);
router.get("/orderroomlist/:id",hotelsBackofficeController.GetOrderRoomList);
router.get("/reports/:id",hotelsBackofficeController.GetReports);
router.post("/sendmailreservation",hotelsBackofficeController.SendmailCancelReservation);
router.get("/checkroomid/:id",hotelsBackofficeController.GetCheckRoomID);
router.post("/profileimge",upload.array('profile_image',10),hotelsBackofficeController.ImageFrofile);
router.post("/deleteprofileimge",hotelsBackofficeController.DeleteImageFrofile);
router.get("/datestock/:id",hotelsBackofficeController.GetDateStock);
router.get("/mailhokuto/:id",hotelsBackofficeController.SendmailHokuto);

module.exports = router;