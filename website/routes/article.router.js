const express = require('express');
const router = express.Router(); // Corrected
const articleController = require("../controller/article.controller");

router.get("/", articleController.index);
router.get("/article_specific_tag", articleController.article_specific_tag);
router.get("/aritcle_single_detail/:slug", articleController.article_single_detail);
router.get("/writer", articleController.articleOfWriter);
router.get("/preview/:slug", articleController.preview);

module.exports = router;