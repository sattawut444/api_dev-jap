const pool = require("../../database/index");
const CryptoJS = require("crypto-js");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const fs = require("fs");
const path = require("path");
const { profile } = require("console");
const axios = require("axios");
const moment = require("moment")
require("../../passport");

function modDri(numId) {
  const sub1 = numId % 16;
  const sub1Hex = sub1.toString(16).padStart(2, "0").toUpperCase();
  const sub2 = numId % 4096;
  const sub2Hex = sub2.toString(16).padStart(3, "0").toUpperCase();
  const sub3Hex = numId.toString(16).padStart(6, "0").toUpperCase();

  return `${sub1Hex}/${sub2Hex}/${sub3Hex}`;
}

const getUserIDFromJWTAuth = (req) => {
  // ตัด "Bearer " ออก โดยใช้ replace
  let authHeader = req.headers["authorization"];
  let token_key = authHeader.replace("Bearer ", "");
  let profile_id = null;
  jwt.verify(token_key, process.env.SECRETKEY, (err, decoded) => {
    if (err) {
      return null;
    } else {
      profile_id = decoded.profile_id;
    }
  });
  return profile_id;
};

let transporter = nodemailer.createTransport({
  host: "mail.jobbkk.com",
  port: 25,
  secure: false,
  auth: {
    user: "system@japanallpass.com",
    pass: "Njnosxs123!@#",
  },
});

const isPromotionActive = (
  promotionStartDate,
  promotionStartTime,
  promotionEndDate,
  promotionEndTime
) => {
  if (
    !promotionStartDate ||
    !promotionStartTime ||
    !promotionEndDate ||
    !promotionEndTime
  ) {
    return false;
  }

  const startDateString =
    typeof promotionStartDate === "string"
      ? promotionStartDate
      : promotionStartDate.toISOString().split("T")[0];
  const endDateString =
    typeof promotionEndDate === "string"
      ? promotionEndDate
      : promotionEndDate.toISOString().split("T")[0];

  const promotionStart = new Date(`${startDateString}T${promotionStartTime}`);
  const promotionEnd = new Date(`${endDateString}T${promotionEndTime}`);
  const now = new Date();

  return now >= promotionStart && now <= promotionEnd;
};

const callBackLoginGoogle = async (google_id, email, req, res) => {
  try {
    // // Retrieve user application data from users_applications table
    const sqlSelectApplications =
      "SELECT * FROM users_credentials WHERE google_id = ? AND deleted_at IS NULL";
    const sqlValuesApplications = [google_id];
    const [rows1] = await pool.query(
      sqlSelectApplications,
      sqlValuesApplications
    );

    // If user application data doesn't exist, return error
    if (rows1.length === 0) {
      return res
        .status(401)
        .json({ message: "Invalid credentials", check: rows1, email: email });
    }

    const querySelectSApplications =
      "SELECT * FROM users_applications WHERE users_credentials_id = ? AND deleted_at IS NULL";
    const queryValueApplications = [rows1[0].users_credentials_id];
    const [rows2] = await pool.query(
      querySelectSApplications,
      queryValueApplications
    );

    if (rows2.length === 0) {
      return res
        .status(401)
        .json({ message: "Invalid credentials : rows2", check: rows2 });
    }

    const userAgent = req.headers["user-agent"];
    const xForwardedFor =
      req.headers["x-forwarded-for"]?.split(",")[0] || // Client IP behind a proxy
      req.connection.remoteAddress || // Standard field
      req.socket.remoteAddress || // Newer versions of Node.js
      req.connection.socket?.remoteAddress ||
      null; // Compatibility fallback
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

    let xForwardedForReserve = "undefined";
    const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,xForwardedFor,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?)`;
    //const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,user_id,created_at,updated_at) VALUES (?,?,?,?,?)`;
    const LogLoginValues = [
      userAgent,
      realIp,
      xForwardedFor || xForwardedForReserve,
      rows1[0].users_credentials_id,
      currentDatetime,
      currentDatetime,
    ];
    // ดำเนินการ query หลังจากส่ง response แล้ว
    await pool.query(queryInsert, LogLoginValues);

    const payload1 = {
      email: rows1[0].email,
      password: rows1[0].password,
      users_credentials_id: rows1[0].users_credentials_id,
      profile_id: rows2[0].users_applications_id,
    };

    const secretKey = process.env.SECRETKEY;
    const token = jwt.sign(payload1, secretKey, { expiresIn: "1d" });

    return res.json({
      tokenJWT: token,
      profile_id: rows2[0].users_applications_id,
      login_channel: "google",
    });
  } catch (error) {
    console.error("Error in Google callback:", error);
    res.status(500).json({
      message: "Server interval error",
    });
  }
};

const callBackLoginFacebook = async (facebook_id, email, req, res) => {
  try {
    // // Retrieve user application data from users_applications table
    const sqlSelectApplications =
      "SELECT * FROM users_credentials WHERE facebook_id = ? AND deleted_at IS NULL";
    const sqlValuesApplications = [facebook_id];
    const [rows1] = await pool.query(
      sqlSelectApplications,
      sqlValuesApplications
    );

    // If user application data doesn't exist, return error
    if (rows1.length === 0) {
      return res
        .status(401)
        .json({ message: "Invalid credentials", check: rows1, email: email });
    }

    const querySelectSApplications =
      "SELECT * FROM users_applications WHERE users_credentials_id = ? AND deleted_at IS NULL";
    const queryValueApplications = [rows1[0].users_credentials_id];
    const [rows2] = await pool.query(
      querySelectSApplications,
      queryValueApplications
    );

    if (rows2.length === 0) {
      return res
        .status(401)
        .json({ message: "Invalid credentials : rows2", check: rows2 });
    }

    const userAgent = req.headers["user-agent"];
    const xForwardedFor =
      req.headers["x-forwarded-for"]?.split(",")[0] || // Client IP behind a proxy
      req.connection.remoteAddress || // Standard field
      req.socket.remoteAddress || // Newer versions of Node.js
      req.connection.socket?.remoteAddress ||
      null; // Compatibility fallback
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

    let xForwardedForReserve = "undefined";
    const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,xForwardedFor,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?)`;
    //const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,user_id,created_at,updated_at) VALUES (?,?,?,?,?)`;
    const LogLoginValues = [
      userAgent,
      realIp,
      xForwardedFor || xForwardedForReserve,
      rows1[0].users_credentials_id,
      currentDatetime,
      currentDatetime,
    ];
    // ดำเนินการ query หลังจากส่ง response แล้ว
    await pool.query(queryInsert, LogLoginValues);

    const payload1 = {
      email: rows1[0].email,
      password: rows1[0].password,
      users_credentials_id: rows1[0].users_credentials_id,
      profile_id: rows2[0].users_applications_id,
    };

    const secretKey = process.env.SECRETKEY;
    const token = jwt.sign(payload1, secretKey, { expiresIn: "1d" });

    return res.json({
      tokenJWT: token,
      profile_id: rows2[0].users_applications_id,
      login_channel: "facebook",
    });
  } catch (error) {
    console.error("Error in Facebook callback:", error);
    res.status(500).json({
      message: "Server interval error",
    });
  }
};

const callBackLoginApple = async (apple_id, email, req, res) => {
  try {
    // // Retrieve user application data from users_applications table
    const sqlSelectApplications =
      "SELECT * FROM users_credentials WHERE apple_id = ? AND deleted_at IS NULL";
    const sqlValuesApplications = [apple_id];
    const [rows1] = await pool.query(
      sqlSelectApplications,
      sqlValuesApplications
    );

    // If user application data doesn't exist, return error
    if (rows1.length === 0) {
      return res
        .status(401)
        .json({ message: "Invalid credentials", check: rows1, email: email });
    }

    const querySelectSApplications =
      "SELECT * FROM users_applications WHERE users_credentials_id = ? AND deleted_at IS NULL";
    const queryValueApplications = [rows1[0].users_credentials_id];
    const [rows2] = await pool.query(
      querySelectSApplications,
      queryValueApplications
    );

    if (rows2.length === 0) {
      return res
        .status(401)
        .json({ message: "Invalid credentials : rows2", check: rows2 });
    }

    const userAgent = req.headers["user-agent"];
    const xForwardedFor =
      req.headers["x-forwarded-for"]?.split(",")[0] || // Client IP behind a proxy
      req.connection.remoteAddress || // Standard field
      req.socket.remoteAddress || // Newer versions of Node.js
      req.connection.socket?.remoteAddress ||
      null; // Compatibility fallback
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

    let xForwardedForReserve = "undefined";
    const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,xForwardedFor,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?)`;
    //const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,user_id,created_at,updated_at) VALUES (?,?,?,?,?)`;
    const LogLoginValues = [
      userAgent,
      realIp,
      xForwardedFor || xForwardedForReserve,
      rows1[0].users_credentials_id,
      currentDatetime,
      currentDatetime,
    ];
    // ดำเนินการ query หลังจากส่ง response แล้ว
    await pool.query(queryInsert, LogLoginValues);

    const payload1 = {
      email: rows1[0].email,
      password: rows1[0].password,
      users_credentials_id: rows1[0].users_credentials_id,
      profile_id: rows2[0].users_applications_id,
    };

    const secretKey = process.env.SECRETKEY;
    const token = jwt.sign(payload1, secretKey, { expiresIn: "1d" });

    return res.json({
      tokenJWT: token,
      profile_id: rows2[0].users_applications_id,
      login_channel: "apple_id",
    });
  } catch (error) {
    console.error("Error in apple_id callback:", error);
    res.status(500).json({
      message: "Server interval error",
    });
  }
};
const generateRandomNumber = () => {
  const min = 100000; // minimum 6-digit number
  const max = 999999; // maximum 6-digit number
  const randomNumber = Math.floor(Math.random() * (max - min + 1)) + min;
  return randomNumber;
};
const formatDate = (dateString) => {
  const date = new Date(dateString);
  // Format the date in 'Asia/Bangkok' timezone with Thai locale and Gregorian calendar
  const options = {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    timeZone: "Asia/Bangkok",
    calendar: "gregory", // Use Gregorian calendar
  };
  return date.toLocaleString("th-TH-u-ca-gregory", options);
};

const parseDate = (dateString) => {
  const [day, month, year] = dateString.split("/").map(Number);
  return new Date(Date.UTC(year, month - 1, day)); // month is 0-indexed in JavaScript
};

const getProductScores = async (products_id) => {
  try {
    const reviewQuery = `
        SELECT scores FROM products_reviews
        WHERE products_id = ?
        `;
    const reviewCountQuery = `
        SELECT COUNT(*) as reviewer_number FROM products_reviews
        WHERE products_id = ?
        `;
    const reviewValues = [products_id];

    const [scores] = await pool.query(reviewQuery, reviewValues);
    const [reviewers] = await pool.query(reviewCountQuery, reviewValues);

    const sum_scores = scores
      .map((object) => object.scores)
      .reduce((a, b) => a + b, 0);
    const reviewer_number = reviewers[0].reviewer_number;
    const avg =
      parseFloat(reviewer_number) > 0
        ? (sum_scores / reviewer_number).toFixed(2)
        : 0;

    return avg;
  } catch (error) {
    console.error("Error get product's score:", error); // Log the error for debugging
    return error;
  }
};

const getProductDetailDataMore = async (value) => {
  const rows = value;
  for (const row of rows) {
    let rows6;
    if (row.source === "comboJTR") {
      const [first_product_in_combo_JTR] = await pool.query(
        `SELECT products_id FROM products_group_combo_list WHERE list_products_id = ?`,
        [row.products_id]
      );
      if (first_product_in_combo_JTR[0]) {
        [rows6] = await pool.query(
          "SELECT * FROM products_plans WHERE products_id = ? ORDER BY products_plans_id  ASC",
          [first_product_in_combo_JTR[0].products_id]
        );
      } else {
        [rows6] = await pool.query(
          "SELECT * FROM products_plans WHERE products_id = ? ORDER BY products_plans_id  ASC",
          [row.products_id]
        );
      }
    } else if (row.source === "jtr") {
      // 2025-03-31
      [rows6] = await pool.query(
        "SELECT * FROM products_plans WHERE day = CURDATE()"
      );
    } else {
      [rows6] = await pool.query(
        "SELECT * FROM products_plans WHERE products_plans_id = ? ORDER BY products_plans_id  ASC",
        [row.products_plans_id]
      );
    }

    if (row.source === "vacay") {
      const [packages] = await pool.query(
        `SELECT name, totalGB, validity_date FROM vc_packages WHERE id = ?`,
        [row.id_api]
      );
      row.name = packages[0].name;
      row.totalGB = packages[0].totalGB;
      row.day = packages[0].validity_date;
    }

    row.product_params = row.product_params;
    // Safely check if `rows6` has results before accessing fields
    if (rows6.length > 0) {
      let diffDay = moment(new Date()).diff(
        moment(rows6[0].updated_at),
        "days"
      );
      row.initial_price = rows6[0].initial_price;
      const proPriceExiting = rows6.filter(
        (item) => parseFloat(item.price) > 0
      );
      if (proPriceExiting && proPriceExiting.length > 0) {
        row.product_price = proPriceExiting[0].price;
      } else if (
        rows6[0].price === "0.00" ||
        rows6[0].price === "0" ||
        diffDay > 7
      ) {
        row.product_price = rows6[0].initial_price;
      } else {
        row.product_price = rows6[0].price;
      }
    } else {
      // Set to null if no matching plan found
      row.initial_price = null;
      row.price = null;
    }

    //Check no of each product that got sold out
    //ตรวจสอบว่าสิ้นค้าขายไปแล้วกี่ชิ้น
    const [rows7] = await pool.query(
      // "SELECT o.status AS status , ot.products_id AS product_id FROM order_traveler ot INNER JOIN `order` o ON ot.order_id = o.order_id WHERE ot.products_id = ?",
      "SELECT o.status AS status , o.status_mail AS status_mail , op.products_id AS product_id, op.adult_count AS adult_count,  op.child_count AS child_count FROM order_product op INNER JOIN `order` o ON op.order_id = o.order_id WHERE op.products_id = ?",
      [row.products_id]
    );
    if (rows7.length > 0) {
      //Order needed to be status === 4 which is finished buying process completely
      const filteredSoldProducts = rows7.filter(
        (value) => value.status === 4 && value.status_mail === 1
      );
      // row.sold_product_count = filteredSoldProducts.length;  //This is for product_traveler line

      //This is for order_product count
      const allCount = filteredSoldProducts.map((element) => {
        if (element.adult_count > 0 && element.child_count > 0) {
          return element.adult_count + element.child_count;
        } else if (element.adult_count > 0) {
          return element.adult_count;
        } else if (element.child_count > 0) {
          return element.child_count;
        } else {
          return 0;
        }
      });
      if (allCount.length > 0) {
        const sum = allCount.reduce(
          (accumulator, value) => accumulator + value,
          0
        );
        row.sold_product_count = sum;
      } else {
        row.sold_product_count = 0;
      }
    } else {
      row.sold_product_count = 0;
    }

    //Filter flashsale
    //กรองว่าเป็นสินค้าลดราคาที่อยู่ในช่วงโปรโมชั่นรึป่าว
    if (
      row.promotion_start_date &&
      row.promotion_start_time &&
      row.promotion_end_date &&
      row.promotion_end_time
    ) {
      const currentDate = new Date();
      const updateQuery =
        "SELECT * FROM products LEFT JOIN product_cover_img ON products.products_id = product_cover_img.products_id WHERE promotion_start_date IS NOT NULL AND products.products_id = ?";
      const [rows1] = await pool.query(updateQuery, [row.products_id]);
      const productInFlashsale = rows1.filter((product) => {
        const startDate = new Date(product.promotion_start_date);
        const startTime = product.promotion_start_time;
        const endDate = new Date(product.promotion_end_date);
        const endTime = product.promotion_end_time;

        //แยกเป็นชั่วโมง นาที และวินาที
        const [startHours, startMinutes, startSeconds] = startTime
          .split(":")
          .map(Number);
        const [endHours, endMinutes, endSeconds] = endTime
          .split(":")
          .map(Number);

        //เซ็ตเวลาที่เริ่ม และเวลาที่หมด ลงไปรวมกับวัน
        startDate.setHours(startHours, startMinutes, startSeconds);
        endDate.setHours(endHours, endMinutes, endSeconds);

        return currentDate >= startDate && currentDate <= endDate;
      });

      if (productInFlashsale.length > 0) {
        for (const rowFlashsale of productInFlashsale) {
          const [rowFlashsalePlans] = await pool.query(
            "SELECT * FROM products_plans WHERE products_id = ?",
            [rowFlashsale.products_id]
          );

          row.flash_sale_price = [];
          if (rowFlashsalePlans.length > 1) {
            rowFlashsalePlans.map((rowForRows6, index) => {
              row.flash_sale_price[index] = rowForRows6.flash_sale_price;
            });

            let prices = row.flash_sale_price.map((price) => parseFloat(price)); // Convert strings to numbers
            prices = prices.filter((price) => price !== 0);
            if (prices.length > 0) {
              let minPrice = Math.min(...prices);
              row.flash_sale_min_price = minPrice;

              const flash_sale_min_price_product_plan =
                rowFlashsalePlans.filter((product) => {
                  return (
                    parseFloat(product.flash_sale_price) ===
                    parseFloat(row.flash_sale_min_price)
                  );
                });
              if (flash_sale_min_price_product_plan.length > 0) {
                row.product_price = flash_sale_min_price_product_plan[0].price;
              }
            } else {
              row.flash_sale_min_price = 0;
            }

            //Adding Start time and End time of each plan
            rows1.map((product) => {
              row.startDate = product.promotion_start_date;
              row.startTime = product.promotion_start_time;
              row.endDate = product.promotion_end_date;
              row.endTime = product.promotion_end_time;

              // Original timestamps (assuming they are already Date objects)
              const promotionStartDate = new Date(product.promotion_start_date);
              const promotionEndDate = new Date(product.promotion_end_date);

              function formatToThaiDDMMYYYY(date) {
                const thaiOptions = {
                  timeZone: "Asia/Bangkok",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                };
                return new Intl.DateTimeFormat("th-TH", thaiOptions).format(
                  date
                );
              }

              // Convert dates to Thai timezone and format
              const thaiTimezoneStart =
                formatToThaiDDMMYYYY(promotionStartDate);
              const thaiTimezoneEnd = formatToThaiDDMMYYYY(promotionEndDate);
              row.formattedStartdate = thaiTimezoneStart;
              row.formattedEnddate = thaiTimezoneEnd;

              const originalStarttime = product.promotion_start_time;
              const starttimeParts = originalStarttime.split(":");
              const formattedStarttime = `${starttimeParts[0]}:${starttimeParts[1]}`;
              row.formattedStarttime = formattedStarttime;

              const originalEndtime = product.promotion_end_time;
              const endtimeParts = originalEndtime.split(":");
              const formattedEndtime = `${endtimeParts[0]}:${endtimeParts[1]}`;
              row.formattedEndtime = formattedEndtime;
            });
          } else {
            row.flash_sale_price[0] = rowFlashsalePlans[0].flash_sale_price;
            row.flash_sale_min_price = rowFlashsalePlans[0].flash_sale_price;
          }
        }
      }
    }

    //Check Product Popular
    //ตรวจสอบว่าสินค้าเป็นสินค้ายอดนิยมรึป่าว
    const [rowsCheckPopular] = await pool.query(
      "SELECT * FROM popular_products WHERE products_id = ?",
      [row.products_id]
    );
    if (rowsCheckPopular[0]) {
      row.status_popular = 1;
    }

    //ตรวจสอบว่าสินค้าได้กี่คะแนน
    const scores = await getProductScores(row.products_id);
    if (scores) {
      row.scores = scores;
    }
  }

  return rows;
};

const custormerController = {
  loginCompany: async (req, res) => {
    const { username, password } = req.body;

    if (username.length === 0) {
      res.status(400).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
    }

    if (password.length === 0) {
      res.status(400).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
    }

    const querySelect = "SELECT * FROM users_company WHERE username = ?";
    const queryValue = [username];
    const [rows1] = await pool.query(querySelect, queryValue);

    if (rows1.length > 0) {
      const bytes = CryptoJS.AES.decrypt(
        rows1[0].password.toString(),
        process.env.SECRETKEY
      );
      const decryptedPassword = bytes.toString(CryptoJS.enc.Utf8);

      if (decryptedPassword !== password) {
        return res.status(401).json({ message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
      } else {
        const payload1 = {
          username: rows1[0].username,
          password: rows1[0].password,
          profile_id: rows1[0].users_company_id,
        };

        const secretKey = process.env.SECRETKEY;
        const token = jwt.sign(payload1, secretKey, { expiresIn: "1d" });

        res.json({
          tokenJWT: token,
          profile_id: rows1[0].users_company_id,
          login_channel: "nooxs-company",
        });
      }
    } else {
      res.status(400).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
    }
  },
  getCustomerCompany: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const updateQuery = `SELECT *
          FROM users_company 
          WHERE users_company_id = ?`;
      const updateValues = [profile_id];
      const userInfoRawData = await pool.query(updateQuery, updateValues);
      const userLastGet = userInfoRawData[0];

      if (userLastGet[0]) {
        res.status(200).json({
          company_name: userLastGet[0].company_name,
          firstname: userLastGet[0].firstname,
          lastname: userLastGet[0].lastname,
          tel: userLastGet[0].phone,
          email: userLastGet[0].email,
        });
      }
    } catch (error) {
      res.status(500).json({ error: error });
    }
  },
  getCustomer: async (req, res) => {
    const profile_id = getUserIDFromJWTAuth(req, res);
    if (!profile_id) {
      return res.status(401).json({
        error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
      });
    }

    const updateQuery = `SELECT users_applications.*, country.country_name as countryName, country.country_id as countryID, prefix.prefix_id as prefixID, prefix.name as ThaiPrefix, prefix.name_en as EngPrefix, point
          FROM users_applications 
          LEFT JOIN country on country.country_id = users_applications.country_id  
          LEFT JOIN prefix on prefix.prefix_id = users_applications.prefix_id
          WHERE users_applications_id = ?`;
    const updateValues = [profile_id];

    const userInfoRawData = await pool.query(updateQuery, updateValues);
    const userLastGet = userInfoRawData[0];

    const [trip_planner_count] = await pool.query(
      "SELECT COUNT(*) as trip_planner_count FROM trip_planner WHERE user_id = ?",
      [profile_id]
    );

    if (userLastGet[0]) {
      res.status(200).json({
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
        birthday: formatDate(userLastGet[0].birthday),
        tel: userLastGet[0].tel,
        image: userLastGet[0].image,
        countryName: userLastGet[0].countryName,
        point: userLastGet[0].point,
        trip_planner_count: trip_planner_count[0].trip_planner_count,
      });
    }
  },
  updateCustomer: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const { prefixID, firstname, lastname, birthday, countryID } = req.body;

      const currentDate = new Date();
      const updateQuery =
        "UPDATE users_applications SET prefix_id=?, firstname = ?, lastname = ?, birthday = ?, country_id = ?, updated_at = ? WHERE users_applications_id = ?";
      const updateValues = [
        prefixID,
        firstname && firstname.length > 0 ? firstname : null,
        lastname && lastname.length > 0 ? lastname : null,
        parseDate(birthday),
        countryID,
        currentDate,
        profile_id,
      ];
      const vertifyQuary = await pool.query(updateQuery, updateValues);
      res.status(200).json({ success: vertifyQuary });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json("Internal Server Error");
    }
  },
  updateCustomerImage: async (req, res) => {
    try {
      // Check if a file was uploaded
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }
      const id = getUserIDFromJWTAuth(req, res); // Extract the ID from the request parameters
      if (!id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      // Fetch the current image URL from the database
      const [existingImageResult] = await pool.query(
        `SELECT image FROM users_applications WHERE users_applications_id = ?`,
        [id]
      );

      if (existingImageResult.length === 0) {
        return res.status(404).json({ message: "User not found" });
      }

      const existingImageUrl = existingImageResult[0].image;
      if (existingImageUrl) {
        // Replace the virtual path /public-images with the actual path /public/images
        const relativePath = existingImageUrl.replace(
          "/public-images",
          "/public/images"
        );
        const existingImagePath = path.join(
          __dirname,
          "..",
          "..",
          relativePath
        );
        // console.log(existingImagePath)
        // Check if the file exists and delete it
        if (fs.existsSync(existingImagePath)) {
          fs.unlinkSync(existingImagePath); // Delete the file
        }
      }

      // Construct the new image URL based on the generated directory
      const imageUrl = `/public-images/user_profile/${modDri(id)}/${
        req.file.filename
      }`;

      // Save or update the new image URL in the database
      const [result] = await pool.query(
        `UPDATE users_applications SET image = ? WHERE users_applications_id = ?`,
        [imageUrl, id]
      );

      // Check if the update was successful
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: "Update failed" });
      }

      // Respond with success and the new image URL
      res.status(200).json({
        message:
          "Image uploaded, old image deleted, and new image saved successfully",
        imageUrl: imageUrl,
      });
    } catch (error) {
      console.error("Error handling request:", error);
      res.status(500).json({ error: "Failed to handle request" });
    }
  },
  loginGoogle: async (req, res) => {
    try {
      const { google_id, email, firstname, lastname, image } = req.body;

      //เช็คว่ามี email หรือ  google_id  อยูในระบบรึยัง
      const sqlselect = 
        "SELECT * FROM users_credentials WHERE google_id = ? AND deleted_at IS NULL";
      const sqlselectUsersApplications =
        "SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL";
      const gmailvalueUsersApplications = [email];
      const [rows1] = await pool.query(sqlselect, [google_id]);
      const [rows2] = await pool.query(
        sqlselectUsersApplications,
        gmailvalueUsersApplications
      );

      //ถ้ายังไม่มีทั้ง email และ google_id
      if (!rows1[0] && !rows2[0]) {
        const currentDate = new Date();
        const insertCredentialsQuery =
          "INSERT INTO users_credentials (google_id, email, created_at, updated_at) VALUES (?, ?, ?, ?)";
        const credentialsValues = [google_id, email, currentDate, currentDate];

        const result = await pool.query(
          insertCredentialsQuery,
          credentialsValues
        );

        //ถ้าสร้าง account ใหม่แล้วจะทำการสร้าง user applicatioon
        if (result[0].insertId) {
          const usersCredentialsId = result[0].insertId;
          const insertApplicationsQuery =
            "INSERT INTO users_applications (users_credentials_id, firstname, lastname, email, image, status_confirm_email, google_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
          const applicationValues = [
            usersCredentialsId,
            firstname,
            lastname,
            email,
            image,
            1,
            email,
            currentDate,
            currentDate,
          ];

          const result_application = await pool.query(
            insertApplicationsQuery,
            applicationValues
          );

          //ถ้าสร้าง user_application เสร็จแล้วจะทำการสร้าง user_setting ของบัญชีนั้นๆขึ้นมาด้วย
          if (result_application[0].insertId) {
            //เช็คว่า user นี้มี setting รึยัง
            const [isExisting] = await pool.query(
              `
              SELECT users_applications_id FROM users_applications_settings 
              WHERE users_applications_id = ?
            `,
              [result_application[0].insertId]
            );

            //ถ้ายังจะทำการ Insert บัญชีใหม่
            if (isExisting.length === 0) {
              // Insert Setting ของ User คนใหม่นี้เข้าไป
              await pool.query(
                `
              INSERT INTO users_applications_settings (users_applications_id, notifications_account_email, notifications_account_sms, created_at, updated_at) 
              VALUE (?, ?, ?, now(), now())
              `,
                [result_application[0].insertId, 1, 1]
              );
            }

            // แจ้ง Email สมัครใหม่
            let htmlContent = fs.readFileSync(
              path.join(
                __dirname + "/../../formmail/register-gmail-facebook.html"
              ),
              "utf8"
            );

            const mailOptions = {
              from: "JAPAN ALL PASS <system@japanallpass.com>",
              to: email,
              subject: "ขอบคุณสำหรับการสมัครสมาชิก",
              html: htmlContent,
            };

            transporter.sendMail(mailOptions, (error, info) => {
              if (error) {
                res.status(500).json({ error: error });
              } else {
                res.status(200).json({ status: "ส่งอีเมลสำเร็จ" });
              }
            });
          }

          return callBackLoginGoogle(google_id, email, req, res);
        }
      } else {
        //เช็คว่ามีบัญชีผูกกับ google email แล้วรึยัง
        const sqlselectUsersApplications =
          "SELECT * FROM users_applications WHERE google_email = ? AND deleted_at IS NULL";
        const gmailvalueUsersApplications = [email];
        const [rows3] = await pool.query(
          sqlselectUsersApplications,
          gmailvalueUsersApplications
        );

        //ถ้าผูกแล้ว
        if (rows3[0]) {
          return callBackLoginGoogle(google_id, email, req, res);
        }

        // ถ้า google address ที่เหมือนกันกับ google_email ลิงค์กับ google_email อื่นแล้วซึ่ง email ในบัญชีไม่ตรงกัน
        if (rows2[0].google_email && rows2[0].google_email !== email) {
          return res.status(400).json({
            message:
              "email ที่ตรงกับ google email ได้ผูกกับ google account อื่นแล้ว กรุณาถอนการลิงค์ออกเพื่อเชื่อมต่อกับ email ปัจจุบัน",
          });
        }

        //ถ้า google email มีในระบบและยังไม่ได้ผูกกับ google
        if (rows2[0].email && !rows1[0]) {
          const currentDate = new Date();
          const insertUpdateCredentialsQuery = `UPDATE users_credentials SET google_id= ?, updated_at=? WHERE email = ?`;
          const credentialsValuesUpdate = [
            google_id,
            currentDate,
            rows2[0].email,
          ];
          const [rows3] = await pool.query(
            insertUpdateCredentialsQuery,
            credentialsValuesUpdate
          );

          const insertUpdateApplicationsQuery = `UPDATE users_applications SET google_email= ?, updated_at=? WHERE email = ?`;
          const applicationsValuesUpdate = [email, currentDate, rows2[0].email];
          const [rows4] = await pool.query(
            insertUpdateApplicationsQuery,
            applicationsValuesUpdate
          );
          return callBackLoginGoogle(google_id, email, req, res);
        }
        return callBackLoginGoogle(google_id, email, req, res);
      }
    } catch (error) {
      console.log("Error executing query:", error);
      res.status(500).json({
        message: "Server interval error",
      });
    }
  },
  loginFacebook: async (req, res) => {
    try {
      const { facebook_id, email, firstname, lastname, image } = req.body;

      //เช็คว่ามี email หรือ  facebook_id  อยูในระบบรึยัง
      const sqlselect =
        "SELECT * FROM users_credentials WHERE facebook_id = ? AND deleted_at IS NULL";
      const sqlselectUsersApplications =
        "SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL";
      const gmailvalueUsersApplications = [email];
      const [rows1] = await pool.query(sqlselect, [facebook_id]);
      const [rows2] = await pool.query(
        sqlselectUsersApplications,
        gmailvalueUsersApplications
      );

      //ถ้ายังไม่มีทั้ง email และ facebook_id
      if (!rows1[0] && !rows2[0]) {
        const currentDate = new Date();
        const insertCredentialsQuery =
          "INSERT INTO users_credentials (facebook_id, email, created_at, updated_at) VALUES (?, ?, ?, ?)";
        const credentialsValues = [
          facebook_id,
          email,
          currentDate,
          currentDate,
        ];

        const result = await pool.query(
          insertCredentialsQuery,
          credentialsValues
        );

        //ถ้าสร้าง account ใหม่แล้วจะทำการสร้าง user applicatioon
        if (result[0].insertId) {
          const usersCredentialsId = result[0].insertId;
          const insertApplicationsQuery =
            "INSERT INTO users_applications (users_credentials_id, firstname, lastname, email, image, status_confirm_email, facebook_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
          const applicationValues = [
            usersCredentialsId,
            firstname,
            lastname,
            email,
            image,
            1,
            email,
            currentDate,
            currentDate,
          ];

          const result_application = await pool.query(
            insertApplicationsQuery,
            applicationValues
          );

          //ถ้าสร้าง user_application เสร็จแล้วจะทำการสร้าง user_setting ของบัญชีนั้นๆขึ้นมาด้วย
          if (result_application[0].insertId) {
            //เช็คว่า user นี้มี setting รึยัง
            const [isExisting] = await pool.query(
              `
              SELECT users_applications_id FROM users_applications_settings 
              WHERE users_applications_id = ?
            `,
              [result_application[0].insertId]
            );

            //ถ้ายังจะทำการ Insert บัญชีใหม่
            if (isExisting.length === 0) {
              // Insert Setting ของ User คนใหม่นี้เข้าไป
              await pool.query(
                `
              INSERT INTO users_applications_settings (users_applications_id, notifications_account_email, notifications_account_sms, created_at, updated_at) 
              VALUE (?, ?, ?, now(), now())
              `,
                [result_application[0].insertId, 1, 1]
              );
            }

            // แจ้ง Email สมัครใหม่
            let htmlContent = fs.readFileSync(
              path.join(
                __dirname + "/../../formmail/register-gmail-facebook.html"
              ),
              "utf8"
            );

            const mailOptions = {
              from: "JAPAN ALL PASS <system@japanallpass.com>",
              to: email,
              subject: "ขอบคุณสำหรับการสมัครสมาชิก",
              html: htmlContent,
            };

            transporter.sendMail(mailOptions, (error, info) => {
              if (error) {
                res.status(500).json({ error: error });
              } else {
                res.status(200).json({ status: "ส่งอีเมลสำเร็จ" });
              }
            });
          }

          return callBackLoginFacebook(facebook_id, email, req, res);
        }
      } else {
        //เช็คว่ามีบัญชีผูกกับ google email แล้วรึยัง
        const sqlselectUsersApplications =
          "SELECT * FROM users_applications WHERE facebook_email = ? AND deleted_at IS NULL";
        const gmailvalueUsersApplications = [email];
        const [rows3] = await pool.query(
          sqlselectUsersApplications,
          gmailvalueUsersApplications
        );

        //ถ้าผูกแล้ว
        if (rows3[0]) {
          return callBackLoginFacebook(facebook_id, email, req, res);
        }

        // ถ้า google address ที่เหมือนกันกับ facebook_email ลิงค์กับ facebook_email อื่นแล้วซึ่ง email ในบัญชีไม่ตรงกัน
        if (rows2[0].facebook_email && rows2[0].facebook_email !== email) {
          return res.status(400).json({
            message:
              "email ที่ตรงกับ google email ได้ผูกกับ google account อื่นแล้ว กรุณาถอนการลิงค์ออกเพื่อเชื่อมต่อกับ email ปัจจุบัน",
          });
        }

        //ถ้า google email มีในระบบและยังไม่ได้ผูกกับ google
        if (rows2[0].email && !rows1[0]) {
          const currentDate = new Date();
          const insertUpdateCredentialsQuery = `UPDATE users_credentials SET facebook_id= ?, updated_at=? WHERE email = ?`;
          const credentialsValuesUpdate = [
            facebook_id,
            currentDate,
            rows2[0].email,
          ];
          const [rows3] = await pool.query(
            insertUpdateCredentialsQuery,
            credentialsValuesUpdate
          );

          const insertUpdateApplicationsQuery = `UPDATE users_applications SET facebook_email= ?, updated_at=? WHERE email = ?`;
          const applicationsValuesUpdate = [email, currentDate, rows2[0].email];
          const [rows4] = await pool.query(
            insertUpdateApplicationsQuery,
            applicationsValuesUpdate
          );
          return callBackLoginFacebook(facebook_id, email, req, res);
        }
        return callBackLoginFacebook(facebook_id, email, req, res);
      }
    } catch (error) {
      console.log("Error executing query:", error);
      res.status(500).json({
        message: "Server interval error",
      });
    }
  },
  loginApple: async (req, res) => {
    try {
      const { apple_id, email, firstname, lastname, image } = req.body;

      //เช็คว่ามี email หรือ  google_id  อยูในระบบรึยัง
      const sqlselect =
        "SELECT * FROM users_credentials WHERE apple_id = ? AND deleted_at IS NULL";
      const sqlselectUsersApplications =
        "SELECT * FROM users_applications WHERE email = ? AND deleted_at IS NULL";
      const gmailvalueUsersApplications = [email];
      const [rows1] = await pool.query(sqlselect, [apple_id]);
      const [rows2] = await pool.query(
        sqlselectUsersApplications,
        gmailvalueUsersApplications
      );

      //ถ้ายังไม่มีทั้ง email และ google_id
      if (!rows1[0] && !rows2[0]) {
        const currentDate = new Date();
        const insertCredentialsQuery =
          "INSERT INTO users_credentials (apple_id, email, created_at, updated_at) VALUES (?, ?, ?, ?)";
        const credentialsValues = [apple_id, email, currentDate, currentDate];

        const result = await pool.query(
          insertCredentialsQuery,
          credentialsValues
        );

        //ถ้าสร้าง account ใหม่แล้วจะทำการสร้าง user applicatioon
        if (result[0].insertId) {
          const usersCredentialsId = result[0].insertId;
          const insertApplicationsQuery =
            "INSERT INTO users_applications (users_credentials_id, firstname, lastname, email, image, status_confirm_email, apple_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
          const applicationValues = [
            usersCredentialsId,
            firstname,
            lastname,
            email,
            image,
            1,
            email,
            currentDate,
            currentDate,
          ];

          const result_application = await pool.query(
            insertApplicationsQuery,
            applicationValues
          );

          //ถ้าสร้าง user_application เสร็จแล้วจะทำการสร้าง user_setting ของบัญชีนั้นๆขึ้นมาด้วย
          if (result_application[0].insertId) {
            //เช็คว่า user นี้มี setting รึยัง
            const [isExisting] = await pool.query(
              `
              SELECT users_applications_id FROM users_applications_settings 
              WHERE users_applications_id = ?
            `,
              [result_application[0].insertId]
            );

            //ถ้ายังจะทำการ Insert บัญชีใหม่
            if (isExisting.length === 0) {
              // Insert Setting ของ User คนใหม่นี้เข้าไป
              await pool.query(
                `
              INSERT INTO users_applications_settings (users_applications_id, notifications_account_email, notifications_account_sms, created_at, updated_at) 
              VALUE (?, ?, ?, now(), now())
              `,
                [result_application[0].insertId, 1, 1]
              );
            }

            // แจ้ง Email สมัครใหม่
            let htmlContent = fs.readFileSync(
              path.join(
                __dirname + "/../../formmail/register-gmail-facebook.html"
              ),
              "utf8"
            );

            const mailOptions = {
              from: "JAPAN ALL PASS <system@japanallpass.com>",
              to: email,
              subject: "ขอบคุณสำหรับการสมัครสมาชิก",
              html: htmlContent,
            };

            transporter.sendMail(mailOptions, (error, info) => {
              if (error) {
                res.status(500).json({ error: error });
              } else {
                res.status(200).json({ status: "ส่งอีเมลสำเร็จ" });
              }
            });
          }

          return callBackLoginApple(apple_id, email, req, res);
        }
      } else {
        //เช็คว่ามีบัญชีผูกกับ apple_id แล้วรึยัง
        const sqlselectUsersApplications =
          "SELECT * FROM users_applications WHERE apple_email = ? AND deleted_at IS NULL";
        const gmailvalueUsersApplications = [email];
        const [rows3] = await pool.query(
          sqlselectUsersApplications,
          gmailvalueUsersApplications
        );

        //ถ้าผูกแล้ว
        if (rows3[0]) {
          return callBackLoginApple(apple_id, email, req, res);
        }

        // ถ้า google address ที่เหมือนกันกับ google_email ลิงค์กับ google_email อื่นแล้วซึ่ง email ในบัญชีไม่ตรงกัน
        if (rows2[0].apple_email && rows2[0].apple_email !== email) {
          return res.status(400).json({
            message:
              "email ที่ตรงกับ apple email ได้ผูกกับ apple account อื่นแล้ว กรุณาถอนการลิงค์ออกเพื่อเชื่อมต่อกับ email ปัจจุบัน",
          });
        }

        //ถ้า google email มีในระบบและยังไม่ได้ผูกกับ google
        if (rows2[0].email && !rows1[0]) {
          const currentDate = new Date();
          const insertUpdateCredentialsQuery = `UPDATE users_credentials SET apple_id= ?, updated_at=? WHERE email = ?`;
          const credentialsValuesUpdate = [
            apple_id,
            currentDate,
            rows2[0].email,
          ];
          const [rows3] = await pool.query(
            insertUpdateCredentialsQuery,
            credentialsValuesUpdate
          );

          const insertUpdateApplicationsQuery = `UPDATE users_applications SET apple_email= ?, updated_at=? WHERE email = ?`;
          const applicationsValuesUpdate = [
            rows2[0].email,
            currentDate,
            rows2[0].email,
          ];
          const [rows4] = await pool.query(
            insertUpdateApplicationsQuery,
            applicationsValuesUpdate
          );
          return callBackLoginApple(apple_id, email, req, res);
        }
        return callBackLoginApple(apple_id, email, req, res);
      }
    } catch (error) {
      console.log("Error executing query:", error);
      res.status(500).json({
        message: "Server interval error",
      });
    }
  },
  addTraveler: async (req, res) => {
    try {
      let authHeader = req.headers["authorization"];
      let token_key = authHeader.replace("Bearer ", "");
      let profile_id = null;

      // Verify JWT token
      jwt.verify(token_key, process.env.SECRETKEY, async (err, decoded) => {
        if (err) {
          return res
            .status(400)
            .json({ error: "ข้อมูลของคุณหมดอายุแล้ว กรุณาลองใหม่อีกครั้ง" });
        } else {
          profile_id = decoded.profile_id;

          const {
            firstname,
            lastname,
            firstname_passport,
            lastname_passport,
            country_passport_id,
            prefix_id,
            gender_id,
            birthday,
            passport,
            is_booker,
            status_full,
          } = req.body;

          const { address, province_id, district_id, amphur_id, postal_code } =
            req.body;
          const { country_code, tel, email } = req.body;
          const { verifyDocument } = req.body;

          // Insert Traveler Data
          const [result_travelers] = await pool.query(
            `INSERT INTO users_applications_travelers 
               (users_applications_id, firstname, lastname, firstname_passport, lastname_passport,
                country_passport_id, prefix_id, gender_id, birthday, passport, is_booker, status_full, created_at, updated_at) 
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), now())`,
            [
              profile_id,
              firstname,
              lastname,
              firstname_passport,
              lastname_passport,
              country_passport_id,
              prefix_id,
              gender_id,
              birthday,
              passport,
              is_booker,
              status_full,
            ]
          );

          if (result_travelers.insertId) {
            // Insert Address Data
            const [result_travelers_address] = await pool.query(
              `INSERT INTO users_applications_travellers_address 
                 (traveler_id, address, province_id, district_id, amphur_id, postal_code, created_at, updated_at) 
                 VALUES (?, ?, ?, ?, ?, ?, now(), now())`,
              [
                result_travelers.insertId,
                address,
                province_id,
                district_id,
                amphur_id,
                postal_code,
              ]
            );

            if (result_travelers_address.insertId) {
              // Insert Contact Data
              const [result_travelers_contact] = await pool.query(
                `INSERT INTO users_applications_travelers_contact 
                   (traveler_id, country_code, tel, email, created_at, updated_at) 
                   VALUES (?, ?, ?, ?, now(), now())`,
                [result_travelers.insertId, country_code, tel, email]
              );

              if (
                result_travelers_contact.insertId &&
                verifyDocument &&
                verifyDocument.length > 0
              ) {
                // Insert Document Authentication Data
                for (const doc of verifyDocument) {
                  await pool.query(
                    `INSERT INTO users_applications_travelers_authentication 
                       (traveler_id, id_card, expiration_date, issue_date, card_issue_location, created_at, updated_at) 
                       VALUES (?, ?, ?, ?, ?, now(), now())`,
                    [
                      result_travelers.insertId,
                      doc.id_card,
                      doc.expiration_date,
                      doc.issue_date,
                      doc.card_issue_location,
                    ]
                  );
                }
              }

              return res.json({ status: "success" });
            } else {
              return res
                .status(500)
                .json({ message: "Error inserting traveler address" });
            }
          } else {
            return res
              .status(500)
              .json({ message: "Error inserting traveler" });
          }
        }
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  getTraveler: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      // Query to get traveler data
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

      // Send the result back in the response
      res.json({
        data: result,
      });
    } catch (error) {
      console.error("Error fetching traveler data:", error);
      res
        .status(500)
        .json({ message: "Server error while fetching traveler data" });
    }
  },
  syncGoogle: async (req, res) => {
    try {
      const { google_id, email } = req.body;

      const sqlselect = "SELECT * FROM users_credentials WHERE google_id = ?";
      const sqlselectUsersApplications =
        "SELECT * FROM users_applications WHERE google_email = ?";
      const gmailvalueUsersApplications = [email];
      const [rows1] = await pool.query(sqlselect, [google_id]);
      const [rows2] = await pool.query(
        sqlselectUsersApplications,
        gmailvalueUsersApplications
      );

      if (rows1[0] || rows2[0]) {
        return res.status(400).json({
          message: `Your account has been synced to other accounts already, please unsync before doing this process`,
        });
      }

      try {
        const profile_id = getUserIDFromJWTAuth(req, res);
        if (!profile_id) {
          return res.status(401).json({
            error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
          });
        }

        // Check if profile_id exists in users_applications
        const selectQuery = `SELECT * FROM users_applications WHERE users_applications_id  = ?`;
        const [rows1] = await pool.query(selectQuery, [profile_id]);

        if (rows1.length > 0) {
          const currentDate = new Date();
          const credentialsUpdateQuery = `UPDATE users_credentials SET google_id = ?, updated_at = ? WHERE users_credentials_id = ?`;
          const credentialsValueQuery = [
            google_id,
            currentDate,
            rows1[0].users_credentials_id,
          ];
          const [credentialsResult] = await pool.query(
            credentialsUpdateQuery,
            credentialsValueQuery
          );

          const applicationsUpdateQuery = `UPDATE users_applications SET google_email = ?, updated_at = ? WHERE users_credentials_id = ?`;
          const applicationsValueQuery = [
            email,
            currentDate,
            rows1[0].users_credentials_id,
          ];
          const [applicationsResult] = await pool.query(
            applicationsUpdateQuery,
            applicationsValueQuery
          );

          if (
            applicationsResult.affectedRows > 0 &&
            credentialsResult.affectedRows > 0
          ) {
            res
              .status(200)
              .json({ data: "You account has been synced successfully" });
          } else {
            return res
              .status(500)
              .json("Internal server error , please try again");
          }
        } else {
          return res.status(404).json("Not found the account");
        }
      } catch (error) {
        console.log(error);
        return res.status(500).json("Internal server error , please try again");
      }
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  syncFacebook: async (req, res) => {
    try {
      const { facebook_id, email } = req.body;

      const sqlselect = "SELECT * FROM users_credentials WHERE facebook_id = ?";
      const sqlselectUsersApplications =
        "SELECT * FROM users_applications WHERE facebook_email = ?";
      const facebookvalueUsersApplications = [email];
      const [rows1] = await pool.query(sqlselect, [facebook_id]);
      const [rows2] = await pool.query(
        sqlselectUsersApplications,
        facebookvalueUsersApplications
      );

      if (rows1[0] || rows2[0]) {
        return res.status(400).json({
          message: `Your account has been synced to other accounts already, please unsync before doing this process`,
        });
      }

      try {
        const profile_id = getUserIDFromJWTAuth(req, res);
        if (!profile_id) {
          return res.status(401).json({
            error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
          });
        }

        // Check if profile_id exists in users_applications
        const selectQuery = `SELECT * FROM users_applications WHERE users_applications_id  = ?`;
        const [rows1] = await pool.query(selectQuery, [profile_id]);

        if (rows1.length > 0) {
          const currentDate = new Date();
          const credentialsUpdateQuery = `UPDATE users_credentials SET facebook_id = ?, updated_at = ? WHERE users_credentials_id = ?`;
          const credentialsValueQuery = [
            facebook_id,
            currentDate,
            rows1[0].users_credentials_id,
          ];
          const [credentialsResult] = await pool.query(
            credentialsUpdateQuery,
            credentialsValueQuery
          );

          const applicationsUpdateQuery = `UPDATE users_applications SET facebook_email = ?, updated_at = ? WHERE users_credentials_id = ?`;
          const applicationsValueQuery = [
            email,
            currentDate,
            rows1[0].users_credentials_id,
          ];
          const [applicationsResult] = await pool.query(
            applicationsUpdateQuery,
            applicationsValueQuery
          );

          if (
            applicationsResult.affectedRows > 0 &&
            credentialsResult.affectedRows > 0
          ) {
            res
              .status(200)
              .json({ data: "You account has been synced successfully" });
          } else {
            return res
              .status(500)
              .json("Internal server error , please try again");
          }
        } else {
          return res.status(404).json("Not found the account");
        }
      } catch (error) {
        return res.status(500).json("Internal server error , please try again");
      }
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  syncApple: async (req, res) => {
    try {
      const { apple_id, email } = req.body;

      const sqlselect = "SELECT * FROM users_credentials WHERE apple_id = ?";
      const sqlselectUsersApplications =
        "SELECT * FROM users_applications WHERE apple_email = ?";
      const facebookvalueUsersApplications = [email];
      const [rows1] = await pool.query(sqlselect, [apple_id]);
      const [rows2] = await pool.query(
        sqlselectUsersApplications,
        facebookvalueUsersApplications
      );

      if (rows1[0] || rows2[0]) {
        return res.status(400).json({
          message: `Your account has been synced to other accounts already, please unsync before doing this process`,
        });
      }

      try {
        const profile_id = getUserIDFromJWTAuth(req, res);
        if (!profile_id) {
          return res.status(401).json({
            error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
          });
        }

        // Check if profile_id exists in users_applications
        const selectQuery = `SELECT * FROM users_applications WHERE users_applications_id  = ?`;
        const [rows1] = await pool.query(selectQuery, [profile_id]);

        if (rows1.length > 0) {
          const currentDate = new Date();
          const credentialsUpdateQuery = `UPDATE users_credentials SET apple_id = ?, updated_at = ? WHERE users_credentials_id = ?`;
          const credentialsValueQuery = [
            apple_id,
            currentDate,
            rows1[0].users_credentials_id,
          ];
          const [credentialsResult] = await pool.query(
            credentialsUpdateQuery,
            credentialsValueQuery
          );

          const applicationsUpdateQuery = `UPDATE users_applications SET apple_email = ?, updated_at = ? WHERE users_credentials_id = ?`;
          const applicationsValueQuery = [
            email,
            currentDate,
            rows1[0].users_credentials_id,
          ];
          const [applicationsResult] = await pool.query(
            applicationsUpdateQuery,
            applicationsValueQuery
          );

          if (
            applicationsResult.affectedRows > 0 &&
            credentialsResult.affectedRows > 0
          ) {
            res
              .status(200)
              .json({ data: "You account has been synced successfully" });
          } else {
            return res
              .status(500)
              .json("Internal server error , please try again");
          }
        } else {
          return res.status(404).json("Not found the account");
        }
      } catch (error) {
        return res.status(500).json("Internal server error , please try again");
      }
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  cancelSyncGoogle: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const selectQuery = `SELECT * FROM users_applications WHERE users_applications_id = ?`;
      const valueQuery = [profile_id];
      const [rows1] = await pool.query(selectQuery, valueQuery);

      if (rows1.length > 0) {
        const currentDate = new Date();
        const applicationsUpdateQuery =
          "UPDATE users_applications SET google_email = NULL, updated_at = ? WHERE users_credentials_id = ?";
        const applicationsUpdateValues = [
          currentDate,
          rows1[0].users_credentials_id,
        ];

        const credentialsUpdateQuery =
          "UPDATE users_credentials SET google_id = NULL, updated_at = ? WHERE users_credentials_id = ?";
        const credentialsUpdateValues = [
          currentDate,
          rows1[0].users_credentials_id,
        ];

        const credentialsResult = await pool.query(
          credentialsUpdateQuery,
          credentialsUpdateValues
        );
        const applicationsResult = await pool.query(
          applicationsUpdateQuery,
          applicationsUpdateValues
        );

        if (
          applicationsResult[0].affectedRows > 0 &&
          credentialsResult[0].affectedRows > 0
        ) {
          res.json({ message: "สำเร็จ" });
        } else {
          res
            .status(500)
            .json({ message: "เกิดข้อผิดพลาดในการยกเลิกการซิงค์ข้อมูล" });
        }
      }
    } catch (error) {
      console.log(error);
      res.status(500).json(error.message);
    }
  },
  cancelSyncFacebook: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const selectQuery = `SELECT * FROM users_applications WHERE users_applications_id = ?`;
      const valueQuery = [profile_id];
      const [rows1] = await pool.query(selectQuery, valueQuery);

      if (rows1.length > 0) {
        const currentDate = new Date();
        const applicationsUpdateQuery =
          "UPDATE users_applications SET facebook_email = NULL, updated_at = ? WHERE users_credentials_id = ?";
        const applicationsUpdateValues = [
          currentDate,
          rows1[0].users_credentials_id,
        ];

        const credentialsUpdateQuery =
          "UPDATE users_credentials SET facebook_id = NULL, updated_at = ? WHERE users_credentials_id = ?";
        const credentialsUpdateValues = [
          currentDate,
          rows1[0].users_credentials_id,
        ];

        const credentialsResult = await pool.query(
          credentialsUpdateQuery,
          credentialsUpdateValues
        );
        const applicationsResult = await pool.query(
          applicationsUpdateQuery,
          applicationsUpdateValues
        );

        if (
          applicationsResult[0].affectedRows > 0 &&
          credentialsResult[0].affectedRows > 0
        ) {
          res.json({ message: "สำเร็จ" });
        } else {
          // console.log(credentialsResult);
          // console.log(applicationsResult);
          res
            .status(500)
            .json({ message: "เกิดข้อผิดพลาดในการยกเลิกการซิงค์ข้อมูล" });
        }
      }
    } catch (error) {
      res.status(500).json(error.message);
    }
  },
  cancelSyncApple: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const selectQuery = `SELECT * FROM users_applications WHERE users_applications_id = ?`;
      const valueQuery = [profile_id];
      const [rows1] = await pool.query(selectQuery, valueQuery);

      if (rows1.length > 0) {
        const currentDate = new Date();
        const applicationsUpdateQuery =
          "UPDATE users_applications SET apple_email = NULL, updated_at = ? WHERE users_credentials_id = ?";
        const applicationsUpdateValues = [
          currentDate,
          rows1[0].users_credentials_id,
        ];

        const credentialsUpdateQuery =
          "UPDATE users_credentials SET apple_id = NULL, updated_at = ? WHERE users_credentials_id = ?";
        const credentialsUpdateValues = [
          currentDate,
          rows1[0].users_credentials_id,
        ];

        const credentialsResult = await pool.query(
          credentialsUpdateQuery,
          credentialsUpdateValues
        );
        const applicationsResult = await pool.query(
          applicationsUpdateQuery,
          applicationsUpdateValues
        );

        if (
          applicationsResult[0].affectedRows > 0 &&
          credentialsResult[0].affectedRows > 0
        ) {
          res.json({ message: "สำเร็จ" });
        } else {
          // console.log(credentialsResult);
          // console.log(applicationsResult);
          res
            .status(500)
            .json({ message: "เกิดข้อผิดพลาดในการยกเลิกการซิงค์ข้อมูล" });
        }
      }
    } catch (error) {
      res.status(500).json(error.message);
    }
  },
  sendEmailConfirm: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const [user] = await pool.query(
        "SELECT * FROM users_applications WHERE users_applications_id = ?",
        [profile_id]
      );

      const reference = generateRandomString(200);
      const userEmail = user[0].email;
      const payload = {
        profile_id: profile_id,
        reference: reference,
      };

      const [isPendingExisting] = await pool.query(
        `SELECT * FROM users_applications_confirm_email_pending WHERE users_applications_id = ?`,
        [profile_id]
      );

      if (isPendingExisting.length > 0) {
        //Delete all the remain pending
        await pool.query(
          `DELETE FROM users_applications_confirm_email_pending WHERE users_applications_id = ?`,
          [profile_id]
        );
      }

      //Insert new pending (result[0].insertId)
      await pool.query(
        `INSERT INTO users_applications_confirm_email_pending (reference, users_applications_id) VALUES (?, ?)`,
        [reference, profile_id]
      );

      const tokenJWTencode = jwt.sign(payload, process.env.SECRETKEY);
      const TOKEN = encodeToken(tokenJWTencode);

      let htmlContent = fs
        .readFileSync(
          path.join(__dirname + "/../../formmail/register-mail.html"),
          "utf8"
        )
        .replace("{website_url}", `${process.env.API_WEB_ORIGIN}`)
        // let htmlContent = fs.readFileSync('./formmail/register-mail.html', 'utf8').replace('{website_url}', 'http://localhost:3003')
        .replace("{TOKEN}", TOKEN);

      const mailOptions = {
        from: "JAPAN ALL PASS <system@japanallpass.com>",
        to: userEmail,
        subject: "ยืนยันอีเมล",
        html: htmlContent,
      };

      transporter.sendMail(mailOptions, (error, info) => {
        if (error) {
          console.log(error);
        } else {
          res.status(200).json({ status: "ส่งอีเมลสำเร็จ" });
        }
      });
    } catch (error) {
      res.status(500).json({ error: error });
    }
  },
  deleteTraveler: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const traveler_id = req.params.traveler_id; // Assuming you are passing traveler_id in the URL

      const [exiting_participation] = await pool.query(
        `
        SELECT * FROM users_applications_travelers WHERE users_applications_id = ? AND traveler_id = ?
      `,
        [profile_id, traveler_id]
      );
      if (exiting_participation && exiting_participation.length === 0) {
        return res
          .status(404)
          .json({ message: "Participation info not found" });
      }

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
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  updateTraveler: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const traveler_id = req.params.traveler_id; // Assuming traveler_id is passed in the URL

      const {
        firstname,
        lastname,
        firstname_passport,
        lastname_passport,
        country_passport_id,
        prefix_id,
        gender_id,
        birthday,
        passport,
        is_booker,
        status_full,
      } = req.body;

      const { address, province_id, district_id, amphur_id, postal_code } =
        req.body;
      const { country_code, tel, email } = req.body;
      const { verifyDocument } = req.body;

      const [exiting_participation] = await pool.query(
        `
        SELECT * FROM users_applications_travelers WHERE users_applications_id = ? AND traveler_id = ?
      `,
        [profile_id, traveler_id]
      );

      if (exiting_participation && exiting_participation.length === 0) {
        return res
          .status(404)
          .json({ message: "Participation info not found" });
      }

      // Update traveler basic info
      await pool.query(
        `UPDATE users_applications_travelers 
           SET firstname = ?, lastname = ?, firstname_passport = ?, lastname_passport = ?, 
               country_passport_id = ?, prefix_id = ?, gender_id = ?, birthday = ?, 
               passport = ?, is_booker = ?, status_full = ?, updated_at = now()
           WHERE users_applications_id = ? AND traveler_id = ?`,
        [
          firstname,
          lastname,
          firstname_passport,
          lastname_passport,
          country_passport_id,
          prefix_id,
          gender_id,
          birthday,
          passport,
          is_booker,
          status_full,
          profile_id,
          traveler_id,
        ]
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
            [
              traveler_id,
              doc.id_card,
              doc.expiration_date,
              doc.issue_date,
              doc.card_issue_location,
            ]
          );
        }
      }

      res.json({ status: "success" });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  addAddress: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const {
        is_default,
        firstname,
        lastname,
        address,
        province_id,
        district_id,
        amphur_id,
        postal_code,
        tel,
      } = req.body;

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
        [
          profile_id,
          is_default,
          firstname,
          lastname,
          address,
          province_id,
          district_id,
          amphur_id,
          postal_code,
          tel,
        ]
      );

      res.json({ status: "success" });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  getAddress: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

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
          `SELECT * FROM province WHERE province_id = ?`,
          [row.province_id]
        );
        const [result_amphur] = await pool.query(
          `SELECT * FROM amphur WHERE amphur_id  = ?`,
          [row.amphur_id]
        );
        const [result_district] = await pool.query(
          `SELECT * FROM district WHERE district_id  = ?`,
          [row.district_id]
        );

        row.province = result_province[0];
        row.amphur = result_amphur[0];
        row.district = result_district[0];
      }

      // console.log(result);

      res.json({
        data: result,
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  updateAddress: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const users_applications_address_id =
        req.params.users_applications_address_id; // Assuming traveler_id is passed in the URL

      const {
        is_default,
        firstname,
        lastname,
        address,
        province_id,
        district_id,
        amphur_id,
        postal_code,
        tel,
      } = req.body;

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
        [
          is_default,
          firstname,
          lastname,
          address,
          province_id,
          district_id,
          amphur_id,
          postal_code,
          tel,
          profile_id,
          users_applications_address_id,
        ]
      );

      res.json({ status: "success" });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  deleteAddress: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const users_applications_address_id =
        req.params.users_applications_address_id; // Assuming you are passing traveler_id in the URL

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
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  getCustomerSetting: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const [account_setting] = await pool.query(
        `
          SELECT * FROM users_applications_settings
          WHERE users_applications_id = ?
          `,
        [profile_id]
      );

      res.json({
        data: account_setting,
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  updateCustomerSetting: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const {
        news_promotions_email,
        news_promotions_sms,
        notifications_email,
        notifications_sms,
        notifications_account_email,
        notifications_account_sms,
      } = req.body;

      const [result_update] = await pool.query(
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

      if (result_update && result_update.affectedRows > 0) {
        res.json({ status: "success" });
      } else {
        res
          .status(500)
          .json({ message: "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง" });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  getCustomerSetting: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const [account_setting] = await pool.query(
        `
        SELECT * FROM users_applications_settings
        WHERE users_applications_id = ?
        `,
        [profile_id]
      );

      res.json({
        data: account_setting,
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  sendOTPPhoneConfirm: async (req, res) => {
    const profile_id = getUserIDFromJWTAuth(req, res);
    if (!profile_id) {
      return res.status(401).json({
        error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
      });
    }

    const { phoneValue } = req.body;
    const OTP = generateRandomNumber();
    const encryptOTP = CryptoJS.AES.encrypt(
      OTP.toString(),
      process.env.SECRETKEY
    ).toString();
    const currentDate = new Date();

    if (phoneValue === "" || !phoneValue) {
      res.status(400).json({ message: "โปรดระบุหมายเลขโทรศัพท์" });
    }

    if (phoneValue && phoneValue.length !== 10) {
      res.status(400).json({ message: "โปรดระบุหมายเลขโทรศัพท์" });
    }

    try {
      const querySelect =
        "SELECT * FROM phone_verifications WHERE users_applications_id = ?";
      const selectValue = [profile_id];
      const [rows1] = await pool.query(querySelect, selectValue);

      if (rows1[0]) {
        const insertUpdateValue =
          "UPDATE phone_verifications SET phone_number = ?, OTP = ?, updated_at = ? WHERE users_applications_id = ?";
        const updateValue = [phoneValue, encryptOTP, currentDate, profile_id];
        const [updateResult] = await pool.query(insertUpdateValue, updateValue);
        if (updateResult.affectedRows > 0) {
          try {
            const apiUrl = "https://smsapi-smscloud.eggdigital.com/sms/v2/send";

            await axios.post(
              apiUrl,
              {
                messages: [
                  {
                    destinations: [{ to: `66${phoneValue.substring(1)}` }],
                    from: "JAP",
                    text: `[JAPAN ALL PASS] รหัสยืนยัน: ${OTP} กรุณาใส่รหัสภายใน 5 นาที`,
                  },
                ],
              },
              {
                headers: {
                  "Content-Type": "application/json",
                  "x-api-key": process.env.EGGDIGITAL_API_KEY,
                },
              }
            );

            res.status(200).json({ message: "ส่ง OTP สำเร็จแล้ว" });
          } catch (error) {
            console.error("Error sending OTP:", error.message);
            res
              .status(400)
              .json(`ส่ง OTP ไม่สำเร็จเนื่องจาก : ${error.message}`);
          }
        } else {
          res.status(500).json({ message: "เกิดข้อผิดพลาดกับเซิร์ฟเวอร์" });
        }
      } else {
        const insertSelect =
          "INSERT INTO phone_verifications (users_applications_id, phone_number, OTP, created_at, updated_at) VALUE (?, ?, ?, ?, ?)";
        const queryValue = [
          profile_id,
          phoneValue,
          encryptOTP,
          currentDate,
          currentDate,
        ];
        const result = await pool.query(insertSelect, queryValue);
        if (result[0].insertId) {
          try {
            const apiUrl = "https://smsapi-smscloud.eggdigital.com/sms/v2/send";

            await axios.post(
              apiUrl,
              {
                messages: [
                  {
                    destinations: [{ to: `66${phoneValue.substring(1)}` }],
                    from: "JAP",
                    text: `[JAPAN ALL PASS] รหัสยืนยัน: ${OTP} กรุณาใส่รหัสภายใน 5 นาที`,
                  },
                ],
              },
              {
                headers: {
                  "Content-Type": "application/json",
                  "x-api-key": process.env.EGGDIGITAL_API_KEY,
                },
              }
            );

            res.status(200).json({ message: "ส่ง OTP สำเร็จแล้ว" });
          } catch (error) {
            console.error("Error sending OTP:", error.message);
            res
              .status(400)
              .json(`ส่ง OTP ไม่สำเร็จเนื่องจาก : ${error.message}`);
          }
        } else {
          res.status(500).json({ message: "เกิดข้อผิดพลาดกับเซิร์ฟเวอร์" });
        }
      }
    } catch (error) {
      console.error("Error sending OTP:", error.message);
      res
        .status(400)
        .json({ message: `ส่ง OTP ไม่สำเร็จเนื่องจาก : ${error.message}` });
    }
  },
  verifyPhoneConfirm: async (req, res) => {
    const profile_id = getUserIDFromJWTAuth(req, res);
    if (!profile_id) {
      return res.status(401).json({
        error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
      });
    }

    const { otpValue } = req.body;

    const selectQuery =
      "SELECT * FROM phone_verifications WHERE users_applications_id = ?";
    const selectValue = [profile_id];
    const [rows1] = await pool.query(selectQuery, selectValue);

    if (!rows1[0]) {
      //เช็ค OTP ที่กรอกเข้าไป กับ OTP ในฐานข้อมูล
      res.status(400).json({ message: "รหัสยืนยัน OTP ไม่ถูกต้อง" });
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
        const deleteRow = `DELETE FROM phone_verifications WHERE users_applications_id = ?`;
        const deleteValue = [profile_id];
        await pool.query(deleteRow, deleteValue);

        res.status(400).json({ message: "รหัสยืนยัน OTP ไม่ถูกต้อง" });
      } else {
        // res.json('สำเร็จ');
        const DBotp = rows1[0].OTP;
        const bytes = CryptoJS.AES.decrypt(
          DBotp.toString(),
          process.env.SECRETKEY
        );
        const decryptedOTP = bytes.toString(CryptoJS.enc.Utf8);

        // console.log('OTP ที่ Dcode มาแล้ว :', decryptedOTP);

        if (decryptedOTP === otpValue) {
          //เปลี่ยนสถานะที่ user-applications
          const updateApplicationsPhone =
            "UPDATE users_applications SET tel = ? , status_confirm_phone = ?, updated_at = ? WHERE users_applications_id = ?";
          const updateApplicationsPhoneValue = [
            rows1[0].phone_number,
            1,
            currentTime,
            profile_id,
          ];
          const resultUpdatePhone = await pool.query(
            updateApplicationsPhone,
            updateApplicationsPhoneValue
          );
          // console.log(resultUpdatePhone)
          if (resultUpdatePhone[0].affectedRows > 0) {
            //ลบ row ที่ phone-verify
            const deleteRow = `DELETE FROM phone_verifications WHERE users_applications_id = ?`;
            const deleteValue = [profile_id];
            const deleteResult = await pool.query(deleteRow, deleteValue);

            if (deleteResult[0].affectedRows > 0) {
              res.status(200).json({ message: "สำเร็จ" });
            } else {
              res.status(500).json({ message: "เกิดข้อผิดพลาดกับเซิร์ฟเวอร์" });
            }
          } else {
            res.status(500).json({ message: "เกิดข้อผิดพลาดกับเซิร์ฟเวอร์" });
          }
        } else {
          res
            .status(400)
            .json({
              message: "รหัสยืนยัน OTP ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
            });
        }
      }
    }
  },
  sendOTPEmailConfirm: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      // Check if there is an active OTP and if it has expired
      const [otp_info] = await pool.query(
        `SELECT * FROM user_email_otp_verifications WHERE users_applications_id = ?`,
        [profile_id]
      );

      if (otp_info.length > 0) {
        const otpTimestamp = new Date(otp_info[0].created_at);
        const now = new Date();
        const diffInMinutes = (now - otpTimestamp) / (1000 * 60); // Convert milliseconds to minutes

        if (diffInMinutes < 0.5) {
          // OTP is still active
          return res.json({ status: "active", data: otp_info });
        }

        await pool.query(
          `DELETE FROM user_email_otp_verifications WHERE users_applications_id = ?`,
          [profile_id]
        );
      }

      // Find all emails associated with this account
      const [user_emails] = await pool.query(
        `SELECT email, google_email, facebook_email, apple_email FROM users_applications WHERE users_applications_id = ?`,
        [profile_id]
      );

      // Generate a new OTP
      const OTP = generateRandomNumber();
      const encryptOTP = CryptoJS.AES.encrypt(
        OTP.toString(),
        process.env.SECRETKEY
      ).toString();

      // Insert the OTP into the database
      const [result_insert_otp] = await pool.query(
        `INSERT INTO user_email_otp_verifications (users_applications_id, OTP, created_at) VALUES (?, ?, NOW())`,
        [profile_id, encryptOTP]
      );

      if (result_insert_otp.affectedRows > 0) {
        // console.log("OTP successfully inserted:", OTP);

        // Filter and create the list of recipient emails (remove null/undefined emails)
        const recipientEmails = [user_emails[0].email]
          .filter((email) => email) // Remove null or undefined emails
          .reduce((uniqueEmails, email) => {
            if (!uniqueEmails.includes(email)) {
              uniqueEmails.push(email);
            }
            return uniqueEmails;
          }, []);

        // Read and update the email template with the OTP code
        let htmlContent = fs
          .readFileSync(
            path.join(
              __dirname +
                "/../../formmail/otp-delete-account-verification-mail.html"
            ),
            "utf8"
          )
          .replace("{OTP_CODE}", `${OTP}`);

        // Send emails to all recipients in parallel
        const sendEmails = async () => {
          try {
            await Promise.all(
              recipientEmails.map((email) =>
                transporter.sendMail({
                  from: "JAPAN ALL PASS <system@japanallpass.com>",
                  to: email,
                  subject: "รหัส OTP สำหรับการยืนยันอีเมล",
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

        // Respond to the client
        res.json({
          status: "success",
          message: "รหัส OTP ถูกส่งไปที่ Email สำเร็จ",
        });
      } else {
        throw new Error("Failed to insert OTP");
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  verifyOTPEmailConfirm: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }
      const { otpValue } = req.body;

      // Find OTP info in the database
      const [otp_info] = await pool.query(
        `SELECT * FROM user_email_otp_verifications WHERE users_applications_id = ?`,
        [profile_id]
      );

      if (otp_info.length === 0) {
        return res.status(404).json({ message: "ไม่พบรหัส OTP" });
      }

      // Check if OTP is expired
      const otpTimestamp = new Date(otp_info[0].created_at);
      const now = new Date();
      const diffInMinutes = (now - otpTimestamp) / (1000 * 60); // Convert milliseconds to minutes

      if (diffInMinutes > 5) {
        return res
          .status(400)
          .json({ message: "OTP หมดอายุแล้ว กรุณาขอรหัส OTP ใหม่อีกครั้ง" });
      }

      // Decrypt and validate OTP
      const DBotp = otp_info[0].OTP;
      const bytes = CryptoJS.AES.decrypt(
        DBotp.toString(),
        process.env.SECRETKEY
      );
      const decryptedOTP = bytes.toString(CryptoJS.enc.Utf8);

      if (decryptedOTP !== otpValue) {
        return res
          .status(400)
          .json({ message: "รหัส OTP ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง" });
      }

      // Update user application status_email
      const [result_user_verifying] = await pool.query(
        `UPDATE users_applications 
        SET status_confirm_email = ?
        WHERE users_applications_id = ?`,
        [1, profile_id]
      );

      if (result_user_verifying && result_user_verifying.affectedRows > 0) {
        //Delete OTP history
        await pool.query(
          `DELETE FROM user_email_otp_verifications WHERE users_applications_id = ?`,
          [profile_id]
        );

        res.json({ status: "success", message: "Email ถูกยืนยันสำเร็จ" });
      } else {
        res
          .status(500)
          .json({ message: "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง" });
      }
    } catch (error) {
      console.error("Error in email verifying OTP:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  sendOTPDeleteAccount: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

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
      const encryptOTP = CryptoJS.AES.encrypt(
        OTP.toString(),
        process.env.SECRETKEY
      ).toString();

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
        ]
          .filter((email) => email) // Remove null or undefined emails
          .reduce((uniqueEmails, email) => {
            if (!uniqueEmails.includes(email)) {
              uniqueEmails.push(email);
            }
            return uniqueEmails;
          }, []);

        // Read and update the email template with the OTP code
        let htmlContent = fs
          .readFileSync(
            path.join(
              __dirname +
                "/../../formmail/otp-delete-account-verification-mail.html"
            ),
            "utf8"
          )
          .replace("{OTP_CODE}", `${OTP}`);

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
        res.json({
          status: "success",
          message: "OTP sent to all associated emails",
          data: result_insert_otp,
        });
      } else {
        throw new Error("Failed to insert OTP");
      }
    } catch (error) {
      console.error("Error in deleteAccountSendOTP:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  checkOTPDeleteAccount: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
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
        const diffInSeconds = (now - otpTimestamp) / 1000; // Convert milliseconds to seconds
        const timeLeft = Math.max(300 - diffInSeconds, 0); // 300 seconds = 5 minutes

        if (diffInMinutes < 5) {
          // OTP is still active
          return res.status(200).json({
            status: "active",
            data: {
              ...otp_info[0],
              time_left: Math.round(timeLeft),
            },
          });
        }

        // Delete expired OTP
        await pool.query(
          `DELETE FROM user_delete_verifications WHERE users_applications_id = ?`,
          [profile_id]
        );

        return res
          .status(200)
          .json({ status: "inactive", message: "OTP expired and removed" });
      }

      // No OTP found
      return res
        .status(404)
        .json({ status: "not_found", message: "No OTP found for this user" });
    } catch (error) {
      console.error("Error in deleteAccountCheckOTP:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  verifyOTPDeleteAccount: async (req, res) => {
    try {
      const profile_id = getUserIDFromJWTAuth(req, res);
      if (!profile_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const { otpValue } = req.body;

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
      const bytes = CryptoJS.AES.decrypt(
        DBotp.toString(),
        process.env.SECRETKEY
      );
      const decryptedOTP = bytes.toString(CryptoJS.enc.Utf8);

      if (decryptedOTP !== otpValue) {
        return res
          .status(400)
          .json({ message: "OTP is incorrect, please try again" });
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
      await pool.query(
        `DELETE FROM user_delete_verifications WHERE users_applications_id = ?`,
        [profile_id]
      );

      res.json({ status: "success", message: "Account deleted successfully" });
    } catch (error) {
      console.error("Error deleting the account:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  sendOTPResetPassword: async (req, res) => {
    try {
      const { email } = req.body;

      if (!email) {
        return res.status(400).json({ message: "กรุณาระบุอีเมล" });
      }

      //ทำการหา user ในระบบโดยใช้ email ในการอ้างอิง
      const [find_user] = await pool.query(
        `SELECT users_applications_id FROM users_applications WHERE email = ? AND deleted_at IS NULL`,
        [email]
      );
      if (find_user && find_user.length === 0) {
        return res
          .status(404)
          .json({
            message: `ไม่พบบัญชีผู้ใช้งานอีเมล ${email} กรุณาลองใหม่อีกครั้ง`,
          });
      }
      const profile_id = find_user[0].users_applications_id;

      // Check if there is an active OTP and if it has expired
      const [otp_info] = await pool.query(
        `SELECT * FROM user_reset_password_otp_verifications WHERE users_applications_id = ?`,
        [profile_id]
      );

      if (otp_info.length > 0) {
        const otpTimestamp = new Date(otp_info[0].created_at);
        const now = new Date();
        const diffInMinutes = (now - otpTimestamp) / (1000 * 60); // Convert milliseconds to minutes

        // 3 Minutes limit for 1 time
        if (diffInMinutes < 0.5) {
          // OTP is still active
          return res.json({ status: "active", data: otp_info });
        }

        await pool.query(
          `DELETE FROM user_reset_password_otp_verifications WHERE users_applications_id = ?`,
          [profile_id]
        );
      }

      // Generate a new OTP
      const OTP = generateRandomNumber();
      const encryptOTP = CryptoJS.AES.encrypt(
        OTP.toString(),
        process.env.SECRETKEY
      ).toString();

      // Insert the OTP into the database
      const [result_insert_otp] = await pool.query(
        `INSERT INTO user_reset_password_otp_verifications (users_applications_id, OTP, created_at) VALUES (?, ?, NOW())`,
        [profile_id, encryptOTP]
      );

      if (result_insert_otp.affectedRows > 0) {
        // console.log("OTP successfully inserted:", OTP);

        // Filter and create the list of recipient emails (remove null/undefined emails)
        const recipientEmails = [email]
          .filter((email) => email) // Remove null or undefined emails
          .reduce((uniqueEmails, email) => {
            if (!uniqueEmails.includes(email)) {
              uniqueEmails.push(email);
            }
            return uniqueEmails;
          }, []);

        // Read and update the email template with the OTP code
        let htmlContent = fs
          .readFileSync(
            path.join(
              __dirname +
                "/../../formmail/otp-delete-account-verification-mail.html"
            ),
            "utf8"
          )
          .replace("{OTP_CODE}", `${OTP}`);

        // Send emails to all recipients in parallel
        const sendEmails = async () => {
          try {
            await Promise.all(
              recipientEmails.map((email) =>
                transporter.sendMail({
                  from: "JAPAN ALL PASS <system@japanallpass.com>",
                  to: email,
                  subject: "รหัส OTP สำหรับการลืมรหัสผ่าน",
                  html: htmlContent,
                })
              )
            );
            // console.log("Email sent successfully.");
          } catch (error) {
            console.error("Failed to send some emails:", error);
            throw new Error("Some emails failed to send");
          }
        };

        // Start sending emails
        await sendEmails();

        const [result_insert_otp] = await pool.query(
          `SELECT * FROM user_reset_password_otp_verifications WHERE users_applications_id = ? AND OTP = ?`,
          [profile_id, encryptOTP]
        );

        // Respond to the client
        res.json({
          status: "success",
          message: "OTP sent to the target email",
          data: result_insert_otp,
        });
      } else {
        throw new Error("Failed to insert OTP");
      }
    } catch (error) {
      console.error("Error :", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  verifyOTPResetPassword: async (req, res) => {
    try {
      const { otpValue, email } = req.body;

      if (!email) {
        return res.status(400).json({ message: "กรุณาระบุอีเมล" });
      }

      //ทำการหา user ในระบบโดยใช้ email ในการอ้างอิง
      const [find_user] = await pool.query(
        `SELECT users_applications_id FROM users_applications WHERE email = ? AND deleted_at IS NULL`,
        [email]
      );
      if (find_user && find_user.length === 0) {
        return res
          .status(404)
          .json({
            message: `ไม่พบบัญชีผู้ใช้งานอีเมล ${email} กรุณาลองใหม่อีกครั้ง`,
          });
      }
      const profile_id = find_user[0].users_applications_id;

      // Find OTP info in the database
      const [otp_info] = await pool.query(
        `SELECT * FROM user_reset_password_otp_verifications WHERE users_applications_id = ?`,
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
        await pool.query(
          `DELETE FROM user_reset_password_otp_verifications WHERE users_applications_id = ?`,
          [profile_id]
        );

        return res
          .status(400)
          .json({ message: "OTP is expired, please request a new OTP" });
      }

      // Decrypt and validate OTP
      const DBotp = otp_info[0].OTP;
      const bytes = CryptoJS.AES.decrypt(
        DBotp.toString(),
        process.env.SECRETKEY
      );
      const decryptedOTP = bytes.toString(CryptoJS.enc.Utf8);

      if (decryptedOTP !== otpValue) {
        return res
          .status(400)
          .json({ message: "OTP is incorrect, please try again" });
      }

      // Update status of user_reset_password_otp_verifications to be success
      const [update_status] = await pool.query(
        `
          UPDATE user_reset_password_otp_verifications 
          SET status = 'success'
          WHERE users_applications_id = ?`,
        [profile_id]
      );

      if (update_status.affectedRows > 0) {
        res.json({
          status: "success",
          message: "Your OTP is updated to be success",
        });
      } else {
        res
          .status(500)
          .json({ message: "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง" });
      }
    } catch (error) {
      console.error("Error :", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  verifyOTPFinalResetPassword: async (req, res) => {
    try {
      const { email, password, confirm_password } = req.body;

      if (!email) {
        return res.status(400).json({ message: "กรุณาระบุอีเมล" });
      }
      if (!password) {
        return res.status(400).json({ message: "กรุณาระบุรหัสผ่าน" });
      }
      if (password && password.length < 8) {
        return res
          .status(400)
          .json({ message: "รหัสผ่านต้องมีขั้นต่ำ 8 ตัวอักษร" });
      }

      //ทำการหา user ในระบบโดยใช้ email ในการอ้างอิง
      const [find_user] = await pool.query(
        `
          SELECT users_credentials_id, users_applications_id 
          FROM users_applications WHERE email = ? AND deleted_at IS NULL`,
        [email]
      );
      if (find_user && find_user.length === 0) {
        return res
          .status(404)
          .json({
            message: `ไม่พบบัญชีผู้ใช้งานอีเมล ${email} กรุณาลองใหม่อีกครั้ง`,
          });
      }
      const profile_id = find_user[0].users_applications_id;
      const credential_id = find_user[0].users_credentials_id;

      // Check confirming password if it's correct
      if (password !== confirm_password) {
        return res
          .status(400)
          .json({ message: "กรุณายืนยันรหัสผ่านให้ถูกต้อง" });
      }

      // Check status of user_reset_password_otp_verifications to be success
      const [checking_status_reset_password] = await pool.query(
        `
          SELECT status FROM user_reset_password_otp_verifications WHERE users_applications_id = ?
        `,
        [profile_id]
      );
      if (
        checking_status_reset_password &&
        checking_status_reset_password.length === 0
      ) {
        return res
          .status(400)
          .json({
            message:
              "บัญชีนี้ยังไม่ได้ยืนยันรหัส OTP กรุณายืนยัน OTP ก่อนเปลี่ยนรหัสผ่าน",
          });
      }

      if (checking_status_reset_password[0].status !== "success") {
        return res
          .status(400)
          .json({
            message:
              "บัญชีนี้ยังไม่ได้ยืนยันรหัส OTP กรุณายืนยัน OTP ก่อนเปลี่ยนรหัสผ่าน",
          });
      }

      const password_encrypt = CryptoJS.AES.encrypt(
        password.toString(),
        process.env.SECRETKEY
      ).toString();

      const [updating_result] = await pool.query(
        `
          UPDATE users_credentials SET password = ?, updated_at = NOW() WHERE users_credentials_id = ? AND deleted_at IS NULL 
        `,
        [password_encrypt, credential_id]
      );

      if (updating_result && updating_result.affectedRows > 0) {
        await pool.query(
          `
            DELETE FROM user_reset_password_otp_verifications WHERE users_applications_id = ?
          `,
          [profile_id]
        );

        return res.json({
          status: "success",
          message: "Your password has been changed successfully",
        });
      } else {
        return res
          .status(500)
          .json({ message: "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง" });
      }
    } catch (error) {
      console.error("Error :", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
  getTripplannerAffiliateForUserMobile: async (req, res) => {
    try {
      const user_id = getUserIDFromJWTAuth(req, res);
      if (!user_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }

      const page = parseInt(req.query.page) || null;
      const limit = parseInt(req.query.limit) || null;
      const offset = (page - 1) * limit;

      let [count] = await pool.query(
        `SELECT 
                    COUNT(*) AS total_count
                 FROM trip_planner 
                 WHERE user_id = ? `,
        [user_id]
      );
      count = count[0].total_count; // Total number of items

      // ดึงข้อม฿ูล trip_planner ตาม user_id
      let user_tripplanners
      if(limit && page){
        [user_tripplanners] = await pool.query(
          `SELECT 
                      trip_planner_id, 
                      name,
                      point,
                      view,
                      status_share,
                      status_buy,
                      banner_image,
                      highlights,
                      detail,
                      sold,
                      created_at
                  FROM trip_planner 
                  WHERE user_id = ? 
                  ORDER BY created_at DESC 
                  LIMIT ? OFFSET ?`,
          [user_id, limit, offset]
        );
    } else {
      [user_tripplanners] = await pool.query(
        `SELECT 
                    trip_planner_id, 
                    name,
                    point,
                    view,
                    status_share,
                    status_buy,
                    banner_image,
                    highlights,
                    detail,
                    sold,
                    created_at
                FROM trip_planner 
                WHERE user_id = ? 
                ORDER BY created_at DESC `,
        [user_id]
      );
    }

      if (user_tripplanners && user_tripplanners.length === 0) {
        return res.json({ count, user_tripplanners });
      }

      // ✅ แปลงวันที่เป็น "dd/mm/yyyy"
      user_tripplanners = user_tripplanners.map((trip) => {
        const date = new Date(trip.created_at);
        const day = String(date.getDate()).padStart(2, "0");
        const month = String(date.getMonth() + 1).padStart(2, "0"); // เดือนเริ่มที่ 0
        const year = date.getFullYear();

        return {
          ...trip,
          created_at: `${day}/${month}/${year}`, // 🔥 แปลงตรงนี้
        };
      });

      //ดึง Banner ตามจังหวัดที่เลือก
      for (const item of user_tripplanners) {
        if (item.banner_image) continue;
        const [destinations] = await pool.query(
          `
                            SELECT trip_planner_list.province_trip_id, province_trip.image_path, province_trip.country_id FROM trip_planner_list 
                            JOIN province_trip ON
                                province_trip.province_trip_id = trip_planner_list.province_trip_id
                            WHERE trip_planner_id = ?
                        `,
          [item.trip_planner_id]
        );
        const uniqueIds = new Set(
          destinations.map((item) => item.province_trip_id)
        );
        if (uniqueIds.size === 1) {
          item.banner_image = destinations[0].image_path;
        } else {
          const [japan_banner_image] = await pool.query(
            `SELECT * FROM country WHERE country_code = ?`,
            ["JPY"]
          );
          item.banner_image = japan_banner_image[0].country_image;
        }
      }

      //ดึงราคาทั้งหมดของแต่ละทริป
      user_tripplanners = await Promise.all(
        user_tripplanners.map(async (item) => {
          let [trip_planner_jr_popular] = await pool.query(
            `
                      SELECT * FROM trip_planner_popular_product 
                      JOIN products ON
                              products.products_id = trip_planner_popular_product.products_id
                      WHERE trip_planner_id = ?
                      `,
            [item.trip_planner_id]
          );
          trip_planner_jr_popular = await getProductDetailDataMore(
            trip_planner_jr_popular
          );
          let [trip_planner_product] = await pool.query(
            `
                      SELECT * FROM trip_planner_product 
                      JOIN products ON
                              products.products_id = trip_planner_product.products_id
                      WHERE trip_planner_id = ?
                      `,
            [item.trip_planner_id]
          );
          trip_planner_product = await getProductDetailDataMore(
            trip_planner_product
          );
          let trip_planner_product_other = [];
          [trip_planner_product_other] = await pool.query(
            `
                      SELECT * FROM trip_planner_product_other 
                          JOIN products ON
                              products.products_id = trip_planner_product_other.products_id
                          JOIN trip_planner ON
                              trip_planner.trip_planner_id = trip_planner_product_other.trip_planner_id
                      WHERE trip_planner_product_other.trip_planner_id = ?
                  `,
            [item.trip_planner_id]
          );
          trip_planner_product_other = await getProductDetailDataMore(
            trip_planner_product_other
          );

          const [ratePoint] = await pool.query(`
                   SELECT * FROM rate_point WHERE rate_point_id = 1
                   `);

          const products_price = [
            ...trip_planner_jr_popular,
            ...trip_planner_product,
            ...trip_planner_product_other,
          ]
            .map((e) => parseFloat(e.product_price))
            .reduce((acc, curr) => acc + curr, 0);

          return {
            ...item,
            products_price: parseFloat(products_price)
              .toFixed(2)
              .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
            expected_commission: parseFloat(
              parseFloat(products_price) *
                (parseFloat(ratePoint[0].rate_price || 1) / 100)
            )
              .toFixed(2)
              .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
          };
        })
      );

      res.json({ count, user_tripplanners });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  },
  cancelOrder: async (req, res) => {
    try {
      const user_id = getUserIDFromJWTAuth(req, res);
      if (!user_id) {
        return res.status(401).json({
          error: "Unauthorized: Token ไม่ถูกต้องหรือหมดอายุ",
        });
      }
      const { order_id } = req.params;

      // Update the order's status to canceled and set the created_at timestamp to the current time
      const [cancel_order] = await pool.query(
        `UPDATE \`order\` SET status_cancel = ?, created_at = NOW() WHERE order_id = ? AND status_cancel = 0`,
        [1, order_id]
      );

      // If no rows were affected, it means the order was either already canceled or not found.
      if (cancel_order.affectedRows === 0) {
        return res
          .status(400)
          .json({
            status: "failed",
            message: "Order is already canceled or not found.",
          });
      }

      const [order] = await pool.query(
        "SELECT * FROM `order` WHERE order_id = ?",
        [order_id]
      );

      if (order[0] && order[0].coupons_id) {
        //check how many coupon left
        const [coupon_get] = await pool.query(
          `SELECT * FROM users_applications_coupons WHERE users_applications_id = ? AND coupons_id = ?`,
          [user_id, order[0].coupons_id]
        );

        if (coupon_get.length > 0) {
          //Return coupon uage by -1 if it already 0 , let it be 0
          const return_coupon_usage =
            coupon_get[0].usage > 0 ? parseInt(coupon_get[0].usage) - 1 : 0;
          await pool.query(
            `UPDATE users_applications_coupons SET \`usage\` = ?, used_at = ? WHERE users_applications_id = ? AND coupons_id = ?`,
            [return_coupon_usage, null, user_id, order[0].coupons_id]
          );
        }
      }

      // If the update was successful, respond with a success message.
      res
        .status(200)
        .json({
          status: "success",
          message: "Order has been successfully canceled.",
        });
    } catch (error) {
      console.error("Error canceling order:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  },
};

module.exports = custormerController;
