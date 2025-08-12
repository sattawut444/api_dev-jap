const express = require('express');
const router = express.Router();
const couponController = require("../controller/coupon.controller")

router.get("/", couponController.getCouponHomepage);
router.get("/get_coupon_page", couponController.getCouponCouponpage);

router.post('/useForCoupon',couponController.useForCoupon)
router.get("/list/:userID", couponController.getCoponList);
router.get("/users", couponController.getCoponUser);
router.get("/:id", couponController.getCoponID);
router.post("/search", couponController.getSearch);
router.post("/add", couponController.addCopons);
router.post("/checkcoupons", couponController.checkCoupon);
router.post("/checkcouponsID", couponController.checkCouponID);

//Mobile
router.get("/mobile/users", couponController.getCoponUserMoblie);
router.post("/mobile/add", couponController.addCoponsMoblie);
router.post("/mobile/check", couponController.checkCouponMoblie);
router.post("/mobile/checkcouponsID", couponController.checkCouponID);

module.exports = router;