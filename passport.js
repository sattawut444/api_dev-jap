const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const FacebookStrategy = require('passport-facebook').Strategy;
const nodemailer = require("nodemailer");
const pool = require("./database/index");
const fs = require("fs");
const queryString = require("querystring");
const AppleStrategy = require('passport-apple');
const jwt = require("jsonwebtoken");

let transporter = nodemailer.createTransport({
  host: "mail.jobbkk.com",
  port: 25,
  secure: false, // Use false since SSL/TLS is not used
  auth: {
    user: "system@japanallpass.com",
    pass: "Njnosxs123!@#",
  },
});

passport.serializeUser((user, done) => {
  // console.log(`\n--------> Serialize User:`);
  // console.log(user);
  done(null, user);
});

passport.deserializeUser((obj, done) => {
  // console.log(`\n--------> Deserialize User:`);
  // console.log(obj);
  done(null, obj);
});


passport.use('googlelogin',new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: `${process.env.API_WEB_ORIGIN}/api/customer/auth/google/callback`,
  scope: ["profile", "email"],
  prompt: 'select_account',
}, async (accessToken, refreshToken, profile, done) => {
  try {
    const sqlselect = "SELECT * FROM users_credentials WHERE google_id = ? AND deleted_at IS NULL";
    const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL";
    const gmailvalueUsersApplications = [profile.emails[0].value];
    const [rows1] = await pool.query(sqlselect, [profile.id]);
    const [rows2] = await pool.query(sqlselectUsersApplications, gmailvalueUsersApplications);

    if (!rows1[0] && !rows2[0]) {
      const currentDate = new Date();
      const insertCredentialsQuery = "INSERT INTO users_credentials (google_id, email, created_at, updated_at) VALUES (?, ?, ?, ?)";
      const credentialsValues = [profile.id, profile.emails[0].value, currentDate, currentDate];

      const result = await pool.query(insertCredentialsQuery, credentialsValues);

      if (result[0].insertId) {
        const usersCredentialsId = result[0].insertId;
        const insertApplicationsQuery = "INSERT INTO users_applications (users_credentials_id, firstname, lastname, email, image, status_confirm_email, google_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
        const applicationValues = [
          usersCredentialsId,
          profile.name.givenName,
          profile.name.familyName,
          profile.emails[0].value,
          profile.photos[0].value,
          1,
          profile.emails[0].value,
          currentDate,
          currentDate
        ];

        const result_application = await pool.query(insertApplicationsQuery, applicationValues);

        if (result_application[0].insertId) {

        //เช็คว่า user นี้มี setting รึยัง
        const [isExisting] = await pool.query(`
          SELECT users_applications_id FROM users_applications_settings 
          WHERE users_applications_id = ?
        `, [result_application[0].insertId]);
          

        if (isExisting.length === 0) {
        // Insert Setting ของ User คนใหม่นี้เข้าไป
        await pool.query(
          `
          INSERT INTO users_applications_settings (users_applications_id, notifications_account_email, notifications_account_sms, created_at, updated_at) 
          VALUE (?, ?, ?, now(), now())
          `
          ,[result_application[0].insertId, 1, 1]
        )
        }

        let htmlContent = fs.readFileSync('./formmail/register-gmail-facebook.html', 'utf8')
        
          const mailOptions = {
            from: "JAPANALLPASS <system@japanallpass.com>",
            to: profile.emails[0].value,
            subject : "ขอบคุณสำหรับการสมัครสมาชิก",
            html: htmlContent
          }

          transporter.sendMail(mailOptions , (error , info)=>{
            if(error){
                res.status(500).json({error : error})
            }else{
                res.status(200).json({status: 'ส่งอีเมลสำเร็จ'});
            }
          })
        }
          
        return done(null, profile);
        
      }
    } else {
      const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE google_email = ? AND deleted_at IS NULL";
      const gmailvalueUsersApplications = [profile.emails[0].value];
      const [rows3] = await pool.query(sqlselectUsersApplications, gmailvalueUsersApplications);

      //In case this gmail linked to any account already
      if(rows3[0]){
        return done(null, profile);
      }

      // In case there is already email and linked to another gmail but its not this gmail (the same email address)
      if(rows2[0].google_email && rows2[0].google_email !== profile.emails[0].value){
        return done(null, false);
      }

      //In case there is already email but not link to any gmail (the same email address)
      if (rows2[0].email && !rows1[0]) {
        const currentDate = new Date();
        const insertUpdateCredentialsQuery = `UPDATE users_credentials SET google_id= ?, updated_at=? WHERE email = ?`;
        const credentialsValuesUpdate = [profile.id, currentDate , rows2[0].email];
        const [rows3] = await pool.query(insertUpdateCredentialsQuery, credentialsValuesUpdate);

        const insertUpdateApplicationsQuery = `UPDATE users_applications SET google_email= ?, updated_at=? WHERE email = ?`;
          const applicationsValuesUpdate = [profile.emails[0].value, currentDate , rows2[0].email];
          const [rows4] = await pool.query(insertUpdateApplicationsQuery, applicationsValuesUpdate);
        return done(null, profile);
      }
      return done(null, profile);
    }
  } catch (error) {
    console.log("Error executing query:", error);
    return done(error);
  }
}));

passport.use('googlesync', new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: `${process.env.API_WEB_ORIGIN}/api/customer/sync/google/callback`,
  scope: ["profile", "email"],
  prompt: 'select_account'
}, async (accessToken, refreshToken, profile, done) => {
  try {

    return done(null, profile);
  
  } catch (error) {
    
    return done(error);
  }
}));

passport.use('googleloginwindow',new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: `${process.env.API_WEB_ORIGIN}/api/customer/auth/google/window/callback`,
  scope: ["profile", "email"],
  prompt: 'select_account'
}, async (accessToken, refreshToken, profile, done) => {
  try {
    
    const sqlselect = "SELECT * FROM users_credentials WHERE google_id = ? AND deleted_at IS NULL";
    const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL";
    const gmailvalueUsersApplications = [profile.emails[0].value];
    const [rows1] = await pool.query(sqlselect, [profile.id]);
    const [rows2] = await pool.query(sqlselectUsersApplications, gmailvalueUsersApplications);

    if (!rows1[0] && !rows2[0]) {
      const currentDate = new Date();
      const insertCredentialsQuery = "INSERT INTO users_credentials (google_id, email, created_at, updated_at) VALUES (?, ?, ?, ?)";
      const credentialsValues = [profile.id, profile.emails[0].value, currentDate, currentDate];

      const result = await pool.query(insertCredentialsQuery, credentialsValues);

      if (result[0].insertId) {
        const usersCredentialsId = result[0].insertId;
        const insertApplicationsQuery = "INSERT INTO users_applications (users_credentials_id, firstname, lastname, email, image, status_confirm_email, google_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
        const applicationValues = [
          usersCredentialsId,
          profile.name.givenName,
          profile.name.familyName,
          profile.emails[0].value,
          profile.photos[0].value,
          1,
          profile.emails[0].value,
          currentDate,
          currentDate
        ];

        const result_application = await pool.query(insertApplicationsQuery, applicationValues);

        if (result_application[0].insertId) {

        //เช็คว่า user นี้มี setting รึยัง
        const [isExisting] = await pool.query(`
          SELECT users_applications_id FROM users_applications_settings 
          WHERE users_applications_id = ?
        `, [result_application[0].insertId]);
          

        if (isExisting.length === 0) {
        // Insert Setting ของ User คนใหม่นี้เข้าไป
        await pool.query(
          `
          INSERT INTO users_applications_settings (users_applications_id, notifications_account_email, notifications_account_sms, created_at, updated_at) 
          VALUE (?, ?, ?, now(), now())
          `
          ,[result_application[0].insertId, 1, 1]
        )
        }

        let htmlContent = fs.readFileSync('./formmail/register-gmail-facebook.html', 'utf8')
        
          const mailOptions = {
            from: "JAPANALLPASS <system@japanallpass.com>",
            to: profile.emails[0].value,
            subject : "ขอบคุณสำหรับการสมัครสมาชิก",
            html: htmlContent
          }

          transporter.sendMail(mailOptions , (error , info)=>{
            if(error){
                res.status(500).json({error : error})
            }else{
                res.status(200).json({status: 'ส่งอีเมลสำเร็จ'});
            }
          })
        }
          
        return done(null, profile);
        
      }
    } else {
      const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE google_email = ? AND deleted_at IS NULL";
      const gmailvalueUsersApplications = [profile.emails[0].value];
      const [rows3] = await pool.query(sqlselectUsersApplications, gmailvalueUsersApplications);

      //In case this gmail linked to any account already
      if(rows3[0]){
        return done(null, profile);
      }

      // In case there is already email and linked to another gmail but its not this gmail (the same email address)
      if(rows2[0].google_email && rows2[0].google_email !== profile.emails[0].value){
        return done(null, false);
      }

      //In case there is already email but not link to any gmail (the same email address)
      if (rows2[0].email && !rows1[0]) {
        const currentDate = new Date();
        const insertUpdateCredentialsQuery = `UPDATE users_credentials SET google_id= ?, updated_at=? WHERE email = ?`;
        const credentialsValuesUpdate = [profile.id, currentDate , rows2[0].email];
        const [rows3] = await pool.query(insertUpdateCredentialsQuery, credentialsValuesUpdate);

        const insertUpdateApplicationsQuery = `UPDATE users_applications SET google_email= ?, updated_at=? WHERE email = ?`;
          const applicationsValuesUpdate = [profile.emails[0].value, currentDate , rows2[0].email];
          const [rows4] = await pool.query(insertUpdateApplicationsQuery, applicationsValuesUpdate);
        return done(null, profile);
      }
      return done(null, profile);
    }
  } catch (error) {
    console.log("Error executing query:", error);
    return done(error);
  }
}));

passport.use('facebooklogin',new FacebookStrategy({
  clientID: process.env.FACEBOOK_CLIENT_ID,
  clientSecret: process.env.FACEBOOK_CLIENT_SECRET,
  callbackURL: `${process.env.API_WEB_ORIGIN}/api/customer/auth/facebook/callback`,
  profileFields: ['id', 'name', 'displayName', 'gender', 'email', 'photos'],
  scope: ["public_profile", 'email'],
  authType: 'rerequest',
}, async (accessToken, refreshToken, profile, done) => {
  try {
    const sqlSelectFacebook = "SELECT * FROM users_credentials WHERE facebook_id = ? AND deleted_at IS NULL";
    const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL";
    const emailvalueUsersApplications = [profile.emails[0].value];
    const facebookValue = [profile.id];
    const [rows1] = await pool.query(sqlSelectFacebook, facebookValue);
    const [rows2] = await pool.query(sqlselectUsersApplications, emailvalueUsersApplications);

    if (!rows1[0] && !rows2[0]) {
      const currentDate = new Date();
      const insertCredentialsQuery = "INSERT INTO users_credentials (facebook_id, email, created_at, updated_at) VALUES (?, ?, ?, ?)";
      const credentialsValues = [profile.id, profile.emails[0].value, currentDate, currentDate];

      const result = await pool.query(insertCredentialsQuery, credentialsValues);

      if (result[0].insertId) {
        const usersCredentialsId = result[0].insertId;
        const insertApplicationsQuery = "INSERT INTO users_applications (users_credentials_id, firstname, lastname, email, image, status_confirm_email, facebook_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
        const applicationValues = [
          usersCredentialsId,
          profile.name.givenName,
          profile.name.familyName,
          profile.emails[0].value,
          profile.photos[0].value,
          1,
          profile.emails[0].value,
          currentDate,
          currentDate
        ];

        const result_application = await pool.query(insertApplicationsQuery, applicationValues);

        if (result_application[0].insertId) {

        //เช็คว่า user นี้มี setting รึยัง
        const [isExisting] = await pool.query(`
          SELECT users_applications_id FROM users_applications_settings 
          WHERE users_applications_id = ?
        `, [result_application[0].insertId]);
          

        if (isExisting.length === 0) {
        // Insert Setting ของ User คนใหม่นี้เข้าไป
        await pool.query(
          `
          INSERT INTO users_applications_settings (users_applications_id, notifications_account_email, notifications_account_sms, created_at, updated_at) 
          VALUE (?, ?, ?, now(), now())
          `
          ,[result_application[0].insertId, 1, 1]
        )
        }

        let htmlContent = fs.readFileSync('./formmail/register-gmail-facebook.html', 'utf8')
        
          const mailOptions = {
            from: "JAPANALLPASS <system@japanallpass.com>",
            to: profile.emails[0].value,
            subject :  "ขอบคุณสำหรับการสมัครสมาชิก",
            html: htmlContent
          }

          transporter.sendMail(mailOptions , (error , info)=>{
            if(error){
                res.status(500).json({error : error})
            }else{
                res.status(200).json({status: 'ส่งอีเมลสำเร็จ'});
            }
          })

        }

        return done(null, profile);
      }
    }
    else {
      const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE facebook_email = ? AND deleted_at IS NULL";
      const facebookvalueUsersApplications = [profile.emails[0].value];
      const [rows3] = await pool.query(sqlselectUsersApplications, facebookvalueUsersApplications);

      //In case this facebook linked to any account already
      if(rows3[0]){
        return done(null, profile);
      }

      // In case there is already email and linked to another gmail but its not this gmail (the same email address)
      if(rows2[0].facebook_email && rows2[0].facebook_email !== profile.emails[0].value){
        return done(null, profile);
      }

      //In case there is already email but not link to any facebook (the same email address)
        if (!rows1[0] && rows2[0].email) {
          const currentDate = new Date();
          const insertUpdateCredentialsQuery = `UPDATE users_credentials SET facebook_id= ?, updated_at=? WHERE email = ?`;
          const credentialsValuesUpdate = [profile.id, currentDate , rows2[0].email];
          const [rows3] = await pool.query(insertUpdateCredentialsQuery, credentialsValuesUpdate);

          const insertUpdateApplicationsQuery = `UPDATE users_applications SET facebook_email= ?, updated_at=? WHERE email = ?`;
          const applicationsValuesUpdate = [profile.emails[0].value, currentDate , rows2[0].email];
          const [rows4] = await pool.query(insertUpdateApplicationsQuery, applicationsValuesUpdate);
          return done(null, profile);
        }
        return done(null, profile);
    }
  } catch (error) {
    console.log("Error executing query:", error);
    return done(error);
  }
}));

passport.use('facebooksync', new FacebookStrategy({
  clientID: process.env.FACEBOOK_CLIENT_ID,
  clientSecret: process.env.FACEBOOK_CLIENT_SECRET,
  callbackURL: `${process.env.API_WEB_ORIGIN}/api/customer/sync/facebook/callback`,
  profileFields: ['id', 'name', 'displayName', 'gender', 'email', 'photos'],
  scope: ["public_profile", 'email'],
  state: true,
  authType: 'rerequest'
}, async (accessToken, refreshToken, profile, done) => {
  try {

    return done(null, profile);
  
  } catch (error) {
    
    return done(error);
  }
}));

passport.use('facebookloginwindow',new FacebookStrategy({
  clientID: process.env.FACEBOOK_CLIENT_ID,
  clientSecret: process.env.FACEBOOK_CLIENT_SECRET,
  callbackURL: `${process.env.API_WEB_ORIGIN}/api/customer/auth/facebook/window/callback`,
  profileFields: ['id', 'name', 'displayName', 'gender', 'email', 'photos'],
  scope: ["public_profile", 'email'],
  state: true,
  authType: 'rerequest'
}, async (accessToken, refreshToken, profile, done) => {
  try {
    const sqlSelectFacebook = "SELECT * FROM users_credentials WHERE facebook_id = ? AND deleted_at IS NULL";
    const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL";
    const emailvalueUsersApplications = [profile.emails[0].value];
    const facebookValue = [profile.id];
    const [rows1] = await pool.query(sqlSelectFacebook, facebookValue);
    const [rows2] = await pool.query(sqlselectUsersApplications, emailvalueUsersApplications);

    if (!rows1[0] && !rows2[0]) {
      const currentDate = new Date();
      const insertCredentialsQuery = "INSERT INTO users_credentials (facebook_id, email, created_at, updated_at) VALUES (?, ?, ?, ?)";
      const credentialsValues = [profile.id, profile.emails[0].value, currentDate, currentDate];

      const result = await pool.query(insertCredentialsQuery, credentialsValues);

      if (result[0].insertId) {
        const usersCredentialsId = result[0].insertId;
        const insertApplicationsQuery = "INSERT INTO users_applications (users_credentials_id, firstname, lastname, email, image, status_confirm_email, facebook_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
        const applicationValues = [
          usersCredentialsId,
          profile.name.givenName,
          profile.name.familyName,
          profile.emails[0].value,
          profile.photos[0].value,
          1,
          profile.emails[0].value,
          currentDate,
          currentDate
        ];

        const result_application = await pool.query(insertApplicationsQuery, applicationValues);

        if (result_application[0].insertId) {

        //เช็คว่า user นี้มี setting รึยัง
        const [isExisting] = await pool.query(`
          SELECT users_applications_id FROM users_applications_settings 
          WHERE users_applications_id = ?
        `, [result_application[0].insertId]);
          

        if (isExisting.length === 0) {
        // Insert Setting ของ User คนใหม่นี้เข้าไป
        await pool.query(
          `
          INSERT INTO users_applications_settings (users_applications_id, notifications_account_email, notifications_account_sms, created_at, updated_at) 
          VALUE (?, ?, ?, now(), now())
          `
          ,[result_application[0].insertId, 1, 1]
        )
        }

        let htmlContent = fs.readFileSync('./formmail/register-gmail-facebook.html', 'utf8')
        
          const mailOptions = {
            from: "JAPANALLPASS <system@japanallpass.com>",
            to: profile.emails[0].value,
            subject :  "ขอบคุณสำหรับการสมัครสมาชิก",
            html: htmlContent
          }

          transporter.sendMail(mailOptions , (error , info)=>{
            if(error){
                res.status(500).json({error : error})
            }else{
                res.status(200).json({status: 'ส่งอีเมลสำเร็จ'});
            }
          })

        }

        return done(null, profile);
      }
    }
    else {
      const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE facebook_email = ? AND deleted_at IS NULL";
      const facebookvalueUsersApplications = [profile.emails[0].value];
      const [rows3] = await pool.query(sqlselectUsersApplications, facebookvalueUsersApplications);

      //In case this facebook linked to any account already
      if(rows3[0]){
        return done(null, profile);
      }

      // In case there is already email and linked to another gmail but its not this gmail (the same email address)
      if(rows2[0].facebook_email && rows2[0].facebook_email !== profile.emails[0].value){
        return done(null, profile);
      }

      //In case there is already email but not link to any facebook (the same email address)
        if (!rows1[0] && rows2[0].email) {
          const currentDate = new Date();
          const insertUpdateCredentialsQuery = `UPDATE users_credentials SET facebook_id= ?, updated_at=? WHERE email = ?`;
          const credentialsValuesUpdate = [profile.id, currentDate , rows2[0].email];
          const [rows3] = await pool.query(insertUpdateCredentialsQuery, credentialsValuesUpdate);

          const insertUpdateApplicationsQuery = `UPDATE users_applications SET facebook_email= ?, updated_at=? WHERE email = ?`;
          const applicationsValuesUpdate = [profile.emails[0].value, currentDate , rows2[0].email];
          const [rows4] = await pool.query(insertUpdateApplicationsQuery, applicationsValuesUpdate);
          return done(null, profile);
        }
        return done(null, profile);
    }
  } catch (error) {
    console.log("Error executing query:", error);
    return done(error);
  }
}));

passport.use('applelogin',new AppleStrategy({
  clientID: process.env.APPLE_CLIENT_ID,
  teamID: process.env.APPLE_TEAM_ID,
  keyID: process.env.APPLE_KEY_ID,
  privateKeyString: process.env.APPLE_PRIVATE_KEY,
  callbackURL: `${process.env.API_WEB_ORIGIN}/api/customer/auth/apple/callback`,
  scope: ['name', 'email'],
  prompt: 'select_account',
}, async (req, accessToken, refreshToken, idToken, profile, cb) => {
  try {

    if (!idToken) {
      return cb(null,  false);
    }

    const decodedToken = jwt.decode(idToken);
    const user_id_apple = decodedToken.sub;
    const user_email_apple = decodedToken.email;

    const sqlselect = "SELECT * FROM users_credentials WHERE apple_id = ? AND deleted_at IS NULL";
    const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL";
    const gmailvalueUsersApplications = [user_email_apple];
    const [rows1] = await pool.query(sqlselect, [user_id_apple]);
    const [rows2] = await pool.query(sqlselectUsersApplications, gmailvalueUsersApplications);

    if (!rows1[0] && !rows2[0]) {
      const currentDate = new Date();
      const insertCredentialsQuery = "INSERT INTO users_credentials (apple_id, email, created_at, updated_at) VALUES (?, ?, ?, ?)";
      const credentialsValues = [user_id_apple, user_email_apple, currentDate, currentDate];

      const result = await pool.query(insertCredentialsQuery, credentialsValues);

      if (result[0].insertId) {
        const usersCredentialsId = result[0].insertId;
        const insertApplicationsQuery = "INSERT INTO users_applications (users_credentials_id, firstname, lastname, email, image, status_confirm_email, apple_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
        const applicationValues = [
          usersCredentialsId,
          null,
          null,
          user_email_apple,
          null,
          1,
          user_email_apple,
          currentDate,
          currentDate
        ];

        const result_application = await pool.query(insertApplicationsQuery, applicationValues);

        if (result_application[0].insertId) {

        //เช็คว่า user นี้มี setting รึยัง
        const [isExisting] = await pool.query(`
          SELECT users_applications_id FROM users_applications_settings 
          WHERE users_applications_id = ?
        `, [result_application[0].insertId]);
          

        if (isExisting.length === 0) {
        // Insert Setting ของ User คนใหม่นี้เข้าไป
        await pool.query(
          `
          INSERT INTO users_applications_settings (users_applications_id, notifications_account_email, notifications_account_sms, created_at, updated_at) 
          VALUE (?, ?, ?, now(), now())
          `
          ,[result_application[0].insertId, 1, 1]
        )
        }

        let htmlContent = fs.readFileSync('./formmail/register-gmail-facebook.html', 'utf8')
        
          const mailOptions = {
            from: "JAPANALLPASS <system@japanallpass.com>",
            to: user_email_apple,
            subject : "ขอบคุณสำหรับการสมัครสมาชิก",
            html: htmlContent
          }
          user_email_apple
          transporter.sendMail(mailOptions , (error , info)=>{
            if(error){
                res.status(500).json({error : error})
            }else{
                res.status(200).json({status: 'ส่งอีเมลสำเร็จ'});
            }
          })
        }
          
        return cb(null, idToken);
        
      }
    } else {
      const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE apple_email = ? AND deleted_at IS NULL";
      const gmailvalueUsersApplications = [user_email_apple];
      const [rows3] = await pool.query(sqlselectUsersApplications, gmailvalueUsersApplications);

      //In case this gmail linked to any account already
      if(rows3[0]){
        return cb(null, idToken);
      }

      // In case there is already email and linked to another gmail but its not this gmail (the same email address)
      if(rows2[0].apple_email && rows2[0].apple_email !== user_email_apple){
        return cb(null, false);
      }

      //In case there is already email but not link to any gmail (the same email address)
      if (rows2[0].email && !rows1[0]) {
        const currentDate = new Date();
        const insertUpdateCredentialsQuery = `UPDATE users_credentials SET apple_id= ?, updated_at=? WHERE email = ?`;
        const credentialsValuesUpdate = [user_id_apple, currentDate, user_email_apple];
        const [rows3] = await pool.query(insertUpdateCredentialsQuery, credentialsValuesUpdate);

        const insertUpdateApplicationsQuery = `UPDATE users_applications SET apple_email= ?, updated_at=? WHERE email = ?`;
          const applicationsValuesUpdate = [user_email_apple, currentDate , currentDate, user_email_apple];
          const [rows4] = await pool.query(insertUpdateApplicationsQuery, applicationsValuesUpdate);
        return cb(null, idToken);
      }
      return cb(null, idToken);
    }
  } catch (error) {
    console.log("Error executing query:", error);
    return cb(null, false);
  }
}));

passport.use('appleloginwindow',new AppleStrategy({
  clientID: process.env.APPLE_CLIENT_ID,
  teamID: process.env.APPLE_TEAM_ID,
  keyID: process.env.APPLE_KEY_ID,
  privateKeyString: process.env.APPLE_PRIVATE_KEY,
  callbackURL: `${process.env.API_WEB_ORIGIN}/api/customer/auth/apple/window/callback`,
  scope: ['name', 'email'],
  prompt: 'select_account',
}, async (req, accessToken, refreshToken, idToken, profile, cb) => {
  try {
    const decodedToken = jwt.decode(idToken);
    const user_id_apple = decodedToken.sub;
    const user_email_apple = decodedToken.email;

    const sqlselect = "SELECT * FROM users_credentials WHERE apple_id = ? AND deleted_at IS NULL";
    const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL";
    const gmailvalueUsersApplications = [user_email_apple];
    const [rows1] = await pool.query(sqlselect, [user_id_apple]);
    const [rows2] = await pool.query(sqlselectUsersApplications, gmailvalueUsersApplications);

    if (!rows1[0] && !rows2[0]) {
      const currentDate = new Date();
      const insertCredentialsQuery = "INSERT INTO users_credentials (apple_id, email, created_at, updated_at) VALUES (?, ?, ?, ?)";
      const credentialsValues = [user_id_apple, user_email_apple, currentDate, currentDate];

      const result = await pool.query(insertCredentialsQuery, credentialsValues);

      if (result[0].insertId) {
        const usersCredentialsId = result[0].insertId;
        const insertApplicationsQuery = "INSERT INTO users_applications (users_credentials_id, firstname, lastname, email, image, status_confirm_email, apple_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
        const applicationValues = [
          usersCredentialsId,
          null,
          null,
          user_email_apple,
          null,
          1,
          user_email_apple,
          currentDate,
          currentDate
        ];

        const result_application = await pool.query(insertApplicationsQuery, applicationValues);

        if (result_application[0].insertId) {

        //เช็คว่า user นี้มี setting รึยัง
        const [isExisting] = await pool.query(`
          SELECT users_applications_id FROM users_applications_settings 
          WHERE users_applications_id = ?
        `, [result_application[0].insertId]);
          

        if (isExisting.length === 0) {
        // Insert Setting ของ User คนใหม่นี้เข้าไป
        await pool.query(
          `
          INSERT INTO users_applications_settings (users_applications_id, notifications_account_email, notifications_account_sms, created_at, updated_at) 
          VALUE (?, ?, ?, now(), now())
          `
          ,[result_application[0].insertId, 1, 1]
        )
        }

        let htmlContent = fs.readFileSync('./formmail/register-gmail-facebook.html', 'utf8')
        
          const mailOptions = {
            from: "JAPANALLPASS <system@japanallpass.com>",
            to: user_email_apple,
            subject : "ขอบคุณสำหรับการสมัครสมาชิก",
            html: htmlContent
          }
          user_email_apple
          transporter.sendMail(mailOptions , (error , info)=>{
            if(error){
                res.status(500).json({error : error})
            }else{
                res.status(200).json({status: 'ส่งอีเมลสำเร็จ'});
            }
          })
        }
          
        return cb(null, idToken);
        
      }
    } else {
      const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE apple_email = ? AND deleted_at IS NULL";
      const gmailvalueUsersApplications = [user_email_apple];
      const [rows3] = await pool.query(sqlselectUsersApplications, gmailvalueUsersApplications);

      //In case this gmail linked to any account already
      if(rows3[0]){
        return cb(null, idToken);
      }

      // In case there is already email and linked to another gmail but its not this gmail (the same email address)
      if(rows2[0].apple_email && rows2[0].apple_email !== user_email_apple){
        return cb(null, false);
      }

      //In case there is already email but not link to any gmail (the same email address)
      if (rows2[0].email && !rows1[0]) {
        const currentDate = new Date();
        const insertUpdateCredentialsQuery = `UPDATE users_credentials SET apple_id= ?, updated_at=? WHERE email = ?`;
        const credentialsValuesUpdate = [user_id_apple, currentDate, user_email_apple];
        const [rows3] = await pool.query(insertUpdateCredentialsQuery, credentialsValuesUpdate);

        const insertUpdateApplicationsQuery = `UPDATE users_applications SET apple_email= ?, updated_at=? WHERE email = ?`;
          const applicationsValuesUpdate = [user_email_apple, currentDate , currentDate, user_email_apple];
          const [rows4] = await pool.query(insertUpdateApplicationsQuery, applicationsValuesUpdate);
        return cb(null, idToken);
      }
      return cb(null, idToken);
    }
  } catch (error) {
    console.log("Error executing query:", error);
    return cb(null, false);
  }
}));

passport.use('applesync', new AppleStrategy({
  clientID: process.env.APPLE_CLIENT_ID,
  teamID: process.env.APPLE_TEAM_ID,
  keyID: process.env.APPLE_KEY_ID,
  privateKeyString: process.env.APPLE_PRIVATE_KEY,
  callbackURL: `${process.env.API_WEB_ORIGIN}/api/customer/sync/apple/callback`,
  scope: ['name', 'email'],
  prompt: 'select_account',
}, async (req, accessToken, refreshToken, idToken, profile, cb) => {
  try {
    if (!idToken) {
      return cb(null, false);
    }

    return cb(null, idToken);

  } catch (error) {
    
    return cb(null, false);
  }
}));