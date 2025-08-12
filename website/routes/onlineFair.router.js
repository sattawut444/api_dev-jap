const express = require('express');
const router = express.Router();

const onlineFairController = require("../controller/onlineFair.controller");

router.get("/:slug", onlineFairController.index);
router.get("/preview/:slug_encode", onlineFairController.preview);

module.exports = router;