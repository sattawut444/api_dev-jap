const pool = require("../../database/index");
const CryptoJS = require("crypto-js");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const fs = require("fs");
const path = require('path');
const passport = require("passport");
const axios = require('axios');
const { profile } = require("console");
require("../../passport");
const isProduction = process.env.NODE_ENV === "production";

function modDri(numId) {
  const sub1 = numId % 16;
  const sub1Hex = sub1.toString(16).padStart(2, '0').toUpperCase();
  const sub2 = numId % 4096;
  const sub2Hex = sub2.toString(16).padStart(3, '0').toUpperCase();
  const sub3Hex = numId.toString(16).padStart(6, '0').toUpperCase();

  return `${sub1Hex}/${sub2Hex}/${sub3Hex}`;
}

const generateRandomNumber = () => {
  const min = 100000; // minimum 6-digit number
  const max = 999999; // maximum 6-digit number
  const randomNumber = Math.floor(Math.random() * (max - min + 1)) + min;
  return randomNumber
}

const encodeToken = (token) => {
  if (typeof token !== 'string') {
    token = token.toString();
  }
  return Buffer.from(token).toString('base64');
};

const decodeToken = (encodedToken) => {
  return Buffer.from(encodedToken, 'base64').toString('utf-8');
};

function generateRandomString(length = 20) {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let randomString = '';

  for (let i = 0; i < length; i++) {
    const randomIndex = Math.floor(Math.random() * characters.length);
    randomString += characters[randomIndex];
  }

  return randomString;
}

let transporter = nodemailer.createTransport({
  host: "mail.jobbkk.com",
  port: 25,
  secure: false,
  auth: {
    user: "system@japanallpass.com",
    pass: "Njnosxs123!@#",
  },
});

function ensureToken(req, res, next) {
  const bearerHeader = req.headers["authorization"];
  if (typeof bearerHeader !== "undefined") {
    const bearer = bearerHeader.split(" ");
    const bearerToken = bearer[1];
    req.token = bearerToken;
    next();
  } else {
    res.sendStatus(401);
  }
}

const checkConfirmEmailBefore48Hours = async (email) => {
  try {
    // Fetch the created_at date for the given profile_id
    const [user_data] = await pool.query(`
      SELECT created_at, users_applications_id, status_confirm_email FROM users_applications WHERE email = ? AND deleted_at IS NULL
    `, [email]);

    // If no user data is found, return false (as the profile doesn't exist)
    if (user_data.length === 0) {
      return null;
    }

    //If user has verified already
    if (user_data[0].status_confirm_email === 1) {
      return null;
    }

    // Get the created_at timestamp
    const profile_id = user_data[0].users_applications_id;
    const createdAt = new Date(user_data[0].created_at);

    // Get the current time
    const currentTime = new Date();

    // Calculate the time difference in hours
    const timeDifferenceInMilliseconds = currentTime - createdAt;
    const timeDifferenceInHours = timeDifferenceInMilliseconds / (1000 * 60 * 60); // Convert milliseconds to hours

    // Convert milliseconds to days, hours, minutes, and seconds
    const days = Math.floor(timeDifferenceInMilliseconds / (1000 * 60 * 60 * 24)); // Convert to days
    const hours = Math.floor((timeDifferenceInMilliseconds % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)); // Remaining hours
    const minutes = Math.floor((timeDifferenceInMilliseconds % (1000 * 60 * 60)) / (1000 * 60)); // Remaining minutes
    const seconds = Math.floor((timeDifferenceInMilliseconds % (1000 * 60)) / 1000); // Remaining seconds
    const humanReadableTime = `${days} days, ${hours} hours, ${minutes} minutes, ${seconds} seconds`;

    console.log(`check confirming Email's time left of ${email} : ${humanReadableTime}`)

    // Check if the time difference is greater than or equal to 48 hours
    if (timeDifferenceInHours >= 28) {
      // Perform the deletions
      // await pool.query(`DELETE FROM users_credentials WHERE email = ? AND deleted_at IS NULL`, [email]);
      // await pool.query(`DELETE FROM users_applications WHERE email = ? AND deleted_at IS NULL`, [email]);
      // await pool.query(`DELETE FROM users_applications_settings WHERE users_applications_id = ?`, [profile_id]);

      return null; // 48 hours or more have passed
    } else {
      return null; // Less than 48 hours
    }
  } catch (error) {
    console.error("Error checking confirmation time:", error);
    throw error; // Optionally handle the error as needed
  }
};


const custormerController = {
  registerCustomer: async (req, res) => {
    try {
      const { password, email, platform } =
        req.body;

      // เช็คการยืนยันอีเมลภายใน 48 ชั่วโมง
      await checkConfirmEmailBefore48Hours(email)

      const encryptPassword = CryptoJS.AES.encrypt(password.toString(), process.env.SECRETKEY).toString();
      const emailregex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const [rows3, fields3] = await pool.query(
        "SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL",
        [email]
      );
      const [rows4, fields4] = await pool.query(
        "SELECT * FROM users_credentials WHERE email = ? AND deleted_at IS NULL",
        [email]
      );

      const currentDate = new Date();
      // ทำการเพิ่มข้อมูล credentials
      switch (true) {
        case !email:
          res.status(400).json({ message: "กรุณากรอกอีเมล" });
          break;
        case !password:
          res.status(400).json({ message: "กรุณากรอกพาสเวิสด์" });
          break;
        case password.length < 8:
          res.status(400).json({ message: "กรุณากรอกรหัสผ่านอย่างน้อย 8 ตัวขึ้นไป" });
          break;
        case rows3.length > 0 && rows3[0].email === email:
          res.status(400).json({ message: "อีเมลนี้ถูกลงทะเบียนแล้ว" });
          break;
        case rows4 &&
          rows4.length > 0 &&
          rows3 &&
          rows3.length > 0 &&
          rows3[0].email === email:
          res.status(500).json({ message: "อีเมลนี้ถูกลงทะเบียนแล้ว" });
          break;

        default: {
          const insertCredentialsQuery =
            "INSERT INTO users_credentials (email,password,created_at,updated_at) VALUES (?,?,?,?)";
          const credentialsValues = [email, encryptPassword, currentDate, currentDate];
          const credentialsResult = await pool.query(
            insertCredentialsQuery,
            credentialsValues
          );
          if (credentialsResult[0].insertId) {
            const usersCredentialsId = credentialsResult[0].insertId;
            const insertApplicationsQuery =
              "INSERT INTO users_applications (users_credentials_id,email,country_id,created_at,updated_at) VALUES (?,?,?,?,?)";
            const applicationsValues = [
              usersCredentialsId,
              email,
              221,
              currentDate,
              currentDate,
            ];

            const applicationsResult = await pool.query(
              insertApplicationsQuery,
              applicationsValues
            );

            // เช็คว่าเพิ่มข้อมูล applications สำเร็จหรือไม่
            if (applicationsResult[0].insertId) {

              //เช็คว่า user นี้มี setting รึยัง
              const [isExisting] = await pool.query(`
                SELECT users_applications_id FROM users_applications_settings 
                WHERE users_applications_id = ?
              `, [applicationsResult[0].insertId]);


              if (isExisting.length === 0) {
                // Insert Setting ของ User คนใหม่นี้เข้าไป
                await pool.query(
                  `
                INSERT INTO users_applications_settings (users_applications_id, notifications_account_email, notifications_account_sms, created_at, updated_at) 
                VALUE (?, ?, ?, now(), now())
                `
                  , [applicationsResult[0].insertId, 1, 1]
                )
              }

              const reference = generateRandomString(200);
              const payload = {
                profile_id: applicationsResult[0].insertId,
                reference: reference
              };

              const [isPendingExisting] = await pool.query(
                `SELECT * FROM users_applications_confirm_email_pending WHERE users_applications_id = ?`, [applicationsResult[0].insertId]
              )

              if (isPendingExisting.length > 0) {
                //Delete all the remain pending
                await pool.query(
                  `DELETE FROM users_applications_confirm_email_pending WHERE users_applications_id = ?`, [applicationsResult[0].insertId]
                )
              }

              //Insert new pending (result[0].insertId)
              await pool.query(
                `INSERT INTO users_applications_confirm_email_pending (reference, users_applications_id) VALUES (?, ?)`,
                [reference, applicationsResult[0].insertId]
              );

              const tokenJWTencode = jwt.sign(payload, process.env.SECRETKEY);
              const TOKEN = encodeToken(tokenJWTencode);

              let htmlContent = fs.readFileSync(path.join(__dirname + '/../../formmail/register-mail.html'), 'utf8').replace('{website_url}', `${process.env.API_WEB_ORIGIN}`)
                .replace('{TOKEN}', TOKEN)

              const mailOptions = {
                from: "JAPAN ALL PASS <system@japanallpass.com>",
                to: email,
                subject: "ยืนยันอีเมล",
                html: htmlContent
              }

              transporter.sendMail(mailOptions, (error, info) => {
                if (error) {
                  res.status(500).json({ error: error })
                }
              })

              //ทำการ Login ถ้าเป็น website
              // if(platform === "website"){
              //   const userAgent = req.headers["user-agent"];
              //   const xForwardedFor = req.headers['x-forwarded-for']?.split(',')[0] || // Client IP behind a proxy
              //   req.connection.remoteAddress ||  // Standard field
              //   req.socket.remoteAddress ||      // Newer versions of Node.js
              //   req.connection.socket?.remoteAddress || null;  // Compatibility fallback
              //   const realIp = req.headers["x-real-ip"] || req.ip;
              //   const addr = req.headers["remote_addr"];
              //   const currentDatetime = new Date();
              //   const Y = currentDatetime.getFullYear();
              //   const M = ("0" + (currentDatetime.getMonth() + 1)).slice(-2);
              //   const tableName = `log_login_${Y}_${M}`;
              //   const query = `SHOW TABLES LIKE '${tableName}'`;
              //   const [rowsCheckForNewMouth] = await pool.query(query);

              //   if (rowsCheckForNewMouth.length === 0) {
              //     const createTableQuery = `
              //       CREATE TABLE \`${tableName}\` (
              //         id INT(6) UNSIGNED AUTO_INCREMENT PRIMARY KEY,
              //         userAgent VARCHAR(255) NOT NULL,
              //         xForwardedFor VARCHAR(255) NULL,
              //         realIp VARCHAR(255) NOT NULL,
              //         user_id INT(11) NOT NULL,
              //         created_at DATETIME NOT NULL,
              //         updated_at DATETIME NOT NULL
              //       )
              //     `; 
              //     await pool.query(createTableQuery);
              //     console.log(`Table \`${tableName}\` created successfully`);
              //   } else {
              //     console.log(`Table \`${tableName}\` already exists`);
              //   }
              //   req.session.user = email;
              //   req.session.login_id = credentialsResult[0].insertId;
              //   req.session.profile_id= applicationsResult[0].insertId;
              //   req.session.login_channel = "nooxs";

              //   let xForwardedForReserve = "undefined";
              //   const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,xForwardedFor,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?)`;
              //   //const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,user_id,created_at,updated_at) VALUES (?,?,?,?,?)`;
              //   const LogLoginValues = [
              //     userAgent,
              //     realIp,
              //     xForwardedFor || xForwardedForReserve,
              //     credentialsResult[0].insertId,
              //     currentDatetime,
              //     currentDatetime,
              //   ];
              //   // ดำเนินการ query หลังจากส่ง response แล้ว
              //   await pool.query(queryInsert, LogLoginValues);

              //   const currentDate = new Date();

              //   const time = 7 * 24 * 60 * 60 * 1000; // 7 days
              //           res.cookie("expire.at", new Date(currentDate.getTime() + time), {
              //             domain: isProduction ? process.env.DomainConfig " : undefined,
              //             maxAge: time,
              //             httpOnly: false, 
              //             secure: false,
              //           });

              //   req.session.cookie.maxAge = time;
              // }

              res.status(200).json({
                message: "ลงทะเบียนเสร็จสิ้น",
                resultapplicationsResult: applicationsResult,
                resultcredentials: credentialsResult,
              });

            } else {
              res.status(500).json({
                message: "มีข้อผิดพลาดในการเพิ่มข้อมูล applications",
                resultapplicationsResult: applicationsResult,
              });
            }
          } else {
            res.status(500).json({
              message: "มีข้อผิดพลาดในการเพิ่มข้อมูล credentials",
              resultcredentials: credentialsResult,
            });
          }
        }
      }
    } catch (error) {
      console.error("Error executing query:", error);
    }
  },
  sendEmailConfirm: async (req, res) => {
    try {
      const { email } = req.body;

      if (email) {
        const reference = generateRandomString(200);

        const [user_data] = await pool.query(`SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL`, [email])

        if (user_data && user_data.length === 0) {
          return res.status(404).json({ message: "ไม่พบบัญชีนี้อยู่ในระบบ กรุณาสมัครใหม่อีกครั้ง" });
        }

        const userEmail = user_data[0].email;
        const profile_id = user_data[0].users_applications_id;
        const payload = {
          profile_id: profile_id,
          reference: reference
        };

        const [isPendingExisting] = await pool.query(
          `SELECT * FROM users_applications_confirm_email_pending WHERE users_applications_id = ?`, [profile_id]
        )

        if (isPendingExisting.length > 0) {
          //Delete all the remain pending
          await pool.query(
            `DELETE FROM users_applications_confirm_email_pending WHERE users_applications_id = ?`, [profile_id]
          )
        }

        //Insert new pending (result[0].insertId)
        await pool.query(
          `INSERT INTO users_applications_confirm_email_pending (reference, users_applications_id) VALUES (?, ?)`,
          [reference, profile_id]
        );

        const tokenJWTencode = jwt.sign(payload, process.env.SECRETKEY);
        const TOKEN = encodeToken(tokenJWTencode);

        let htmlContent = fs.readFileSync(path.join(__dirname + '/../../formmail/register-mail.html'), 'utf8').replace('{website_url}', `${process.env.API_WEB_ORIGIN}`)
          .replace('{TOKEN}', TOKEN)

        const mailOptions = {
          from: "JAPAN ALL PASS <system@japanallpass.com>",
          to: userEmail,
          subject: "ยืนยันอีเมล",
          html: htmlContent
        }

        transporter.sendMail(mailOptions, (error, info) => {
          if (error) {
            console.log("error :", error);
          } else {
            res.status(200).json({ status: 'ส่งอีเมลสำเร็จ' });
          }
        })
      }
      else {
        req.sessionStore.get(req.sessionID, async (err, sessionData) => {
          if (err) {
            console.error("Error accessing session:", err);
            return res.status(5000).json({ "Internal server error": err });
          }

          if (!sessionData) {
            // If session is not found
            return res.status(404).json("Session not found");
          }

          const reference = generateRandomString(200);
          const userEmail = sessionData.user;
          const payload = {
            profile_id: sessionData.profile_id,
            reference: reference
          };

          const [isPendingExisting] = await pool.query(
            `SELECT * FROM users_applications_confirm_email_pending WHERE users_applications_id = ?`, [sessionData.profile_id]
          )

          if (isPendingExisting.length > 0) {
            //Delete all the remain pending
            await pool.query(
              `DELETE FROM users_applications_confirm_email_pending WHERE users_applications_id = ?`, [sessionData.profile_id]
            )
          }

          //Insert new pending (result[0].insertId)
          await pool.query(
            `INSERT INTO users_applications_confirm_email_pending (reference, users_applications_id) VALUES (?, ?)`,
            [reference, sessionData.profile_id]
          );

          const tokenJWTencode = jwt.sign(payload, process.env.SECRETKEY);
          const TOKEN = encodeToken(tokenJWTencode);

          let htmlContent = fs.readFileSync(path.join(__dirname + '/../../formmail/register-mail.html'), 'utf8').replace('{website_url}', `${process.env.API_WEB_ORIGIN}`)
            .replace('{TOKEN}', TOKEN)

          const mailOptions = {
            from: "JAPAN ALL PASS <system@japanallpass.com>",
            to: userEmail,
            subject: "ยืนยันอีเมล",
            html: htmlContent
          }

          transporter.sendMail(mailOptions, (error, info) => {
            if (error) {
              console.log(error);
            } else {
              res.status(200).json({ status: 'ส่งอีเมลสำเร็จ' });
            }
          })

        });
      }
    }
    catch (error) {
      res.status(500).json({ error: error })
    }
  },
  confirmMail: async (req, res) => {
    try {
      const token = req.params.token;
      const JWTtoken = decodeToken(token);
      let FinalTokenGet = null;

      jwt.verify(JWTtoken, process.env.SECRETKEY, (err, decoded) => {
        if (err) {
          // return res.send('ข้อมูลโทเคนของคุณหมดอายุหรือไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
          res.redirect(`${process.env.Host_web_origin}/verify-email-error`);
        }
        FinalTokenGet = decoded;
      });

      if (!FinalTokenGet) {
        // return res.send('ข้อมูลโทเคนของคุณหมดอายุหรือไม่ถูกต้อง  กรุณาลองใหม่อีกครั้ง');
        res.redirect(`${process.env.Host_web_origin}/verify-email-error`);
      }

      const profile_id = FinalTokenGet.profile_id;
      const statusUpdated = 1;
      const currentDate = new Date();

      const [rowsCheck] = await pool.query(
        'SELECT * FROM users_applications WHERE users_applications_id = ? AND deleted_at IS NULL',
        [profile_id]
      );

      if (rowsCheck.length === 0) {
        // return res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้ที่ถูกระบุไว้' });
        return res.redirect(`${process.env.Host_web_origin}/verify-email-error`);
      }

      await checkConfirmEmailBefore48Hours(rowsCheck[0].email);
      const [rowsCheck2] = await pool.query(
        'SELECT * FROM users_applications WHERE users_applications_id = ? AND deleted_at IS NULL',
        [profile_id]
      );

      if (rowsCheck2.length === 0) {
        // return res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้ที่ถูกระบุไว้' });
        return res.redirect(`${process.env.Host_web_origin}/verify-email-error`);
      }

      if (rowsCheck[0].status_confirm_email === 1) {
        return res.redirect(301, `${process.env.Host_web_origin}/verify-email-success`);
        //  return res.send("อีเมลของลูกค้าได้ถูกยืนยันสำเร็จไปก่อนหน้านี้แล้ว ขอบคุณที่ใช้บริการ")
      }

      const [isPendingExisting] = await pool.query(
        'SELECT * FROM users_applications_confirm_email_pending WHERE reference = ? AND users_applications_id = ?',
        [FinalTokenGet.reference, FinalTokenGet.profile_id]
      );

      if (isPendingExisting.length > 0) {
        const querySelect =
          'UPDATE users_applications SET status_confirm_email = ?, updated_at = ? WHERE users_applications_id = ?';
        const queryValue = [statusUpdated, currentDate, profile_id];
        const [rows1] = await pool.query(querySelect, queryValue);

        if (rows1.affectedRows > 0) {
          await pool.query(
            'DELETE FROM users_applications_confirm_email_pending WHERE users_applications_id = ?',
            [FinalTokenGet.profile_id]
          );
          return res.redirect(`${process.env.Host_web_origin}/verify-email-success`);
        } else {
          return res.status(500).json({ error: 'เกิดข้อผิดพลาดกับเซิร์ฟเวอร์' });
        }
      } else {
        res.redirect(`${process.env.Host_web_origin}/verify-email-error`);
        // return res.send("เกิดช้อผิดพลาดเนื่องจากมีการส่งอีเมลยืนยันฉบับใหม่เข้ามา กรุณาใช้ข้อความจากอีเมลฉบับล่าสุดเพื่อยืนยันอีกครั้ง")
      }
    } catch (error) {
      console.error('Error in confirmMail:', error);
      res.status(500).json({ error: 'เกิดข้อผิดพลาดกับเซิร์ฟเวอร์' });
    }
  },
  sendOTPPhoneConfirm: async (req, res) => {
    const { phoneValue, profile_id } = req.body;
    const OTP = generateRandomNumber();
    const encryptOTP = CryptoJS.AES.encrypt(OTP.toString(), process.env.SECRETKEY).toString();
    const currentDate = new Date();

    if (phoneValue === "") {
      res.status(400).json("โปรดระบุหมายเลขโทรศัพท์")
    }

    if (phoneValue.length !== 10) {
      res.status(400).json("โปรดระบุหมายเลขโทรศัพท์")
    }

    try {

      const querySelect =
        "SELECT * FROM phone_verifications WHERE users_applications_id = ?"
      const selectValue = [
        profile_id,
      ];
      const [rows1] = await pool.query(querySelect, selectValue);

      if (rows1[0]) {
        const insertUpdateValue =
          "UPDATE phone_verifications SET phone_number = ?, OTP = ?, updated_at = ? WHERE users_applications_id = ?"
        const updateValue = [
          phoneValue,
          encryptOTP,
          currentDate,
          profile_id
        ];
        const [updateResult] = await pool.query(insertUpdateValue, updateValue);
        if (updateResult.affectedRows > 0) {
          try {

            const apiUrl = 'https://smsapi-smscloud.eggdigital.com/sms/v2/send';

            await axios.post(apiUrl, {
              "messages": [
                {
                  "destinations": [{ "to": `66${phoneValue.substring(1)}` }],
                  "from": "JAP",
                  "text": `[JAPAN ALL PASS] รหัสยืนยัน: ${OTP} กรุณาใส่รหัสภายใน 5 นาที`
                }
              ]
            }, {
              headers: {
                'Content-Type': 'application/json',
                'x-api-key': process.env.EGGDIGITAL_API_KEY,
              }
            });

            res.status(200).json("ส่ง OTP สำเร็จแล้ว");
          }
          catch (error) {

            console.error('Error sending OTP:', error.message);
            res.status(400).json(`ส่ง OTP ไม่สำเร็จเนื่องจาก : ${error.message}`);

          }
        } else {
          res.status(500).json("เกิดข้อผิดพลาดกับเซิร์ฟเวอร์")
        }

      } else {
        const insertSelect =
          "INSERT INTO phone_verifications (users_applications_id, phone_number, OTP, created_at, updated_at) VALUE (?, ?, ?, ?, ?)"
        const queryValue = [
          profile_id,
          phoneValue,
          encryptOTP,
          currentDate,
          currentDate
        ];
        const result = await pool.query(insertSelect, queryValue);
        if (result[0].insertId) {
          try {

            const apiUrl = 'https://smsapi-smscloud.eggdigital.com/sms/v2/send';

            await axios.post(apiUrl, {
              "messages": [
                {
                  "destinations": [{ "to": `66${phoneValue.substring(1)}` }],
                  "from": "JAP",
                  "text": `[JAPAN ALL PASS] รหัสยืนยัน: ${OTP} กรุณาใส่รหัสภายใน 5 นาที`
                }
              ]
            }, {
              headers: {
                'Content-Type': 'application/json',
                'x-api-key': process.env.EGGDIGITAL_API_KEY,
              }
            });

            res.status(200).json("ส่ง OTP สำเร็จแล้ว");
          }
          catch (error) {

            console.error('Error sending OTP:', error.message);
            res.status(400).json(`ส่ง OTP ไม่สำเร็จเนื่องจาก : ${error.message}`);

          }
        } else {
          res.status(500).json("เกิดข้อผิดพลาดกับเซิร์ฟเวอร์")
        }
      }
    }
    catch (error) {

      console.error('Error sending OTP:', error.message);
      res.status(400).json(`ส่ง OTP ไม่สำเร็จเนื่องจาก : ${error.message}`);

    }

  },
  verifyPhoneConfirm: async (req, res) => {
    const { otpValue, profile_id } = req.body;

    const selectQuery =
      "SELECT * FROM phone_verifications WHERE users_applications_id = ?"
    const selectValue = [
      profile_id,
    ];
    const [rows1] = await pool.query(selectQuery, selectValue);

    if (!rows1[0]) {
      //เช็ค OTP ที่กรอกเข้าไป กับ OTP ในฐานข้อมูล 
      res.status(400).json("รหัสยืนยัน OTP ไม่ถูกต้อง");
    }

    //ทำการเช็ควันหมดอายุโดย ขั้นต้นให้เวลา 5 นาที
    //เปลี่ยน status ถ้าทำสำเร็จ
    if (rows1[0]) {
      const currentTime = new Date();
      // console.log("ระยะเวลาปัจจุบัน :", currentTime);
      // console.log("ระยะเวลาที่อัพเดตล่าสุด :", rows1[0].updated_at);

      const diffMs = currentTime - rows1[0].updated_at;
      const diffMinutes = Math.floor(diffMs / (1000 * 60));
      // console.log("ผ่านมาแล้ว :", diffMinutes + " นาที");

      if (diffMinutes >= 5) {
        const deleteRow = `DELETE FROM phone_verifications WHERE users_applications_id = ?`
        const deleteValue = [profile_id];
        await pool.query(deleteRow, deleteValue);

        res.status(400).json("รหัสยืนยัน OTP ไม่ถูกต้อง");
      } else {
        // res.json('สำเร็จ');  
        const DBotp = rows1[0].OTP;
        const bytes = CryptoJS.AES.decrypt(DBotp.toString(), process.env.SECRETKEY);
        const decryptedOTP = bytes.toString(CryptoJS.enc.Utf8);

        // console.log('OTP ที่ Dcode มาแล้ว :', decryptedOTP);

        if (decryptedOTP === otpValue) {
          //เปลี่ยนสถานะที่ user-applications
          const updateApplicationsPhone =
            "UPDATE users_applications SET tel = ? , status_confirm_phone = ?, updated_at = ? WHERE users_applications_id = ?"
          const updateApplicationsPhoneValue = [
            rows1[0].phone_number,
            1,
            currentTime,
            profile_id
          ];
          const resultUpdatePhone = await pool.query(updateApplicationsPhone, updateApplicationsPhoneValue);
          // console.log(resultUpdatePhone)
          if (resultUpdatePhone[0].affectedRows > 0) {
            //ลบ row ที่ phone-verify
            const deleteRow = `DELETE FROM phone_verifications WHERE users_applications_id = ?`
            const deleteValue = [profile_id];
            const deleteResult = await pool.query(deleteRow, deleteValue);

            if (deleteResult[0].affectedRows > 0) {
              res.status(200).json("สำเร็จ")
            }
            else {
              res.status(500).json("เกิดข้อผิดพลาดกับเซิร์ฟเวอร์");
            }
          }
          else {
            res.status(500).json("เกิดข้อผิดพลาดกับเซิร์ฟเวอร์");
          }

        } else {
          res.status(400).json("รหัสยืนยัน OTP ไม่ถูกต้อง");
        }
      }
    }

  },
  sendEmailResetPassword: async (req, res) => {
    try {
      const { email } = req.body;

      if (!email) {
        res.status(404).json("กรุณาระบุอีเมล");
      }

      const [row1] = await pool.query(
        "SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL",
        [email]
      );

      if (row1[0]) {
        let htmlContent = fs.readFileSync(
          path.join(__dirname + "/../../formmail/forget-password-mail.html"),
          "utf8"
        );

        const reference = generateRandomString(200);
        const payload1 = {
          email: email,
          reference: reference
        };

        const [isPendingExisting] = await pool.query(
          `SELECT * FROM users_applications_reset_password_pending WHERE email = ?`, [email]
        )

        if (isPendingExisting.length > 0) {
          //Delete all the remain pending
          await pool.query(
            `DELETE FROM users_applications_reset_password_pending WHERE email = ?`, [email]
          )
        }

        //Insert new pending (result[0].insertId)
        await pool.query(
          `INSERT INTO users_applications_reset_password_pending (reference, email) VALUES (?, ?)`,
          [reference, email]
        );

        const secretKey = process.env.SECRETKEY;
        const tokenJWTencode = jwt.sign(payload1, secretKey, { expiresIn: "30m" });
        const TOKEN = encodeToken(tokenJWTencode);
        htmlContent = htmlContent
          .replace("{email}", email)
          .replace("{TOKEN}", TOKEN)
          //.replace("{website_url}",process.env.Host_web_origin);
          .replace('{website_url}', process.env.Host_web_origin)
        const mailOptions = {
          from: "JAPAN ALL PASS <system@japanallpass.com>",
          to: row1[0].email,
          subject: "เปลี่ยนรหัสผ่าน",
          html: htmlContent,
        };
        await transporter
          .sendMail(mailOptions)
          .then((response) => {
            res.json({ response, message: "กรุณาตรวจสอบที่อีเมลของท่าน" });
          })
          .catch((err) => {
            res.status(500).json(err);
          });
      } else {
        res.status(404).json("ไม่พบอีเมลในระบบ");
      }

    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err })
    }
  },
  checkReferenceResetPassword: async (req, res) => {
    try {
      const { TOKENObject } = req.body;
      const JWTtoken = decodeToken(TOKENObject.TOKEN.toString());

      // Manually wrapping jwt.verify in a promise
      const verifyToken = (token, secret) => {
        return new Promise((resolve, reject) => {
          jwt.verify(token, secret, (err, decoded) => {
            if (err) {
              return reject(err);
            }
            resolve(decoded);
          });
        });
      };

      let FinalTokenGet;
      try {
        FinalTokenGet = await verifyToken(JWTtoken, process.env.SECRETKEY);
      } catch (err) {
        return res.json({ status: 0 });
      }

      const [isPendingExisting] = await pool.query(
        `SELECT * FROM users_applications_reset_password_pending WHERE reference = ? AND email = ?`,
        [FinalTokenGet.reference, FinalTokenGet.email]
      );

      if (isPendingExisting.length > 0) {
        res.json({ status: 1 });
      } else {
        res.json({ status: 0 });
      }
    } catch (error) {
      console.log(error);
      res.status(500).json({ error: error });
    }
  },
  changePassword: async (req, res) => {
    const { password, confirmPassword, TOKENObject } = req.body
    const encryptPassword = CryptoJS.AES.encrypt(password.toString(), process.env.SECRETKEY).toString();
    const JWTtoken = decodeToken(TOKENObject.TOKEN.toString());
    if (password.length === 0) {
      res.status(400).json({ error: 'คุณไม่ได้ใส่รหัสผ่านใหม่' })
    }

    if (confirmPassword.length === 0) {
      res.status(400).json({ error: 'คุณไม่ได้ยืนยันรหัสผ่าน' })
    }

    if (password !== confirmPassword) {
      res.status(400).json({ error: 'รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน' })
    }

    if (password.length > 0 && confirmPassword.length > 0 && password === confirmPassword) {
      let FinalTokenGet = null;
      jwt.verify(JWTtoken, process.env.SECRETKEY, (err, decoded) => {
        if (err) {
          res.status(400).json({ error: 'ข้อมูลของคุณหมดอายุแล้ว กรุณาลองใหม่อีกครั้ง' })
        } else {
          FinalTokenGet = decoded;
        }
      });

      email = FinalTokenGet.email;
      const currentDate = new Date();
      const querySelect =
        "UPDATE users_credentials SET password = ? , updated_at = ? WHERE email = ? AND deleted_at IS NULL"
      const queryValue = [
        encryptPassword,
        currentDate,
        email
      ];
      const [rows1] = await pool.query(querySelect, queryValue);

      if (rows1.affectedRows > 0) {
        await pool.query(
          `DELETE FROM users_applications_reset_password_pending WHERE email = ?`, [email]
        )
      }

      res.status(200).json(rows1)
    }

  },
  loginCustomer: async (req, res) => {

    const { email, password, platform } = req.body;

    try {

      if (platform === "website") {

        // เช็คการยืนยันอีเมลภายใน 48 ชั่วโมง
        await checkConfirmEmailBefore48Hours(email)

        const querySelect =
          "SELECT * FROM users_credentials WHERE email = ? AND deleted_at IS NULL";
        const queryValue = [email];
        const [rows1] = await pool.query(querySelect, queryValue);
        // console.log(rows1)
        if (rows1.length === 0) {

          return res.status(401).json({ message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });

        }
        else if (!rows1[0].password) {
          return res.status(401).json({ message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
        }
        else {

          const bytes = CryptoJS.AES.decrypt(rows1[0].password.toString(), process.env.SECRETKEY);
          const decryptedPassword = bytes.toString(CryptoJS.enc.Utf8);

          if (decryptedPassword !== password) {
            return res.status(401).json({ message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
          }

        }

        const querySelectSApplications =
          "SELECT * FROM users_applications WHERE users_credentials_id = ? AND deleted_at IS NULL";
        const queryValueApplications = [rows1[0].users_credentials_id];
        const [rows2] = await pool.query(
          querySelectSApplications,
          queryValueApplications
        );
        // console.log(rows2)
        if (rows2.length === 0) {
          return res.status(401).json({ message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
        }

        //เช็คว่ายืนยันอีเมลรึยัง
        if (rows2[0].status_confirm_email === 0) {
          return res.status(400).json({ warning: true, message: "ยังไม่ได้ยืนยันอีเมล" })
        }

        const userAgent = req.headers["user-agent"];
        const xForwardedFor = req.headers['x-forwarded-for']?.split(',')[0] || // Client IP behind a proxy
          req.connection.remoteAddress ||  // Standard field
          req.socket.remoteAddress ||      // Newer versions of Node.js
          req.connection.socket?.remoteAddress || null;  // Compatibility fallback
        const realIp = req.headers["x-real-ip"] || req.ip;
        const addr = req.headers["remote_addr"];
        const currentDatetime = new Date();
        const Y = currentDatetime.getFullYear();
        const M = ("0" + (currentDatetime.getMonth() + 1)).slice(-2);
        const tableName = `log_login_${Y}_${M}`;
        const query = `SHOW TABLES LIKE '${tableName}'`;
        const [rowsCheckForNewMouth] = await pool.query(query);

        if (rowsCheckForNewMouth.length === 0) {
          const createTableQuery = `
          CREATE TABLE \`${tableName}\` (
            id INT(6) UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            userAgent VARCHAR(255) NOT NULL,
            xForwardedFor VARCHAR(255) NULL,
            realIp VARCHAR(255) NOT NULL,
            user_id INT(11) NOT NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL
          )
        `;
          await pool.query(createTableQuery);
          // console.log(`Table \`${tableName}\` created successfully`);
        } else {
          // console.log(`Table \`${tableName}\` already exists`);
        }
        const email1 = rows1[0].email;
        req.session.user = email1;
        req.session.login_id = rows1[0].users_credentials_id;
        req.session.profile_id = rows2[0].users_applications_id;
        req.session.login_channel = "nooxs";

        const payload1 = {
          username: rows1[0].email,
          password: rows1[0].password,
          users_credentials_id: rows1[0].users_credentials_id,
          firstname: rows2[0].firstname,
          lastname: rows2[0].lastname,
        };

        const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,xForwardedFor,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?)`;
        //const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,user_id,created_at,updated_at) VALUES (?,?,?,?,?)`;
        const LogLoginValues = [
          userAgent,
          realIp,
          xForwardedFor,
          rows1[0].users_credentials_id,
          currentDatetime,
          currentDatetime,
        ];
        // ดำเนินการ query หลังจากส่ง response แล้ว
        await pool.query(queryInsert, LogLoginValues);

        res
          .status(200)
          .json({
            message: "Login successful",
            sessionID: req.sessionID,
            message2: req.session.user,
          });
      }

    } catch (error) {
      if (!res.headersSent) {
        res.status(500).json({
          message: "เกิดข้อผิดพลาดเกี่ยวกับการส่งข้อมูล",
          error,
        });
      } else {
        res.status(500).json({ message: "เกิดข้อผิดพลาดเกี่ยวกับเซิร์ฟเวอร์" });
      }
    }

    if (platform === "mobile") {

      try {
        const querySelect =
          "SELECT * FROM users_credentials WHERE email = ? AND deleted_at IS NULL";
        const queryValue = [email];
        const [rows1] = await pool.query(querySelect, queryValue);
        // console.log(rows1)
        if (rows1.length === 0) {

          return res.status(401).json({ message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });

        }
        else if (!rows1[0].password) {
          return res.status(401).json({ message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
        }
        else {
          // console.log(rows1[0].password)
          const bytes = CryptoJS.AES.decrypt(rows1[0].password.toString(), process.env.SECRETKEY);
          const decryptedPassword = bytes.toString(CryptoJS.enc.Utf8);

          if (decryptedPassword !== password) {
            return res.status(401).json({ message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
          }

        }

        const querySelectSApplications =
          "SELECT * FROM users_applications WHERE users_credentials_id = ? AND deleted_at IS NULL";
        const queryValueApplications = [rows1[0].users_credentials_id];
        const [rows2] = await pool.query(
          querySelectSApplications,
          queryValueApplications
        );

        if (rows2.length === 0) {
          return res.status(401).json({ message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
        }

        //เช็คว่ายืนยันอีเมลรึยัง
        if (rows2[0].status_confirm_email === 0) {
          return res.status(200).json({ warning: true, message: "ยังไม่ได้ยืนยันอีเมล" })
        }

        const payload1 = {
          email: rows1[0].email,
          password: rows1[0].password,
          users_credentials_id: rows1[0].users_credentials_id,
          profile_id: rows2[0].users_applications_id
        };

        const secretKey = process.env.SECRETKEY;
        const token = jwt.sign(payload1, secretKey, { expiresIn: "30d" });

        res.json({
          tokenJWT: token,
          profile_id: rows2[0].users_applications_id,
          login_channel: "nooxs"
        });

      }
      catch (error) {
        console.log(error)
        res.status(500).json({ message: "เกิดข้อผิดพลาดเกี่ยวกับเซิร์ฟเวอร์", error });
      }
    }
  },
  deleteCustomer: async (req, res) => {
    try {
      ensureToken(req, res, async () => {
        try {
          const token = req.token;
          const secretKey = process.env.SECRETKEY;
          const decoded = jwt.verify(token, secretKey);
          const DeleteCredentialsQuery =
            "DELETE FROM users_credentials WHERE users_credentials_id = ? ";
          const DeleteCredentialsValue = [decoded.users_credentials_id];
          const deleteCredentialResult = await pool.query(
            DeleteCredentialsQuery,
            DeleteCredentialsValue
          );
          if (deleteCredentialResult[0].insertId === 0) {
            const DeleteApplicationsQuery =
              "DELETE FROM users_applications WHERE users_credentials_id = ? ";
            const DeleteApplicationsValue = [decoded.users_credentials_id];
            const deleteApplicationsResult = await pool.query(
              DeleteApplicationsQuery,
              DeleteApplicationsValue
            );
            if (deleteApplicationsResult[0].insertId === 0) {
              res.json({
                message: "ลบข้อมูลเสร็จสิ้น",
                deleteApplicationsResult: deleteApplicationsResult,
                deleteCredentialResult: deleteCredentialResult,
              });
            } else {
              res.status(500).json({
                error: "มีข้อผิดพลาดในการเพิ่มข้อมูล deleteapplications",
                deleteApplicationsResult: deleteApplicationsResult,
              });
            }
          } else {
            res.status(500).json({
              error: "มีข้อผิดพลาดในการเพิ่มข้อมูล deletecredentials",
              deleteCredentialResult: deleteCredentialResult,
            });
          }
        } catch (error) {
          console.log("Error executing query:", error);
          res.status(500).json({ error: "Internal Server Error" });
        }
      });
    } catch {
      console.error("Error executing query:", error);
    }
  },
  getCustomer: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        // console.log(sessionData)

        // fetching user Info from tabel
        const profile_id = sessionData.profile_id
        const updateQuery =
          `SELECT users_applications.*, country.country_name as countryName, country.country_id as countryID, prefix.prefix_id as prefixID, prefix.name as ThaiPrefix, prefix.name_en as EngPrefix, point
          FROM users_applications 
          LEFT JOIN country on country.country_id = users_applications.country_id  
          LEFT JOIN prefix on prefix.prefix_id = users_applications.prefix_id
          WHERE users_applications_id = ? AND deleted_at IS NULL`;
        const updateValues = [profile_id]

        const userInfoRawData = await pool.query(updateQuery, updateValues);
        const userLastGet = userInfoRawData[0]

        const [trip_planner_count] = await pool.query(
          'SELECT COUNT(*) as trip_planner_count FROM trip_planner WHERE user_id = ?',
          [profile_id]
        );

        if (userLastGet[0]) {
          res.status(200).json({
            login_channel: sessionData.login_channel,
            profile_id: profile_id,
            countryID: userLastGet[0].countryID,
            prefixID: userLastGet[0].prefixID,
            ThaiPrefix: userLastGet[0].ThaiPrefix,
            EngPrefix: userLastGet[0].EngPrefix,
            firstname: userLastGet[0].firstname,
            lastname: userLastGet[0].lastname,
            email: userLastGet[0].email,
            tel: userLastGet[0].tel,
            status_confirm_email: userLastGet[0].status_confirm_email,
            status_confirm_phone: userLastGet[0].status_confirm_phone,
            google_email: userLastGet[0].google_email,
            facebook_email: userLastGet[0].facebook_email,
            apple_email: userLastGet[0].apple_email,
            birthday: userLastGet[0].birthday,
            tel: userLastGet[0].tel,
            image: userLastGet[0].image,
            countryName: userLastGet[0].countryName,
            point: userLastGet[0].point,
            trip_planner_count: trip_planner_count[0].trip_planner_count
          })
        } else {
          res.status(404).json({ error: "data not found" });
        }
      });

    } catch (error) {
      res.status(500).json({ error: "Internal Server Error" });
    }
  },
  updateCustomer: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        const { prefixID, firstname, lastname, birthday, countryID } =
          req.body;

        const profile_id = sessionData.profile_id;


        const currentDate = new Date();
        const updateQuery =
          "UPDATE users_applications SET prefix_id=?, firstname = ?, lastname = ?, birthday = ?, country_id = ? ,updated_at = ? WHERE users_applications_id = ?";
        const updateValues = [
          prefixID,
          firstname.length > 0 ? firstname : null,
          lastname.length > 0 ? lastname : null,
          birthday,
          countryID,
          currentDate,
          profile_id
        ];
        const vertifyQuary = await pool.query(updateQuery, updateValues);
        res.status(200).json({ success: vertifyQuary });
      });

    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json("Internal Server Error");
    }
  },
  updateCustomerImage: async (req, res) => {
    try {

      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        // Check if a file was uploaded
        if (!req.file) {
          return res.status(400).json({ message: 'No file uploaded' });
        }

        const id = sessionData.profile_id; // Extract the ID from the request parameters

        // Fetch the current image URL from the database
        const [existingImageResult] = await pool.query(
          `SELECT image FROM users_applications WHERE users_applications_id = ?`,
          [id]
        );

        if (existingImageResult.length === 0) {
          return res.status(404).json({ message: 'User not found' });
        }

        const existingImageUrl = existingImageResult[0].image;
        if (existingImageUrl) {
          // Replace the virtual path /public-images with the actual path /public/images
          const relativePath = existingImageUrl.replace('/public-images', '/public/images');
          const existingImagePath = path.join(__dirname, '..', '..', relativePath);
          // console.log(existingImagePath)
          // Check if the file exists and delete it
          if (fs.existsSync(existingImagePath)) {
            fs.unlinkSync(existingImagePath); // Delete the file
          }
        }

        // Construct the new image URL based on the generated directory
        const imageUrl = `/public-images/user_profile/${modDri(id)}/${req.file.filename}`;

        // Save or update the new image URL in the database
        const [result] = await pool.query(
          `UPDATE users_applications SET image = ? WHERE users_applications_id = ?`,
          [imageUrl, id]
        );

        // Check if the update was successful
        if (result.affectedRows === 0) {
          return res.status(404).json({ message: 'Update failed' });
        }

        // Respond with success and the new image URL
        res.status(200).json({
          message: 'Image uploaded, old image deleted, and new image saved successfully',
          imageUrl: imageUrl
        });

      });

    } catch (error) {
      console.error('Error handling request:', error);
      res.status(500).json({ error: 'Failed to handle request' });
    }
  },
  cancelSyncGoogle: async (req, res) => {
    try {

      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        // fetching user Info from tabel
        const profile_id = sessionData.profile_id
        const selectQuery =
          `SELECT * FROM users_applications WHERE users_applications_id = ?`
        const valueQuery = [profile_id]
        const [rows1] = await pool.query(selectQuery, valueQuery);

        if (rows1.length > 0) {

          const currentDate = new Date();
          const applicationsUpdateQuery =
            "UPDATE users_applications SET google_email = NULL, updated_at = ? WHERE users_credentials_id = ?";
          const applicationsUpdateValues = [
            currentDate,
            rows1[0].users_credentials_id
          ];

          const credentialsUpdateQuery =
            "UPDATE users_credentials SET google_id = NULL, updated_at = ? WHERE users_credentials_id = ?";
          const credentialsUpdateValues = [
            currentDate,
            rows1[0].users_credentials_id
          ];

          const credentialsResult = await pool.query(credentialsUpdateQuery, credentialsUpdateValues);
          const applicationsResult = await pool.query(applicationsUpdateQuery, applicationsUpdateValues);

          if (applicationsResult[0].affectedRows > 0 && credentialsResult[0].affectedRows > 0) {
            res.json("สำเร็จ")
          } else {
            // console.log(credentialsResult)
            // console.log(applicationsResult)
            res.status(500).json("เกิดข้อผิดพลาดในการยกเลิกการซิงค์ข้อมูล");
          }

        }

      })

    }
    catch (error) {
      console.log(error)
      res.status(500).json(error.message);
    }
  },
  cancelSyncFacebook: async (req, res) => {

    try {

      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        // fetching user Info from tabel
        const profile_id = sessionData.profile_id
        const selectQuery =
          `SELECT * FROM users_applications WHERE users_applications_id = ?`
        const valueQuery = [profile_id]
        const [rows1] = await pool.query(selectQuery, valueQuery);

        if (rows1.length > 0) {

          const currentDate = new Date();
          const applicationsUpdateQuery =
            "UPDATE users_applications SET facebook_email = NULL, updated_at = ? WHERE users_credentials_id = ?";
          const applicationsUpdateValues = [
            currentDate,
            rows1[0].users_credentials_id
          ];

          const credentialsUpdateQuery =
            "UPDATE users_credentials SET facebook_id = NULL, updated_at = ? WHERE users_credentials_id = ?";
          const credentialsUpdateValues = [
            currentDate,
            rows1[0].users_credentials_id
          ];

          const credentialsResult = await pool.query(credentialsUpdateQuery, credentialsUpdateValues);
          const applicationsResult = await pool.query(applicationsUpdateQuery, applicationsUpdateValues);

          if (applicationsResult[0].affectedRows > 0 && credentialsResult[0].affectedRows > 0) {
            res.json("สำเร็จ")
          } else {
            // console.log(credentialsResult)
            // console.log(applicationsResult)
            res.status(500).json("เกิดข้อผิดพลาดในการยกเลิกการซิงค์ข้อมูล");
          }

        }

      });

    }
    catch (error) {
      console.log(error)
      res.status(500).json(error.message);
    }

  },
  cancelSyncApple: async (req, res) => {
    try {

      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        // fetching user Info from tabel
        const profile_id = sessionData.profile_id
        const selectQuery =
          `SELECT * FROM users_applications WHERE users_applications_id = ?`
        const valueQuery = [profile_id]
        const [rows1] = await pool.query(selectQuery, valueQuery);

        if (rows1.length > 0) {

          const currentDate = new Date();
          const applicationsUpdateQuery =
            "UPDATE users_applications SET apple_email = NULL, updated_at = ? WHERE users_credentials_id = ?";
          const applicationsUpdateValues = [
            currentDate,
            rows1[0].users_credentials_id
          ];

          const credentialsUpdateQuery =
            "UPDATE users_credentials SET apple_id = NULL, updated_at = ? WHERE users_credentials_id = ?";
          const credentialsUpdateValues = [
            currentDate,
            rows1[0].users_credentials_id
          ];

          const credentialsResult = await pool.query(credentialsUpdateQuery, credentialsUpdateValues);
          const applicationsResult = await pool.query(applicationsUpdateQuery, applicationsUpdateValues);

          if (applicationsResult[0].affectedRows > 0 && credentialsResult[0].affectedRows > 0) {
            res.json("สำเร็จ")
          } else {
            // console.log(credentialsResult)
            // console.log(applicationsResult)
            res.status(500).json("เกิดข้อผิดพลาดในการยกเลิกการซิงค์ข้อมูล");
          }

        }

      })

    }
    catch (error) {
      console.log(error)
      res.status(500).json(error.message);
    }
  },
  forgetPassword: async (req, res) => {
    const { token } = req.body;

    try {
      const secretKey = process.env.SECRETKEY;
      // console.log(secretKey, "secretKey");
      const decoded = jwt.verify(token, secretKey);
      // console.log(decoded, "decoded");
      const currentDate = new Date();
      const newPassword =
        "UPDATE users_credentials SET password = ? ,updated_at = ?    WHERE email = ?";
      const updateValues = [decoded.newpassword, currentDate, decoded.email];
      const vertifyQuary = await pool.query(newPassword, updateValues);
      res.status(200).json({ สำเร๋จ: vertifyQuary });
    } catch (err) {
      res.status(500).json({ error: "Internal Server Error", err });
    }
  },
  loginfailedByGoogle: (req, res) => {
    res.send("Error");
  },

  loginAuthByGoogle: (req, res) => {
    passport.authenticate("google", { scope: ["email", "profile"] });

  },
  loginSuccessByGoogle: (req, res) => {

    if (req.user) {

      const secretKey = process.env.SECRETKEY;
      const token = jwt.sign(req.user, secretKey, { expiresIn: "1d" });
      res.status(200).json({ token: token });

    } else {
      res.status(400).json({ message: "Not Authorized" });
    }
  },
  getProfile: (req, res) => {

  },
  editUserPassword: (req, res) => { },
  getUserAll: (req, res) => { },

  getPassword: (req, res) => {
    try {
      const { password } = req.body;
      const encryptPassword = CryptoJS.AES.encrypt(password.toString(), process.env.SECRETKEY).toString();

      res.json({ encryptPassword });
    }
    catch (error) {
      console.log(error)
      res.status(500).json(error.message);
    }
  },

  AddTransfers: (req, res) => {
    const { user_id, full_name, address, bank_name, account_number, email } = req.body;
    // Create a current date timestamp
    const currentDate = new Date();
    try {
      // Add missing values in the INSERT query
      pool.query(
        `INSERT INTO users_applications_transfers (users_applications_id, full_name, address, bank_name, account_number, email, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user_id,
          full_name,
          address,
          bank_name,
          account_number,
          email,
          currentDate,
          currentDate
        ]
      );

      // Return success response
      res.status(200).json({ message: 'Transfer record added successfully' });

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },

  Getbanks: async (req, res) => {
    try {
      // ใช้ await กับ pool.query เพื่อดึงข้อมูลจากตาราง banks
      const [rows] = await pool.query('SELECT * FROM banks');

      // ส่งข้อมูลที่ได้เป็น JSON response
      res.json({ data: rows });

    } catch (error) {
      // จับ error และส่ง response กลับด้วย status 500
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },

  GetTransfersForUserId: async (req, res) => {
    const { user_id } = req.body;

    try {
      // ใช้ await กับ pool.query เพื่อดึงข้อมูลจากตาราง users_applications_transfers
      const [rows] = await pool.query('SELECT * FROM users_applications_transfers WHERE users_applications_id = ?', [user_id]);

      // ส่งข้อมูลที่ได้ในรูปแบบ JSON
      res.json({ data: rows });

    } catch (error) {
      // จับข้อผิดพลาดและส่ง response กลับด้วยสถานะ 500
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },

  GetNumberWithdrawals: async (req, res) => {
    try {
      const [rows] = await pool.query('SELECT * FROM `withdrawals` ORDER BY `withdrawals`.`number_withdrawals` DESC');
      let result;

      if (rows.length > 0) {
        const number_withdrawals = rows[0].number_withdrawals;
        result = number_withdrawals.replace("XS", ""); // Remove "XS"

        result = (parseInt(result, 10) + 1).toString().padStart(7, '0'); // Add 1 and pad to 7 digits
      } else {
        result = "0000001"; // If no records, start from "0000001"
      }

      // Send the result with the "XS" prefix
      res.json({ data: "XS" + result });

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  addSettingDefaultEveryAccount: async (req, res) => {
    try {
      const [every_account_id] = await pool.query(
        `
        SELECT users_applications_id FROM users_applications
        `
      )

      for (const user of every_account_id) {
        const [isExisting] = await pool.query(`
          SELECT users_applications_id FROM users_applications_settings 
          WHERE users_applications_id = ?
        `, [user.users_applications_id]);

        if (isExisting.length === 0) {
          await pool.query(
            `
          INSERT INTO users_applications_settings (users_applications_id, notifications_account_email, notifications_account_sms, created_at, updated_at) 
          VALUE (?, ?, ?, now(), now())
          `
            , [user.users_applications_id, 1, 1]
          )
        }
      }


      res.json({
        status: "success"
      });

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }

  },
  getCustomerSetting: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        // fetching user Info from tabel
        const profile_id = sessionData.profile_id;
        // const profile_id = 1;


        const [account_setting] = await pool.query(
          `
        SELECT * FROM users_applications_settings
        WHERE users_applications_id = ?
        `, [profile_id]
        )

        res.json({
          data: account_setting
        })

      });

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  updateCustomerSetting: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        // fetching user Info from tabel
        const profile_id = sessionData.profile_id;
        // const profile_id = 1;
        const {
          news_promotions_email,
          news_promotions_sms,
          notifications_email,
          notifications_sms,
          notifications_account_email,
          notifications_account_sms,
        } = req.body;


        await pool.query(
          `
          UPDATE users_applications_settings
          SET news_promotions_email = ?, 
              news_promotions_sms = ?, 
              notifications_email = ?, 
              notifications_sms = ?, 
              notifications_account_email = ?, 
              notifications_account_sms = ?, 
              updated_at = now()
          WHERE users_applications_id = ?
          `,
          [
            news_promotions_email,
            news_promotions_sms,
            notifications_email,
            notifications_sms,
            notifications_account_email,
            notifications_account_sms,
            profile_id,
          ]
        );

        res.json({
          status: "success"
        })

      });

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }

  },
  addTraveler: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        const profile_id = sessionData.profile_id;

        const {
          firstname, lastname, firstname_passport, lastname_passport, country_passport_id,
          prefix_id, gender_id, birthday, passport, is_booker, status_full
        } = req.body;

        const { address, province_id, district_id, amphur_id, postal_code } = req.body;
        const { country_code, tel, email } = req.body;
        const { verifyDocument } = req.body;

        // Inserting Traveler Data
        const [result_travelers] = await pool.query(
          `INSERT INTO users_applications_travelers 
           (users_applications_id, firstname, lastname, firstname_passport, lastname_passport,
            country_passport_id, prefix_id, gender_id, birthday, passport, is_booker, status_full, created_at, updated_at) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), now())`,
          [profile_id, firstname, lastname, firstname_passport, lastname_passport, country_passport_id,
            prefix_id, gender_id, birthday, passport, is_booker, status_full]
        );

        if (result_travelers.insertId) {
          // Inserting Address Data
          const [result_travelers_address] = await pool.query(
            `INSERT INTO users_applications_travellers_address 
             (traveler_id, address, province_id, district_id, amphur_id, postal_code, created_at, updated_at) 
             VALUES (?, ?, ?, ?, ?, ?, now(), now())`,
            [result_travelers.insertId, address, province_id, district_id, amphur_id, postal_code]
          );

          if (result_travelers_address.insertId) {
            // Inserting Contact Data
            const [result_travelers_contact] = await pool.query(
              `INSERT INTO users_applications_travelers_contact 
               (traveler_id, country_code, tel, email, created_at, updated_at) 
               VALUES (?, ?, ?, ?, now(), now())`,
              [result_travelers.insertId, country_code, tel, email]
            );

            if (result_travelers_contact.insertId && verifyDocument && verifyDocument.length > 0) {
              // Inserting Document Authentication Data
              for (const doc of verifyDocument) {
                await pool.query(
                  `INSERT INTO users_applications_travelers_authentication 
                   (traveler_id, id_card, expiration_date, issue_date, card_issue_location, created_at, updated_at) 
                   VALUES (?, ?, ?, ?, ?, now(), now())`,
                  [result_travelers.insertId, doc.id_card, doc.expiration_date, doc.issue_date, doc.card_issue_location]
                );
              }
            }

            res.json({ status: "success" });
          } else {
            res.status(500).json({ message: "Error inserting traveler address" });
          }
        } else {
          res.status(500).json({ message: "Error inserting traveler" });
        }
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  getTraveler: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        const profile_id = sessionData.profile_id;
        // const profile_id = 1;

        const [result] = await pool.query(
          `
           SELECT 
          t.*, 
          a.address, a.province_id, a.district_id, a.amphur_id, a.postal_code,
          c.country_code, c.tel, c.email,
          JSON_ARRAYAGG(
            JSON_OBJECT(
              'id_card', d.id_card,
              'expiration_date', d.expiration_date,
              'issue_date', d.issue_date,
              'card_issue_location', d.card_issue_location
            )
          ) AS authentication_docs
        FROM users_applications_travelers t
        LEFT JOIN users_applications_travellers_address a ON t.traveler_id = a.traveler_id
        LEFT JOIN users_applications_travelers_contact c ON t.traveler_id = c.traveler_id
        LEFT JOIN users_applications_travelers_authentication d ON t.traveler_id = d.traveler_id
        WHERE t.users_applications_id = ?
        AND t.deleted_at IS NULL
        GROUP BY t.traveler_id
        ORDER BY t.updated_at DESC
          `,
          [profile_id]
        );

        res.json({
          data: result
        })

      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  deleteTraveler: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        const profile_id = sessionData.profile_id;
        const traveler_id = req.body.traveler_id; // Assuming you are passing traveler_id in the URL

        // Delete the traveler itself
        const [result] = await pool.query(
          `UPDATE users_applications_travelers SET deleted_at = NOW()
           WHERE users_applications_id = ? AND traveler_id = ?`,
          [profile_id, traveler_id]
        );

        if (result.affectedRows > 0) {
          res.json({ status: "success" });
        } else {
          res.status(404).json({ message: "Traveler not found" });
        }
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  updateTraveler: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        const profile_id = sessionData.profile_id;
        const traveler_id = req.params.traveler_id; // Assuming traveler_id is passed in the URL

        const { firstname, lastname, firstname_passport, lastname_passport, country_passport_id,
          prefix_id, gender_id, birthday, passport, is_booker, status_full } = req.body;

        const { address, province_id, district_id, amphur_id, postal_code } = req.body;
        const { country_code, tel, email } = req.body;
        const { verifyDocument } = req.body;

        // Update traveler basic info
        await pool.query(
          `UPDATE users_applications_travelers 
           SET firstname = ?, lastname = ?, firstname_passport = ?, lastname_passport = ?, 
               country_passport_id = ?, prefix_id = ?, gender_id = ?, birthday = ?, 
               passport = ?, is_booker = ?, status_full = ?, updated_at = now()
           WHERE users_applications_id = ? AND traveler_id = ?`,
          [firstname, lastname, firstname_passport, lastname_passport, country_passport_id,
            prefix_id, gender_id, birthday, passport, is_booker, status_full, profile_id, traveler_id]
        );

        // Update traveler address
        await pool.query(
          `UPDATE users_applications_travellers_address 
           SET address = ?, province_id = ?, district_id = ?, amphur_id = ?, postal_code = ?, updated_at = now()
           WHERE traveler_id = ?`,
          [address, province_id, district_id, amphur_id, postal_code, traveler_id]
        );

        // Update traveler contact info
        await pool.query(
          `UPDATE users_applications_travelers_contact 
           SET country_code = ?, tel = ?, email = ?, updated_at = now()
           WHERE traveler_id = ?`,
          [country_code, tel, email, traveler_id]
        );

        // Delete Previous document authentication
        await pool.query(
          `DELETE FROM users_applications_travelers_authentication 
          WHERE traveler_id = ?`,
          [traveler_id]
        );

        // Insert new traveler document authentication if provided
        if (verifyDocument && verifyDocument.length > 0) {
          for (const doc of verifyDocument) {
            await pool.query(
              `INSERT INTO users_applications_travelers_authentication 
              (traveler_id, id_card, expiration_date, issue_date, card_issue_location, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, now(), now())`,
              [traveler_id, doc.id_card, doc.expiration_date, doc.issue_date, doc.card_issue_location]
            );
          }
        }

        res.json({ status: "success" });
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  addAddress: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        const profile_id = sessionData.profile_id;

        const { is_default, firstname, lastname, address, province_id, district_id, amphur_id, postal_code, tel } = req.body;

        if (is_default) {
          const [is_default_existing] = await pool.query(
            `SELECT * FROM users_applications_address WHERE users_applications_id = ? AND is_default = ?`,
            [profile_id, 1]
          );

          if (is_default_existing.length > 0) {
            await pool.query(
              `UPDATE users_applications_address 
               SET is_default = ? 
               WHERE users_applications_id = ? AND is_default = ?`,
              [0, profile_id, 1]
            );
          }
        }

        // Inserting Address Data
        await pool.query(
          `INSERT INTO users_applications_address 
             (users_applications_id, is_default, firstname, lastname, address, province_id, district_id, amphur_id, postal_code, tel, created_at, updated_at) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), now())`,
          [profile_id, is_default, firstname, lastname, address, province_id, district_id, amphur_id, postal_code, tel]
        );

        res.json({ status: "success" });
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  getAddress: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        const profile_id = sessionData.profile_id;
        // const profile_id = 1;

        const [result] = await pool.query(
          `
        SELECT * FROM users_applications_address
        WHERE users_applications_id = ?
        ORDER BY updated_at DESC
          `,
          [profile_id]
        );

        for (const row of result) {
          row.province = null;
          row.amphur = null;
          row.district = null;

          const [result_province] = await pool.query(
            `SELECT * FROM province WHERE province_id = ?`
            , [row.province_id]
          )
          const [result_amphur] = await pool.query(
            `SELECT * FROM amphur WHERE amphur_id  = ?`
            , [row.amphur_id]
          )
          const [result_district] = await pool.query(
            `SELECT * FROM district WHERE district_id  = ?`
            , [row.district_id]
          )

          row.province = result_province[0];
          row.amphur = result_amphur[0];
          row.district = result_district[0];

        }

        // console.log(result)

        res.json({
          data: result
        })

      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  updateAddress: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        const profile_id = sessionData.profile_id;
        const users_applications_address_id = req.params.users_applications_address_id; // Assuming traveler_id is passed in the URL

        const { is_default, firstname, lastname, address, province_id, district_id, amphur_id, postal_code, tel } = req.body;

        if (is_default) {
          const [is_default_existing] = await pool.query(
            `SELECT * FROM users_applications_address WHERE users_applications_id = ? AND is_default = ?`,
            [profile_id, 1]
          );

          if (is_default_existing.length > 0) {
            await pool.query(
              `UPDATE users_applications_address 
               SET is_default = ? 
               WHERE users_applications_id = ? AND is_default = ?`,
              [0, profile_id, 1]
            );
          }
        }

        // Update Address Data
        await pool.query(
          `UPDATE users_applications_address 
             SET 
             is_default = ?, 
             firstname = ?, 
             lastname = ?, 
             address = ?, 
             province_id = ?, 
             district_id = ?, 
             amphur_id = ?, 
             postal_code = ?, 
             tel = ?, 
             updated_at = now()
             WHERE users_applications_id = ? AND users_applications_address_id = ?
             `,
          [is_default, firstname, lastname, address, province_id, district_id, amphur_id, postal_code, tel, profile_id, users_applications_address_id]
        );

        res.json({ status: "success" });
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  deleteAddress: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        const profile_id = sessionData.profile_id;
        const users_applications_address_id = req.body.users_applications_address_id; // Assuming you are passing traveler_id in the URL

        // Delete the address itself
        const [result] = await pool.query(
          `DELETE FROM users_applications_address 
           WHERE users_applications_id = ? AND users_applications_address_id = ?`,
          [profile_id, users_applications_address_id]
        );

        if (result.affectedRows > 0) {
          res.json({ status: "success" });
        } else {
          res.status(404).json({ message: "Address not found" });
        }
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  rememberMe: async (req, res) => {
    try {
      const currentDate = new Date();

      // Check if 'rememberMe' is true in the request body
      if (req.body.rememberMe) {
        const time = 7 * 24 * 60 * 60 * 1000; // 7 days
        res.cookie("expire.at", new Date(currentDate.getTime() + time), {
          domain: isProduction ? process.env.DomainConfig  : undefined,
          maxAge: time,
          httpOnly: false,
          secure: false,
        });

        req.session.cookie.maxAge = time;

      } else {
        const time = 1 * 24 * 60 * 60 * 1000;
        res.cookie("expire.at", new Date(currentDate.getTime() + time), {
          domain: isProduction ? process.env.DomainConfig  : undefined,
          maxAge: time,  // Max age in milliseconds (1 day)
          httpOnly: false,
          secure: false,
        });

        req.session.cookie.maxAge = time;

      }

      const session_id = req.sessionID;
      const user_id = req.session.login_id;
      const insertCredentialsQuery =
        "UPDATE users_credentials SET session_id = ?, updated_at = ? WHERE users_credentials_id = ?";
      const credentialsValues = [session_id, currentDate, user_id];
      await pool.query(
        insertCredentialsQuery,
        credentialsValues
      );

      // Save the session to apply the maxAge change
      req.session.save((err) => {
        if (err) {
          console.error("Failed to save session:", err);
          return res.status(500).json({ status: false, message: "Failed to save session" });
        }
        // Successfully saved session
        res.sendStatus(200);
      });

    } catch (error) {
      // Handle any unexpected errors
      console.error("Error in rememberMe function:", error);
      res.status(500).json({ status: false, message: "Server error" });
    }
  },
  cancelOrder: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          // If session is not found
          return res.status(404).json("Session not found");
        }

        const profile_id = sessionData.profile_id;
        const { order_id } = req.body;

        // Update the order's status to canceled and set the created_at timestamp to the current time
        const [cancel_order] = await pool.query(
          `UPDATE \`order\` SET status_cancel = ?, created_at = NOW() WHERE order_id = ? AND status_cancel = 0`,
          [1, order_id]
        );

        // If no rows were affected, it means the order was either already canceled or not found.
        if (cancel_order.affectedRows === 0) {
          return res.status(400).json({ status: "failed", message: "Order is already canceled or not found." });
        }

        const [order] = await pool.query("SELECT * FROM \`order\` WHERE order_id = ?", [order_id]);

        if (order[0] && order[0].coupons_id) {
          //check how many coupon left
          const [coupon_get] = await pool.query(`SELECT * FROM users_applications_coupons WHERE users_applications_id = ? AND coupons_id = ?`, [profile_id, order[0].coupons_id]);

          if (coupon_get.length > 0) {
            //Return coupon uage by -1 if it already 0 , let it be 0
            const return_coupon_usage = coupon_get[0].usage > 0 ? parseInt(coupon_get[0].usage) - 1 : 0;
            await pool.query(
              `UPDATE users_applications_coupons SET \`usage\` = ?, used_at = ? WHERE users_applications_id = ? AND coupons_id = ?`,
              [return_coupon_usage, null, profile_id, order[0].coupons_id]
            );
          }
        }

        // If the update was successful, respond with a success message.
        res.status(200).json({ status: "success", message: "Order has been successfully canceled." });

      });

    } catch (error) {
      console.error("Error canceling order:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  deleteAccount: async (req, res) => {
    try {
      const { password } = req.body;
      const profile_id = req.params.user_id;

      //Find account
      const [user_info] = await pool.query(`SELECT * FROM users_applications WHERE users_applications_id = ?`, [profile_id]);

      if (user_info.length === 0) {
        return res.status(404).json({ message: "User not found" });
      }

      //Check if password is correct
      const [user_credential] = await pool.query(`
          SELECT * FROM users_credentials WHERE users_credentials_id = ?
        `,
        [user_info[0].users_credentials_id]
      )

      if (user_credential.length === 0) {
        return res.status(404).json({ message: "User not found" });
      }

      const bytes = CryptoJS.AES.decrypt(user_credential[0].password.toString(), process.env.SECRETKEY);
      const decryptedPassword = bytes.toString(CryptoJS.enc.Utf8);

      //if password is wrong
      if (decryptedPassword !== password) {
        return res.status(400).json({ message: "Password is incorrect, please try again" });
      }

      //Delete user application
      const [delete_user_application] = await pool.query(`
          UPDATE users_applications SET google_email = NULL, facebook_email = NULL, deleted_at = NOW() WHERE users_applications_id = ?
        `,
        [profile_id])

      if (delete_user_application.affectedRows > 0) {
        //Delete user crediential
        await pool.query(`
            UPDATE users_credentials SET google_id = NULL, facebook_id = NULL, session_id = NULL, deleted_at = NOW() WHERE users_credentials_id = ?
          `,
          [user_info[0].users_credentials_id])
      }

      //Delete OTP history
      await pool.query(`DELETE FROM user_delete_verifications WHERE users_applications_id = ?`,
        [profile_id])
      res.json({ status: "Delete account success" })

    }
    catch (error) {
      console.error("Error deleting the account:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  deleteAccountSendOTP: async (req, res) => {
    try {
      const { profile_id } = req.body;

      // Check if there is an active OTP and if it has expired
      const [otp_info] = await pool.query(
        `SELECT * FROM user_delete_verifications WHERE users_applications_id = ?`,
        [profile_id]
      );

      if (otp_info.length > 0) {
        const otpTimestamp = new Date(otp_info[0].created_at);
        const now = new Date();
        const diffInMinutes = (now - otpTimestamp) / (1000 * 60); // Convert milliseconds to minutes

        if (diffInMinutes < 5) {
          // OTP is still active
          return res.json({ status: "active", data: otp_info });
        }

        await pool.query(
          `DELETE FROM user_delete_verifications WHERE users_applications_id = ?`,
          [profile_id]
        );

      }

      // Find all emails associated with this account
      const [user_emails] = await pool.query(
        `SELECT email, google_email, facebook_email, apple_email FROM users_applications WHERE users_applications_id = ?`,
        [profile_id]
      );

      if (user_emails.length === 0) {
        return res.json({ status: "not_login", message: "User not found" });
      }

      // Generate a new OTP
      const OTP = generateRandomNumber();
      const encryptOTP = CryptoJS.AES.encrypt(OTP.toString(), process.env.SECRETKEY).toString();

      // Insert the OTP into the database
      const [result_insert_otp] = await pool.query(
        `INSERT INTO user_delete_verifications (users_applications_id, OTP, created_at) VALUES (?, ?, NOW())`,
        [profile_id, encryptOTP]
      );

      if (result_insert_otp.affectedRows > 0) {
        // console.log("OTP successfully inserted:", OTP);

        // Filter and create the list of recipient emails (remove null/undefined emails)
        const recipientEmails = [
          user_emails[0].email,
          user_emails[0].google_email,
          user_emails[0].facebook_email,
          user_emails[0].apple_email,
        ].filter((email) => email) // Remove null or undefined emails
          .reduce((uniqueEmails, email) => {
            if (!uniqueEmails.includes(email)) {
              uniqueEmails.push(email);
            }
            return uniqueEmails;
          }, []);

        // Read and update the email template with the OTP code
        let htmlContent = fs
          .readFileSync(path.join(__dirname + '/../../formmail/otp-delete-account-verification-mail.html'), 'utf8')
          .replace('{OTP_CODE}', `${OTP}`);

        // Send emails to all recipients in parallel
        const sendEmails = async () => {
          try {
            await Promise.all(
              recipientEmails.map((email) =>
                transporter.sendMail({
                  from: "JAPAN ALL PASS <system@japanallpass.com>",
                  to: email,
                  subject: "รหัส OTP สำหรับการลบบัญชี",
                  html: htmlContent,
                })
              )
            );
            // console.log("Emails sent successfully to all recipients.");
          } catch (error) {
            console.error("Failed to send some emails:", error);
            throw new Error("Some emails failed to send");
          }
        };

        // Start sending emails
        await sendEmails();

        const [result_insert_otp] = await pool.query(
          `SELECT * FROM user_delete_verifications WHERE users_applications_id = ? AND OTP = ?`,
          [profile_id, encryptOTP]
        );

        // Respond to the client
        res.json({ status: "success", message: "OTP sent to all associated emails", data: result_insert_otp });
      } else {
        throw new Error("Failed to insert OTP");
      }
    } catch (error) {
      console.error("Error in deleteAccountSendOTP:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  deleteAccountCheckOTP: async (req, res) => {
    try {
      const { profile_id } = req.body;

      // Validate input
      if (!profile_id) {
        return res.status(400).json({ status: "error", message: "Profile ID is required" });
      }

      // Query for existing OTP
      const [otp_info] = await pool.query(
        `SELECT * FROM user_delete_verifications WHERE users_applications_id = ?`,
        [profile_id]
      );

      if (otp_info.length > 0) {
        const otpTimestamp = new Date(otp_info[0].created_at);
        const now = new Date();
        const diffInMinutes = (now - otpTimestamp) / (1000 * 60); // Convert milliseconds to minutes

        if (diffInMinutes < 5) {
          // OTP is still active
          return res.status(200).json({ status: "active", data: otp_info });
        }

        // Delete expired OTP
        await pool.query(
          `DELETE FROM user_delete_verifications WHERE users_applications_id = ?`,
          [profile_id]
        );

        return res.status(200).json({ status: "inactive", message: "OTP expired and removed" });
      }

      // No OTP found
      return res.status(404).json({ status: "not_found", message: "No OTP found for this user" });

    } catch (error) {
      console.error("Error in deleteAccountCheckOTP:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  deleteAccountOTP: async (req, res) => {
    try {
      const { otp } = req.body;
      const profile_id = req.params.user_id;

      // Find OTP info in the database
      const [otp_info] = await pool.query(
        `SELECT * FROM user_delete_verifications WHERE users_applications_id = ?`,
        [profile_id]
      );

      if (otp_info.length === 0) {
        return res.status(404).json({ message: "OTP not found" });
      }

      // Check if OTP is expired
      const otpTimestamp = new Date(otp_info[0].created_at);
      const now = new Date();
      const diffInMinutes = (now - otpTimestamp) / (1000 * 60); // Convert milliseconds to minutes

      if (diffInMinutes > 5) {
        return res
          .status(400)
          .json({ message: "OTP is expired, please request a new OTP" });
      }

      // Decrypt and validate OTP
      const DBotp = otp_info[0].OTP;
      const bytes = CryptoJS.AES.decrypt(DBotp.toString(), process.env.SECRETKEY);
      const decryptedOTP = bytes.toString(CryptoJS.enc.Utf8);

      if (decryptedOTP !== otp) {
        return res.status(400).json({ message: "OTP is incorrect, please try again" });
      }

      // Delete user application
      const [delete_user_application] = await pool.query(
        `
        UPDATE users_applications 
        SET google_email = NULL, facebook_email = NULL, deleted_at = NOW() 
        WHERE users_applications_id = ?`,
        [profile_id]
      );

      if (delete_user_application.affectedRows > 0) {
        // Delete user credentials
        const [user_info] = await pool.query(
          `SELECT * FROM users_applications WHERE users_applications_id = ?`,
          [profile_id]
        );

        if (user_info.length > 0) {
          await pool.query(
            `
            UPDATE users_credentials 
            SET google_id = NULL, facebook_id = NULL, session_id = NULL, deleted_at = NOW() 
            WHERE users_credentials_id = ?`,
            [user_info[0].users_credentials_id]
          );
        }
      }

      //Delete OTP history
      await pool.query(`DELETE FROM user_delete_verifications WHERE users_applications_id = ?`,
        [profile_id])

      res.json({ status: "success", message: "Account deleted successfully" });

    } catch (error) {
      console.error("Error deleting the account:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  restoreAccount: async (req, res) => {
    try {
      const profile_id = req.body.user_id;
      //Find account 
      const [user_info] = await pool.query(`SELECT * FROM users_applications WHERE users_applications_id = ?`, [profile_id]);

      if (user_info.length === 0) {
        return res.status(404).json({ message: "User not found" })
      }

      //Restore user application
      const [delete_user_application] = await pool.query(`
        UPDATE users_applications SET deleted_at = NULL WHERE users_applications_id = ?
      `,
        [profile_id])

      if (delete_user_application.affectedRows > 0) {
        //Restore user crediential
        await pool.query(`
          UPDATE users_credentials SET deleted_at = NULL WHERE users_credentials_id = ?
        `,
          [user_info[0].users_credentials_id])

      }

      res.json({ status: "Restore account success" })

    }
    catch (error) {
      console.error("Error deleting account:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  decryptAccountPassword: async (req, res) => {
    try {
      const { email } = req.body;
      const token = req.headers["auth_token"];

      if (token !== "DJGDKGJDKLGDLKGDJGLKDJGLDKGDLKGJ453453534LDKGDLKGDLKGD") {
        return res.status(400).json({ message: "Your token is invalid" })
      }

      const [rows1] = await pool.query("SELECT * FROM users_credentials WHERE email = ?", [email])

      if (rows1.length === 0) {
        return res.status(404).json({ message: "Not found user" })
      }

      if (!rows1[0].password) {
        return res.status(404).json({ message: "There is no password in this account" })
      }

      const bytes = CryptoJS.AES.decrypt(rows1[0].password.toString(), process.env.SECRETKEY);
      const decryptedPassword = bytes.toString(CryptoJS.enc.Utf8);
      return res.json({ password: decryptedPassword })
    }
    catch (error) {
      console.error("Error getting real password:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  checkConfirmEmailUser: async (req, res) => {
    const {email} = req.body;
    await checkConfirmEmailBefore48Hours(email);
    res.sendStatus(200);
  }

}

module.exports = custormerController;