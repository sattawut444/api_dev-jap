const express = require('express');
const router = express.Router();
const passport = require("passport");
const customerController = require("../controller/customer.controller");
const passportcallbackController = require("../controller/passportcallbback.controller");
const multer = require('multer')
const path = require('path');
const fs = require('fs');
require('../../passport');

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
//--------------------------------------------------------- Profile Image ----------------------------------------------------
// Configure Multer with custom destination and filename
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    req.sessionStore.get(req.sessionID, async (err, sessionData) => {
      if (err) {
        console.error("Error accessing session:", err);
        return res.status(500).json({ "Internal server error": err });
      }

      if (!sessionData) {
        // If session is not found
        return res.status(404).json("Session not found");
      }

      const id = sessionData.profile_id;;
      const dirPath = path.join(__dirname, '../../public/images/user_profile', modDri(id));
      // Ensure the directory exists
      fs.mkdirSync(dirPath, { recursive: true });
      cb(null, dirPath); // Set the destination directory
    });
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



//API for profile dashboard
router.post("/registerCustomer", customerController.registerCustomer);
router.post("/loginCustomer", customerController.loginCustomer);
router.post("/check_confirm_email_user", customerController.checkConfirmEmailUser);
router.get("/getCustomerInfo", customerController.getCustomer);
router.put('/updateProfileCustomer', customerController.updateCustomer);
router.post("/updateCustomerImage", upload.single('profile_image'), customerController.updateCustomerImage);
router.delete('/deleteCustomer', customerController.deleteCustomer);
router.get("/get_customer_setting", customerController.getCustomerSetting);
router.put("/update_customer_setting", customerController.updateCustomerSetting);
router.post("/add_traveler", customerController.addTraveler);
router.get("/get_traveler", customerController.getTraveler);
router.delete("/delete_traveler", customerController.deleteTraveler);
router.put("/update_traveler/:traveler_id", customerController.updateTraveler);
router.post("/add_address", customerController.addAddress);
router.get("/get_address", customerController.getAddress);
router.put("/update_address/:users_applications_address_id", customerController.updateAddress);
router.delete("/delete_address", customerController.deleteAddress);
router.post("/cancel_order", customerController.cancelOrder);

//API for passport
router.get('/auth/google/callback', passport.authenticate('googlelogin', { failureRedirect: `${process.env.Host_web_origin}/login/LoginFailure` }), passportcallbackController.googleLogin);
router.get('/auth/facebook/callback', passport.authenticate('facebooklogin', { failureRedirect: `${process.env.Host_web_origin}/login/LoginFailure` }), passportcallbackController.facebookLogin);
router.post('/auth/apple/callback', (req, res, next) => {
passport.authenticate('applelogin', async (err, user, info) => {
    if (err) {
      if (err == "AuthorizationError") {
        return res.redirect(`${process.env.Host_web_origin}/login`);
      } else if (err == "TokenError") {
        res.send("Oops! Couldn't get a valid token from Apple's servers! <br />");
      } else {
        return err
      }
    }else{
      req.user = user;
      return passportcallbackController.appleLogin(req, res);
    }
  })(req, res, next);
});
router.get('/sync/google/callback', passport.authenticate('googlesync', { session: false }), passportcallbackController.googleSync);
router.get('/sync/facebook/callback', passport.authenticate('facebooksync', { session: false }), passportcallbackController.facebookSync);
router.post('/sync/apple/callback', (req, res, next) => {
  passport.authenticate('applesync', async (err, user, info) => {
    if (err) {
      if (err == "AuthorizationError") {
        return res.redirect(`${process.env.Host_web_origin}/profile/identity-verification`);
      } else if (err == "TokenError") {
        res.send("Oops! Couldn't get a valid token from Apple's servers! <br />");
      } else {
        return err
      }
    }else{
      req.user = user;
      return passportcallbackController.appleSync(req, res);
    }
  })(req, res, next);
});
router.get('/auth/google/window/callback', passport.authenticate('googleloginwindow', { failureRedirect: `${process.env.Host_web_origin}/login/LoginFailure` }), passportcallbackController.googleLoginWindow);
router.get('/auth/facebook/window/callback', passport.authenticate('facebookloginwindow', { failureRedirect: `${process.env.Host_web_origin}/login/LoginFailure` }), passportcallbackController.facebookLoginWindow);
router.post('/auth/apple/window/callback', (req, res, next) => {
  passport.authenticate('appleloginwindow', async (err, user, info) => {
    if (err) {
      if (err == "AuthorizationError") {
        return res.redirect(`${process.env.Host_web_origin}/login/window`);
      } else if (err == "TokenError") {
        res.send("Oops! Couldn't get a valid token from Apple's servers! <br />");
      } else {
        return err
      }
    }else{
      req.user = user;
      return passportcallbackController.appleLoginWindow(req, res);
    }
  })(req, res, next);
});

//API for customer function
router.post('/sendemailconfirm', customerController.sendEmailConfirm)
router.get('/confirmmail/:token', customerController.confirmMail)
router.post('/sendemailreset', customerController.sendEmailResetPassword)
router.put('/changepassword', customerController.changePassword)
router.post('/check_reference_reset_password', customerController.checkReferenceResetPassword);
router.put('/forgetpassword', customerController.forgetPassword)
router.get('/auth/facebook', (req, res, next) => {
  const nextUrl = req.query.next || '/';
  const rememberMe = req.query.remember_me;
  passport.authenticate('facebooklogin', {
    authType: 'rerequest',
    prompt: 'select_account',
    scope: ['email', 'public_profile'],
    state: JSON.stringify({ next: nextUrl, rememberMe: rememberMe })
  })(req, res, next);
});
router.get('/auth/google', (req, res, next) => {
  const nextUrl = req.query.next || '/';
  const rememberMe = req.query.remember_me
  passport.authenticate('googlelogin', {
    prompt: 'select_account',
    scope: ['email', 'profile'],
    state: JSON.stringify({ next: nextUrl, rememberMe: rememberMe })
  })(req, res, next);
});
router.get('/auth/apple', (req, res, next) => {
  const nextUrl = req.query.next || '/';
  const rememberMe = req.query.remember_me;
  passport.authenticate('applelogin', {
    scope: ['name', 'email'],
    state: JSON.stringify({ next: nextUrl, rememberMe: rememberMe }),
  })(req, res, next);
});
router.get('/auth/google/window', (req, res, next) => {
  const nextUrl = req.query.next || '/';
  const rememberMe = req.query.remember_me
  passport.authenticate('googleloginwindow', {
    prompt: 'select_account',
    scope: ['email', 'profile'],
    state: JSON.stringify({ next: nextUrl, rememberMe: rememberMe })
  })(req, res, next);
});
router.get('/auth/facebook/window', (req, res, next) => {
  const nextUrl = req.query.next || '/';
  const rememberMe = req.query.remember_me;
  passport.authenticate('facebookloginwindow', {
    authType: 'rerequest',
    prompt: 'select_account',
    scope: ['email', 'public_profile'],
    state: JSON.stringify({ next: nextUrl, rememberMe: rememberMe })
  })(req, res, next);
});
router.get('/auth/apple/window', (req, res, next) => {
  const nextUrl = req.query.next || '/';
  const rememberMe = req.query.remember_me;
  passport.authenticate('appleloginwindow', {
    scope: ['name', 'email'],
    state: JSON.stringify({ next: nextUrl, rememberMe: rememberMe }),
  })(req, res, next);
});

router.get('/users/facebook', passport.authenticate('facebooksync', { authType: 'rerequest', prompt: 'select_account' }));
router.get('/users/google', passport.authenticate('googlesync', { prompt: 'select_account', scope: ['email', 'profile'] }));
router.get('/users/apple', passport.authenticate('applesync', { scope: ['name', 'email'] }));
router.post('/auth/remember_me', customerController.rememberMe);

router.post('/sendotphoneconfirm', customerController.sendOTPPhoneConfirm);
router.post('/verifyotp', customerController.verifyPhoneConfirm);
router.put('/cancelsyncgoogle', customerController.cancelSyncGoogle);
router.put('/cancelsyncFacebook', customerController.cancelSyncFacebook);
router.put('/cancelsyncapple', customerController.cancelSyncApple);
router.get('/success', customerController.loginSuccessByGoogle);
router.get('/failure', customerController.loginfailedByGoogle);

//API for trip planner
router.post("/get_password", customerController.getPassword);
router.post("/add_transfers", customerController.AddTransfers);
router.get("/get_banks", customerController.Getbanks);
router.post("/get_transfers_for_user_id", customerController.GetTransfersForUserId);
router.get("/get_number_withdrawals", customerController.GetNumberWithdrawals);

//OTHER API
router.get("/add_setting_default_every_account", customerController.addSettingDefaultEveryAccount);
router.post("/decode_user_passord", customerController.decryptAccountPassword);

//Delete user
router.delete("/delete_account/:user_id", customerController.deleteAccount);
router.post("/delete_account_send_otp", customerController.deleteAccountSendOTP);
router.post("/delete_account_check_otp", customerController.deleteAccountCheckOTP);
router.delete("/delete_account_otp/:user_id", customerController.deleteAccountOTP);
router.post("/restore_account", customerController.restoreAccount)

module.exports = router;

