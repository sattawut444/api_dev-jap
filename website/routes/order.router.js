const express = require('express');
const router = express.Router();
const multer = require('multer');

const orderController = require("../controller/order.controller");
const upload = multer({ dest: 'tmp/' });

router.post("/saveorder1", orderController.saveorder1);
router.post("/saveorder2", orderController.saveorder2);
router.post("/getjwt", orderController.getjwt);
router.post("/getjwt2c2pCC", orderController.getjwt2c2pCC);
router.post("/getjwt2c2pQR", orderController.getjwt2c2pQR);

router.post("/checkstate2c2p", orderController.checkstate2c2p);
router.post("/checkstate2c2ptest", orderController.checkstate2c2ptest);

router.post("/getproductlinkone" , orderController.getproductlinkone);
router.post("/getpdfreceipt" , orderController.getpdfreceipt);

router.post("/saveorder", orderController.saveorder);
router.post("/sendmail", orderController.sendmail);
router.post("/sendmail_installment", orderController.sendmailInstallment);

router.post("/chargeToken",orderController.chargeToken)
router.get("/history/:id", orderController.getOrderHistory);
router.get("/totalhistoryno/:id", orderController.getTotalOrderHistoryNo);

router.post("/check_coupon" , orderController.Checkcoupon);
router.post("/OPN_webHook",orderController.UpdateForOPN);
router.post("/checkstatueorder" , orderController.Checkstatueorder);
router.get("/orderpdf/:id" , orderController.Orderpdf);
router.post("/oreder_receipt" , orderController.OrederReceipt);

// Picture Heading Form Mail
router.get("/img/:id", orderController.img);
router.post("/sendmailtest" , orderController.Testsendmail);
router.get('/clearOrderBeFore',orderController.ClearSessionOrder);
router.post("/sendmailvoucher", orderController.SendmailVoucher);
router.post("/sendmailEticket", orderController.SendmailEticket);

//Creating order product
router.post("/order_product", orderController.orderProduct);

// Alert Order To Telegram 
router.post("/noti_order", orderController.orderNoti);
router.post("/noti_error_order", orderController.orderErrorNoti);
router.post("/noti_email_order", orderController.orderEmailNoti);
router.post("/noti_tracking_order", orderController.orderTrackingNoti);

router.post("/send_mail_and_receipt", orderController.sendMailAndReceipt);
router.post("/send_mail_limon_tracking", orderController.sendMailLimonTracking);
router.post("/send_mail_limon_and_custom_order", orderController.sendMailLimonAndCustomOrder);
router.post("/save_pdf_limon_customize_ticket", upload.single('pdf'), orderController.savePdfLimonCustomizeTicket);
router.post("/get_test", orderController.getTest);
router.post("/noti_amount_per_day", orderController.notiAmountPerDay);
router.post("/get_update_status_order", orderController.getUpdateStatusOrder);
router.post("/gen_qr_attraction", orderController.Genqrattraction);

module.exports = router;