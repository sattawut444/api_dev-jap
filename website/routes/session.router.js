const express = require('express');
const router = express.Router();
const sessionController = require("../controller/session.controller")


router.get("/session_all_check", sessionController.checkAllSession);
router.get("/test_group_jrt", sessionController.testGroupJTR);
router.get("/get_ip",sessionController.getIP);

module.exports = router;