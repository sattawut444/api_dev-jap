const express = require('express');
const router = express.Router(); // Corrected

const basketController = require("../controller/basket.controller");

router.get("/", basketController.BasketGet);
router.post("/getid", basketController.BasketGetID);
router.post("/subtype", basketController.BasketSubType);
router.post("/product", basketController.BasketProduct);
router.post("/product_tripplanner", basketController.BasketProductTripplanner);

router.post("/add_day_product_jtr_tripplanner", basketController.updateProductTripplannerJTR);
router.post("/manage_count_product_tripplanner", basketController.manageCountProductTripplanner);
router.post("/manage_count_product_package",basketController.manageCountProductPackage)
router.post("/add_product_linktivity_tripplanner_data_and_time_use", basketController.updateProductTripplannerLinktivityDateAndTimeUse);
router.post("/update", basketController.BasketUpdate);
router.delete("/delete", basketController.BasketProductDelete);
router.get("/order", basketController.BasketOrderGet);
router.post("/order/add", basketController.BasketOrderAdd);
router.post("/order/update", basketController.BasketOrderUpdate);
router.get("/orderTraveler", basketController.BasketOrderTravelerGet);
router.post("/orderTraveler/add", basketController.BasketOrderTravelerAdd);
router.post("/orderTraveler/update", basketController.BasketOrderTravelerUpdate);
router.post("/upload_basket_traveler/:user_id", basketController.InsertbasketOrderTraveler);
router.post("/check_payment_permission/:user_id", basketController.checkPaymentPermission);
router.post("/save_order", basketController.saveOrder);
router.get("/checkStock",basketController.CheckStockProducts);
// trip_planner ----------------------------------------
router.post("/basket_add_trip_planner_step1", basketController.BasketaddtripplannerStep1);
router.post("/add_basket_trip_planner_step1_destinations", basketController.Addbaskettripplannerstep1destinations);
router.post("/update_basket_trip_planner_step1_destinations", basketController.Updatebaskettripplannerstep1destinations);
router.delete("/delete_basket_trip_planner_step1_destinations", basketController.Deletebaskettripplannerstep1destinations);
router.delete("/delete_basket_trip_planner", basketController.Deletebaskettripplanner);
// packageProducts 
router.post("/product_package",basketController.BasketProductsPackage)




module.exports = router;