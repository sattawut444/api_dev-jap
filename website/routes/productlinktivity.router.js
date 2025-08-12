const express = require('express');
const router = express.Router(); // Corrected

const productlinktivityController = require("../controller/productlinktivity.controller");

router.get("/", productlinktivityController.getAll);
router.get("/:id", productlinktivityController.getById);
router.get("/price/:id", productlinktivityController.searchById);
router.get("/price2/:id", productlinktivityController.price2);
router.get("/product_linktivity_price_information_items/:id", productlinktivityController.searchById2);
router.get("/img/:id", productlinktivityController.searchById3);
router.get("/product_linktivity_policy/:id", productlinktivityController.searchById4);

router.post("/search_list" , productlinktivityController.SearchList);
router.post("/details" , productlinktivityController.Details);
router.post("/get_id_plan" , productlinktivityController.GetIdPlan);
router.post("/check_can_be_booking_independ" , productlinktivityController.CanBeBookingIndepend);




module.exports = router;