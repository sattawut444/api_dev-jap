const express = require('express');
const router = express.Router(); // Corrected

const productsController = require("../controller/products.controller");

router.get("/", productsController.getProducsAll);
router.get("/get_ramdom_8_products", productsController.getRandom8Products);
router.get("/totalproductcount", productsController.getProductsAllCount)
router.get('/product_no_image', productsController.getProductNotImage);
router.get("/get_all_product_params_sitemap", productsController.getAllProductParamsSitmap);
router.get("/offline_all_jtr", productsController.offlineAllJTR);

router.get("/popular", productsController.getPopular);
router.get("/flashsale-product", productsController.productFlashsale);
router.get("/list_categories", productsController.getCategoriesList);
router.get("/list_main_sub_categories_2/:id", productsController.getMainSubCategories2);
router.get("/list_main_sub_categories_3/:id", productsController.getMainSubCategories3);
router.get("/list_main_sub_categories_4/:id", productsController.getMainSubCategories4);
router.get("/list_categories_mobile/:id", productsController.getCategoriesListProductMobile);
router.get("/list_categories/:id", productsController.getCategoriesListProduct);

router.get("/list_sub_categories", productsController.getSubCategoriesList);
router.get("/list_sub_categories/:id", productsController.getSubCategoriesListProduct);
router.get("/list_sub_categories_filter/:id", productsController.getSubCategoriesListProductFilter)

router.get("/all_products_filter", productsController.allProductsFilter);


router.get("/getTotalCategoriesListProductNo/:id", productsController.getTotalCategoriesListProductNo);
router.get("/getTotalSubCategoriesListProductNo/:id", productsController.getTotalSubCategoriesListProductNo);
router.get("/getTotalSubCategoriesListProductNo_filter/:id", productsController.getTotalSubCategoriesListProductNoFilter);

router.get("/:slug", productsController.getProductsSlug);
router.get("/detail_by_id/:id", productsController.getProductsId);
router.get("/products_view/:id", productsController.ProductsView);


router.post("/jtr_get_price", productsController.getJtr_price);
router.post("/jtr_price_date", productsController.getJtr_price_date);
router.post("/jtr_order", productsController.GetJtrOrder);

router.post("/get_slug", productsController.GetSlug);
router.post('/linktivity_calendar', productsController.getlinktivitycalendar);
router.post('/linktivity_calendarall', productsController.getlinktivitycalendarall);






module.exports = router;