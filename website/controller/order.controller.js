const pool = require("../../database/index");
const CryptoJS = require("crypto-js");
const jwt = require("jsonwebtoken");
const axios = require("axios");
const nodemailer = require("nodemailer");
const fs = require("fs");
const puppeteer = require("puppeteer");
const path = require("path");
const { bahttext } = require("bahttext");
const FormData = require("form-data");
const crypto = require("crypto");
const Omise = require("omise");
const moment = require("moment");
const e = require("express");
const publicKey = "pkey_test_5yg8021klnelz1tnucg";
const secretKey = "skey_test_5yg8023501ewk1q4o76";
const omise = new Omise({
  publicKey: publicKey,
  secretKey: secretKey,
  omiseVersion: "2019-05-29",
});

function formatDate(date) {
    // สร้าง Date Object ที่คำนวณเวลาจาก UTC ให้เป็นเวลาไทย
    const thaiDate = new Date(date.getTime() + (7 * 60 * 60 * 1000)); // เพิ่ม 7 ชั่วโมง

    const day = thaiDate.getUTCDate().toString().padStart(2, '0');
    const month = (thaiDate.getUTCMonth() + 1).toString().padStart(2, '0'); // เดือนเป็นแบบ 0-11
    const year = thaiDate.getUTCFullYear();

    return `${day}-${month}-${year}`;
}
async function mailhokuto(number_order){

  let sql = `
      SELECT
          *
      FROM \`order\`
      WHERE number_order = ?`
  const [data_order] = await pool.query(sql, number_order);
        console.log('order_id ',data_order[0].order_id)
  let sql2 = `
      SELECT
          *
      FROM order_traveler
      WHERE order_id = ?`
  const [data_order_traveler] = await pool.query(sql2, data_order[0].order_id);
  let mail = []
  let customerName = `${data_order[0].firstname} ${data_order[0].lastname}`
  const createdAt = new Date(data_order[0].created_at);
  const formattedDate = createdAt.toLocaleDateString("th-TH");
  let productHtml = []
  for(const traveler of data_order_traveler){
      if(traveler.hotel_id){
          let sql3 = `
              SELECT
                  *
              FROM hotel
              WHERE id = ?`
          const [data_hotel] = await pool.query(sql3, traveler.hotel_id);
          mail.push(data_hotel[0].email)
      }
  }
  productHtml.push(`
      <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
        Order Number : <span style="font-weight: normal;">${number_order}</span>
      </p>
      <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
        Customer Name : ${customerName}
      </p>
      <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
        Order Date : ${formattedDate}
      </p>
      <p style="font-size: 16px; margin-bottom: 4px">
        Please take the following steps to check and coordinate to ensure the order is handled efficiently.
      </p>
  `)
  let htmlContent = fs.readFileSync(
    path.join(__dirname + "/../../formmail/mail_order_hokuto.html"),
    "utf8"
  )
  htmlContent = htmlContent.replace("{invoiceNo}", number_order)
                          .replace("{productHtml}", productHtml)
  let message = ''
  if(mail.length > 0){
      for(const Email of mail){
          let mailOptions = {
            from: "JAPAN ALL PASS <system@japanallpass.com>",
            to: Email,
            subject: "Order notification",
            html: htmlContent, // Use HTML content here
          };
        
          transporter.sendMail(mailOptions, async function (error, info) {
            if (error) {
              console.log(error);
              responseData = { status: "failed", message: error.message }
              message = 'มีข้อผิดพลาดในการส่งเมล'
            } else {
              message = 'ส่งเมลสำเสร็จ'
            }
          });
      }
  }else{
    message = 'ไม่พบเมลของเจ้าของร้านค้า'
  }
  return message
}
// คำนวณวันที่ย้อนหลัง 7 วัน
function getDateBefore7Days(date) {
  const d = new Date(date); // สร้าง Date object จากวันที่ที่ได้รับ
  if (isNaN(d)) {
    console.error("Invalid date for calculation:", date);
    return "Invalid Date";
  }
  
  d.setDate(d.getDate() - 7); // ลดวันที่ลง 7 วัน
  return formatDate(d); // ใช้ฟังก์ชัน formatDate ที่เราเขียนมาแสดงวันที่ในรูปแบบ DD-MM-YYYY
}
function convertThaiDateToISO(thaiDate) {
    const [day, month, year] = thaiDate.split('/');
    // ปรับปีจากพุทธศักราช (2568) ให้เป็นคริสต์ศักราช (2025)
    const gregorianYear = parseInt(year) - 543;
    return `${gregorianYear}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}
async function updateStock(order_id){
    console.log('order_id: ',order_id)
    let response = ''
    let sql = `
      SELECT
        ot.*,
        p.source
      FROM order_traveler ot
      JOIN products p ON ot.products_id = p.products_id
      WHERE order_id = ?`
    const [data_traveler] = await pool.query(sql, order_id);
    for(const traveler of data_traveler){
      if(traveler.source == 'hotel_hokuto'){
        const dateList = [];
        const checkIn = new Date(traveler.check_In);
        const checkOut = new Date(traveler.check_out);
        while (checkIn < checkOut) {
            dateList.push(checkIn.toLocaleDateString("th-TH"));  // เพิ่มวันที่ในรูปแบบภาษาไทย
            checkIn.setDate(checkIn.getDate() + 1);  // เพิ่มวันถัดไป
        }
        for(const item of dateList){
          const formattedDates = convertThaiDateToISO(item);
          let sql2 = `
            SELECT
              hotel_stock_id,
              stock,
              in_use,
              status
            FROM hotel_stock
            WHERE hotel_plans_id = ? AND date = ?`
          const [data_stock] = await pool.query(sql2, [traveler.hotel_plans_id, formattedDates]);
          const NumberInUse =  data_stock[0].in_use + 1
          let sqlUpdate = `
          UPDATE hotel_stock
          SET 
              in_use = ?, 
              updated_at = NOW()
          WHERE hotel_stock_id = ?`
          const values = [NumberInUse, data_stock[0].hotel_stock_id]
          const data = await pool.query(sqlUpdate, values)
          if(data.affectedRows === 0){
              response = "Update Unsuccessful"
          }else{
              response = 'Insert Successful'
          }
        }
      }
    }
    return response
}
const getFormattedLocalDate = () => {
  const now = new Date();

  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  const dayName = days[now.getDay()]; // Local Day
  const day = now.getDate().toString().padStart(2, "0"); // Local Date
  const month = months[now.getMonth()]; // Local Month
  const year = now.getFullYear(); // Local Year
  const hours = now.getHours().toString().padStart(2, "0"); // Local Hours
  const minutes = now.getMinutes().toString().padStart(2, "0"); // Local Minutes
  const seconds = now.getSeconds().toString().padStart(2, "0"); // Local Seconds

  return `${dayName}, ${day} ${month} ${year} ${hours}:${minutes}:${seconds}`;
};

const orderNoti = async (order) => {
  const TOKEN = "7447811736:AAGTyXLpY4rYobsRjkuGTsxg2K8N0CdhTik"; // API Token ของบอท
  const CHAT_ID = process.env.CHAT_ID_NOTI; // Chat ID ของกลุ่ม

  const indent = "\u2003"; // ใช้ EM SPACE (เว้น 3 ช่อง)

  const formatDate = (dateString) => {
    if (!(dateString instanceof Date)) {
      dateString = new Date(dateString); // Convert to Date if it's not already
    }

    return dateString
      .toLocaleString("en-GB", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
      .replace(",", ""); // ✅ Remove extra comma
  };

  // 🔹 ย่อลิงก์ Backoffice
  async function shortenURL(longUrl) {
    try {
      const response = await axios.get(
        `https://tinyurl.com/api-create.php?url=${encodeURIComponent(longUrl)}`
      );
      return response.data;
    } catch (error) {
      console.error("❌ Error shortening URL:", error);
      return longUrl;
    }
  }

  // 🔹 ฟังก์ชันส่งข้อความไปยัง Telegram
  async function sendMessage(text) {
    const url = `https://api.telegram.org/bot${TOKEN}/sendMessage`;
    const payload = {
      chat_id: CHAT_ID,
      text: text,
      parse_mode: "HTML", // ✅ ใช้ HTML Mode แต่ไม่ใช้ <br>
    };

    try {
      const response = await axios.post(url, payload);
      // console.log("📩 Message sent successfully:", response.data);
    } catch (error) {
      console.error(
        "❌ Error sending message:",
        error.response?.data || error.message
      );
      console.log(error);
    }
  }

  function groupTravelers(travelers) {
    // Create a Map to store grouped data
    const grouped = new Map();

    travelers.forEach((traveler) => {
      const {
        order_id,
        day,
        json_data,
        source,
        products_id,
        type,
        type_en,
        product_name,
        code_products,
        type_form_linktivity,
      } = traveler;

      // Create a unique key for each combination of day and products_id
      let key;
      if (source === "customize") {
        key = `${json_data}_${products_id}`;
      } else {
        key = `${day}_${products_id}`;
      }

      // If the key doesn't exist in the map, create an initial object
      if (!grouped.has(key)) {
        if (source === "customize") {
          const jsonObj = JSON.parse(json_data);
          const day = Object.entries(jsonObj)
            .map(([key, value]) => `${key}: ${value}`)
            .join(" | ");
          product_name_package = `${product_name} - ${day}`;

          grouped.set(key, {
            order_id,
            product_name: product_name_package,
            day: day,
            products_id,
            type_form_linktivity,
            code_products,
            count: [],
          });
        } else {
          product_name_package = `${product_name} - ${day}`;

          grouped.set(key, {
            order_id,
            product_name: product_name_package,
            day: day,
            products_id,
            type_form_linktivity,
            code_products,
            count: [],
          });
        }
      }

      // Get the existing object from the map
      const group = grouped.get(key);

      // Find if the type already exists in the count array
      let countItem = group.count.find((item) => {
        return item.name === type_en;
      });

      // If it doesn't exist, add a new entry with the initial count
      if (!countItem) {
        countItem = { name: type_en, value: 0 };
        group.count.push(countItem);
      }

      // Increment the value for this type
      countItem.value += 1;
    });

    // Convert the Map values to an array
    return Array.from(grouped.values());
  }

  // 🔹 ดึงข้อมูลสินค้าในออเดอร์
  let order_travelers = [];
  try {
    [order_travelers] = await pool.query(
      `
      SELECT 
        order_traveler.order_id, 
        order_traveler.type, 
        sub_type_product.name AS type_en, 
        products.products_id, 
        products_plans.day, 
        products.product_name,
        products.code_products, 
        products.type_form_linktivity,
        products.source,
        products_plans.json_data
      FROM order_traveler 
      JOIN products ON products.products_id = order_traveler.products_id
      JOIN products_plans ON products_plans.products_plans_id = order_traveler.products_plans_id
      LEFT JOIN type_product ON type_product.name = order_traveler.type
      LEFT JOIN sub_type_product ON sub_type_product.type_product_id = type_product.type_product_id
      WHERE order_traveler.order_id = ?`,
      [order.order_id]
    );
  } catch (error) {
    console.error("❌ Error fetching order travelers:", error);
    return;
  }

  order_travelers = groupTravelers(order_travelers);
  order_travelers = order_travelers.map((item) => {
    return {
      ...item,
      count: item.count.map((c) => ({
        name: c.name ? c.name : "Quantity",
        value: c.value,
      })),
    };
  });

  // ✅ แสดง count เป็นข้อความ
  const renderCount = (countArray) => {
    return countArray
      .map((c) => `${indent}👤<b>${c.name}</b>: ${c.value}`)
      .join("\n");
  };

  // 🔹 ปรับการแสดงผลของ Items (ใช้ \n แทน <br>)
  // order_travelers = order_travelers.map(
  //   (item) =>
  //     `\u2003• <b>${item.product_name}</b>\n${indent}[<b>${item.code_products}</b>]\n${indent}🏷️ Type: <i>${item.type_form_linktivity === 10 ? "Voucher" : "E-ticket"
  //     }</i>`
  // );
  // ✅ เตรียมข้อความสำหรับแต่ละ item
  order_travelers = order_travelers.map((item) => {
    const countText = renderCount(item.count || []);
    return `
  \u2003• <b>${item.product_name}</b>\n${indent}[<b>${
      item.code_products
    }</b>]\n${indent}🏷️ Type: <i>${
      item.type_form_linktivity === 10 ? "Voucher" : "E-ticket"
    }</i>\n${countText}`.trim();
  });

  // 🔹 ย่อลิงก์ Backoffice
  const longUrl = `https://backoffice.japanallpass.com/order/order_dashboard_all?_token=mLhky7VNR3HdeGariJLaEYVkbr01umfMoj34K2xH&search=${order.number_order}`;
  const shortUrl = await shortenURL(longUrl);

  let paymentChannel;
  switch (order.channel_code) {
    case "CC":
      paymentChannel = "Credit Card";
      break;
    case "PPQR":
    case "QR":
      paymentChannel = "QR Code";
      break;
    default:
      paymentChannel = order.channel_code;
  }

  // 🔹 ส่งข้อความไปยัง Telegram
  await sendMessage(
    `<b>🔔 แจ้งเตือน! คำสั่งซื้อสำเร็จ! 🚀</b>
    --------------------------------------
    📄 <b>Order number:</b> ${order.number_order}
    📧 <b>Email:</b> ${order.email}
    👤 <b>CusName:</b> ${order.firstname} ${order.lastname}
    --------------------------------------
    🛍️ <b>Items:</b>\n${order_travelers.join("\n")}
    --------------------------------------
    💳 <b>Payment method:</b> ${paymentChannel}
    💰 <b>Total:</b> ${order.sum_price} ฿
    🔗 <b>URL backoffice:</b> <a href="${shortUrl}"> Link For Check</a>
    🕒 <b>Created at:</b> ${formatDate(order.created_at)}`
  );
};

const orderErrorNoti = async (number_order, topic, message) => {
  const TOKEN = "7447811736:AAGTyXLpY4rYobsRjkuGTsxg2K8N0CdhTik"; // API Token ของบอท
  const CHAT_ID = process.env.CHAT_ID_ERROR_NOTI; // Chat ID ของกลุ่ม

  async function sendMessage(text) {
    const url = `https://api.telegram.org/bot${TOKEN}/sendMessage`;
    const payload = {
      chat_id: CHAT_ID,
      text: text,
      parse_mode: "HTML", // ✅ ใช้ HTML Mode แต่ไม่ใช้ <br>
    };

    try {
      const response = await axios.post(url, payload);
      // console.log("📩 Message sent successfully:", response.data);
    } catch (error) {
      console.error(
        "❌ Error sending message:",
        error.response?.data || error.message
      );
      console.log(error);
    }
  }

  // 🔹 ส่งข้อความไปยัง Telegram
  await sendMessage(
    `<b>🔔 แจ้งเตือน! เกิดปัญหาระบบจำหน่ายตั๋ว! 🚀</b>
    --------------------------------------
    📄 <b>Order number:</b> ${number_order}
    📧 <b>Topic:</b> ${topic}
    🛍️ <b>Message:</b> ${message}
     --------------------------------------
    🕒 <b>Time:</b> ${getFormattedLocalDate()}
    `
  );
};

const orderEmailNoti = async (order_id) => {
  const TOKEN = "7447811736:AAGTyXLpY4rYobsRjkuGTsxg2K8N0CdhTik"; // API Token ของบอท
  const CHAT_ID = process.env.CHAT_ID_EMAIL_NOTI; // Chat ID ของกลุ่ม

  const [order] = await pool.query("SELECT * FROM `order` WHERE order_id = ?", [
    order_id,
  ]);

  if (order && order.length === 0) {
    return null;
  }
  // 🔹 ส่งข้อความไปยัง Telegram
  await sendMessage(
    `<b>🔔 แจ้งเตือน! ระบบส่งเมล! 🚀</b>
      --------------------------------------
      📄 <b>Order number:</b> ${order[0].number_order}
      📧 <b>Email:</b> ${order[0].email}
      👤 <b>CusName:</b> ${order[0].firstname} ${order[0].lastname}
      --------------------------------------
      📩 <b>Status:</b> PASS
      🕒 <b>Time:</b> ${getFormattedLocalDate()}
      `
  );

  async function sendMessage(text) {
    const url = `https://api.telegram.org/bot${TOKEN}/sendMessage`;
    const payload = {
      chat_id: CHAT_ID,
      text: text,
      parse_mode: "HTML", // ✅ ใช้ HTML Mode แต่ไม่ใช้ <br>
    };

    try {
      const response = await axios.post(url, payload);
      // console.log("📩 Message sent successfully:", response.data);
    } catch (error) {
      console.error(
        "❌ Error sending message:",
        error.response?.data || error.message
      );
      console.log(error);
    }
  }
};

const orderEmailNotiLimon = async (order_id) => {
  const TOKEN = "7447811736:AAGTyXLpY4rYobsRjkuGTsxg2K8N0CdhTik"; // API Token ของบอท
  const CHAT_ID = process.env.CHAT_ID_EMAIL_NOTI; // Chat ID ของกลุ่ม

  const [order] = await pool.query("SELECT * FROM `order` WHERE order_id = ?", [
    order_id,
  ]);

  if (order && order.length === 0) {
    return null;
  }
  // 🔹 ส่งข้อความไปยัง Telegram
  await sendMessage(
    `<b>🔔 แจ้งเตือน! ส่งไฟล์ตั๋วสินค้า Limon ให้ลูกค้า! 🚀</b>
      --------------------------------------
      📄 <b>Order number:</b> ${order[0].number_order}
      📧 <b>Email:</b> ${order[0].email}
      👤 <b>CusName:</b> ${order[0].firstname} ${order[0].lastname}
      --------------------------------------
      📩 <b>Status:</b> PASS
      🕒 <b>Time:</b> ${getFormattedLocalDate()}
      `
  );

  async function sendMessage(text) {
    const url = `https://api.telegram.org/bot${TOKEN}/sendMessage`;
    const payload = {
      chat_id: CHAT_ID,
      text: text,
      parse_mode: "HTML", // ✅ ใช้ HTML Mode แต่ไม่ใช้ <br>
    };

    try {
      const response = await axios.post(url, payload);
      // console.log("📩 Message sent successfully:", response.data);
    } catch (error) {
      console.error(
        "❌ Error sending message:",
        error.response?.data || error.message
      );
      console.log(error);
    }
  }
};

const orderTrackingNoti = async (order_id, tracking_no) => {
  const TOKEN = "7447811736:AAGTyXLpY4rYobsRjkuGTsxg2K8N0CdhTik"; // API Token ของบอท
  const CHAT_ID = process.env.CHAT_ID_EMAIL_NOTI; // Chat ID ของกลุ่ม

  const [order] = await pool.query("SELECT * FROM `order` WHERE order_id = ?", [
    order_id,
  ]);

  if (order && order.length === 0) {
    return null;
  }
  // 🔹 ส่งข้อความไปยัง Telegram
  await sendMessage(
    `<b>🔔 แจ้งเตือน! ระบบส่งเลข Track No. ให้ลูกค้า! 🚀</b>
      --------------------------------------
      📄 <b>Order number:</b> ${order[0].number_order}
      📧 <b>Email:</b> ${order[0].email}
      📦 <b>Tracking Number:</b> ${tracking_no}
      👤 <b>CusName:</b> ${order[0].firstname} ${order[0].lastname}
      --------------------------------------
      📩 <b>Status:</b> PASS
      🕒 <b>Time:</b> ${getFormattedLocalDate()}
      `
  );

  async function sendMessage(text) {
    const url = `https://api.telegram.org/bot${TOKEN}/sendMessage`;
    const payload = {
      chat_id: CHAT_ID,
      text: text,
      parse_mode: "HTML", // ✅ ใช้ HTML Mode แต่ไม่ใช้ <br>
    };

    try {
      const response = await axios.post(url, payload);
      // console.log("📩 Message sent successfully:", response.data);
    } catch (error) {
      console.error(
        "❌ Error sending message:",
        error.response?.data || error.message
      );
      console.log(error);
    }
  }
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

function ensureToken(req, res, next) {
  const bearerHeader = req.headers["authorization"];
  if (typeof bearerHeader !== "undefined") {
    const bearer = bearerHeader.split(" ");
    const bearerToken = bearer[1];
    req.token = bearerToken;
    next();
  } else {
    res.sendStatus(401); // Unauthorized
  }
}
async function ReceiptAPI2c2p(number_order, email) {
  try {
    let results = [];
    let response = null;

    // Retry 4 times if it fails
    const maxRetries = 4;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        if (number_order) {
          const apiResponse = await axios.post(
            `${process.env.API_WEB_ORIGIN}/api/order/oreder_receipt`,
            {
              number_order: number_order,
            }
          );
          response = apiResponse.data.data;
        }
        break; // ถ้าไม่ error ก็ break ออกจาก loop
      } catch (err) {
        console.warn(
          `Attempt ${attempt} at ${number_order} failed: ${err.message}`
        );
        if (attempt === maxRetries) throw err; // ถ้าครบ 4 ครั้งแล้วยัง error ก็โยน error ออกไป
        await new Promise((res) => setTimeout(res, 1000)); // รอ 1 วินาที ก่อน retry
      }
    }

    if (response) {
      for (const i of response) {
        pdfPath = path.join(__dirname, "..", "..", i.path);
        results.push({ voucher: pdfPath });
      }
    }

    // const products_sent_later = await pool.query(`
    //   SELECT DISTINCT(products.product_name)
    //   FROM order_traveler
    //   JOIN \`order\` ON order_traveler.order_id = \`order\`.order_id
    //   JOIN products ON order_traveler.products_id = products.products_id
    //   WHERE \`order\`.number_order = ? AND products.source = 'customize'
    // `, [number_order]);

    let products_sent_later_html = "";
    // if(products_sent_later[0].length > 0) {
    //   products_sent_later_html = `
    //     <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">สินค้าอื่นๆที่ส่งภายหลัง</p>
    //      <ul style="list-style-type: circle; padding-left: 20px; margin: 0;">
    //         ${products_sent_later[0].map(item => `<li>${item.product_name}</li>`).join('')}
    //      </ul>
    //   `;
    // } else {
    //   products_sent_later_html = ``;
    // }

    let htmlContent = fs.readFileSync(
      path.join(__dirname + "/../../formmail/mail_confirm_money.html"),
      "utf8"
    );
    htmlContent = htmlContent
      .replace("{invoiceNo}", number_order)
      .replace("{products_sent_later}", products_sent_later_html);

    let mailOptions = {
      from: "JAPAN ALL PASS <system@japanallpass.com>",
      to: email,
      subject: "confirm order",
      html: htmlContent,
      attachments: [
        ...results
          .filter((result) => result.voucher) // Only include successful downloads
          .map((result) => ({
            filename: path.basename(result.voucher),
            path: result.voucher,
          })),
      ],
    };

    transporter.sendMail(mailOptions, async function (error, info) {
      if (error) {
        console.log(error);
        return { status: "failed", message: error.message };
      } else {
        return true;
      }
    });
    return true;
  } catch (error) {
    console.error("Error executing query:", error);
    throw new Error("Internal server error"); // ควรใช้ throw แทนการส่ง response กลับใน API function
  }
}
function padWithZeroes(number, length) {
  // Convert the number to a string
  let str = number.toString();

  // Prepend zeroes until the string reaches the desired length
  while (str.length < length) {
    str = "0" + str;
  }

  const code_user = "C" + str;

  return code_user;
}

async function getAddress(order_id) {
  const [rows] = await pool.query("SELECT * FROM `order` WHERE order_id = ?", [
    order_id,
  ]);
  const [district] = await pool.query(
    "SELECT * FROM `district` WHERE district_id = ?",
    [rows[0].district_id]
  );
  const [amphur] = await pool.query(
    "SELECT * FROM `amphur` WHERE amphur_id = ?",
    [rows[0].amphur_id]
  );
  const [province] = await pool.query(
    "SELECT * FROM `province` WHERE province_id = ?",
    [rows[0].province_id]
  );

  const address =
    rows[0].address +
    " " +
    district[0].name +
    " " +
    amphur[0].name +
    " " +
    province[0].name +
    " " +
    +rows[0].postal_code;
  return address;
}

function modDri(numId) {
  const sub1 = numId % 16;
  const sub1Hex = sub1.toString(16).padStart(2, "0").toUpperCase();
  const sub2 = numId % 4096;
  const sub2Hex = sub2.toString(16).padStart(3, "0").toUpperCase();
  const sub3Hex = numId.toString(16).padStart(6, "0").toUpperCase();

  const structure = `${sub1Hex}/${sub2Hex}/${sub3Hex}`;
  return structure;
}

function groupTravelersIntoOrderProducts(travelers) {
  // Create a Map to store grouped data
  const grouped = new Map();

  travelers.forEach((traveler) => {
    const {
      order_id,
      day,
      json_data,
      source,
      products_id,
      type,
      status_download,
      price,
      product_name,
      image,
      form_product_id,
      prefix,
      firstname,
      lastname,
      path_vouher,
      path_vouher2, // Destructure path_voucher from traveler objects
      hotel_id,
      hotel_plans_id,
      check_In,
      check_out,
      number_guests,
      Installment_payment,
    } = traveler;

    // Create a unique key for each combination of day and products_id
    let key;
    if (source === "customize") {
      key = `${json_data}_${products_id}`;
    } else {
      key = `${day}_${products_id}`;
    }

    // If the key doesn't exist in the map, create an initial object
    if (!grouped.has(key)) {
      if (source === "customize") {
        const jsonObj = JSON.parse(json_data);
        const day = Object.entries(jsonObj)
          .map(([key, value]) => `${key}: ${value}`)
          .join(" | ");

        grouped.set(key, {
          order_id,
          form_product_id,
          product_name,
          image,
          day: day,
          products_id,
          count: [],
          total_price: {},
          sum_price: 0,
          status_download,
          source,
          order_traveler_names: [], // Initialize an empty array for traveler names
        });
      } else {
        grouped.set(key, {
          order_id,
          form_product_id,
          product_name,
          image,
          day: day,
          products_id,
          count: [],
          total_price: {},
          sum_price: 0,
          status_download,
          source,
          hotel_id,
          hotel_plans_id,
          check_In,
          check_out,
          number_guests,
          Installment_payment,
          order_traveler_names: [], // Initialize an empty array for traveler names
        });
      }
    }

    // Get the existing object from the map
    const group = grouped.get(key);

    // Find if the type already exists in the count array
    let countItem = group.count.find((item) => {
      return item.name === type;
    });

    // If it doesn't exist, add a new entry with the initial count
    if (!countItem) {
      countItem = { name: type, value: 0 };
      group.count.push(countItem);
    }

    // Increment the value for this type
    countItem.value += 1;

    // Convert price to a float to ensure numeric addition
    const priceFloat = parseFloat(price);

    // Update the total price for the specific type
    if (!group.total_price[type]) {
      group.total_price[type] = 0; // Initialize the total price for this type
    }
    group.total_price[type] += priceFloat; // Add the price of the traveler to the total price

    // Add the price to the overall sum_price
    group.sum_price += priceFloat;

    // Add traveler name details and path_voucher to order_traveler_names
    group.order_traveler_names.push({
      prefix,
      firstname,
      lastname,
      path_vouher,
      path_vouher2,
      form_product_id,
    });
  });

  // Convert the Map values to an array
  return Array.from(grouped.values());
}

async function SendmailDataEticket(product) {
  try {
    let productHtml = [];
    let adultCount = "";
    let childCount = "";

    const date = moment(product.created_at).locale("th");
    const buddhistYear = date.year() + 543; // เพิ่มปี พ.ศ.
    const dateFormatted = date.format(`DD/MM/${buddhistYear}`);

    if (product.adult_count > 0) {
      adultCount = `<p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">ผู้ใหญ่จำนวน ${product.adult_count} คน</p><br>`;
    }

    if (product.child_count > 0) {
      childCount = `<p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">เด็กจำนวน ${product.child_count} คน</p><br>`;
    }
    productHtml.push(`
      <p style="font-size: 16px; margin-bottom: 16px;">
        <span style="color: #ff0000; font-weight: bold;">JAPAN ALL PASS</span> ขอนำส่งตั๋ว e - ticket ตามไฟล์แนบค่ะ
      </p>
      <p style="font-weight: bold; font-size: 16px; margin-bottom: 16px;">
        บัตร ${product.product_name}
      </p>
      <p style="font-size: 16px; margin-bottom: 16px;">
        จองโดย : <span style="font-size: 16px; margin-bottom: 4px">คุณ ${product.firstname} ${product.lastname}</span>
      </p>
      <p style="font-size: 16px; margin-bottom: 16px;">
        อายุการใช้งาน (Plan) : <span style="font-size: 16px; margin-bottom: 4px">${product.day}</span>
      </p>
      <p style="font-size: 16px; margin-bottom: 16px;">
        จองวันที่ : <span style="font-size: 16px; margin-bottom: 4px">${dateFormatted}</span>
      </p>
      <div style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
        ${adultCount}
        ${childCount}
      </div>
      <div class="horizontal-line"></div>
    `);   
    return productHtml;  
  } catch (error) {
    console.error("Error executing request:", error);
    return res 
      .status(500)
      .json({ success: false, error: "Internal server error" });
  }
} 

async function get2C2PReceipt(invoiceNo) {
  const MERCHANT_ID = "764764000014153"; // Your 2C2P Merchant ID
  const SECRET_KEY = process.env.SECRETKEY2C2P;
  const INQUIRY_URL = process.env.API2C2P_INQUERY;
 
  try { 
    const payload = {
      merchantID: MERCHANT_ID,
      invoiceNo: invoiceNo,
      locale: "en",
    };

    const token = jwt.sign(payload, SECRET_KEY, { algorithm: "HS256" });
    const dataReq = {
      payload: token,
    };

    // ✅ Send request to 2C2P Transaction Inquiry API
    const response = await axios.post(INQUIRY_URL, dataReq);
    const dataToken = response.data.payload;
    const decoded_data = jwt.verify(dataToken, SECRET_KEY);

    // ✅ Check if the response contains the receipt URL
    if (decoded_data && decoded_data.respCode === "0000") {
      return decoded_data; // Extract receipt link
    } else {
      return `Error: ${decoded_data.respDesc || "Transaction not found"}`;
    }
  } catch (error) {
    console.error(
      "❌ API Request Error:",
      error.response?.data || error.message
    );
    return "Error retrieving receipt link";
  }
}
const formatDateToThailandTimeZone = (date) => {
  const options = {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: 'Asia/Bangkok',
  };

    // ใช้ Intl.DateTimeFormat เพื่อนำวันที่มาแปลงให้เป็นรูปแบบที่ต้องการ
    const formattedDate = new Intl.DateTimeFormat('en-GB', options).format(new Date(date));
    
    // คืนค่าที่ได้จากการแปลงวันที่ให้เป็นรูปแบบ "YYYY-MM-DD"
    return formattedDate.split('/').reverse().join('-'); // แปลงจาก "DD/MM/YYYY" เป็น "YYYY-MM-DD"

};

async function OrederReceiptInstallment(num){
    try {
      const number_order = num
      let Data = [];
      let statusData = "";
      let statusData_vat = "";
      let filePath = "";
      let name_coupons = "";
      let coupons_price = 0;
      let coupons_price_vat = 0;
      let vat = 0;
      let vat_hotel = 0
      let bayOneGetOne = ""
      // Query ข้อมูล order
      const [orderRows] = await pool.query(
        "SELECT * FROM `order` WHERE number_order = ?",
        [number_order]
      );
      // ตรวจสอบว่ามีข้อมูล order หรือไม่
      if (orderRows.length === 0) {
        return res.status(404).json({ error: "Order not found" });
      }
      coupons_price = orderRows[0].coupons_price;
      coupons_price_vat = orderRows[0].coupons_price_vat;
      const createdAt = new Date(orderRows[0].updated_at);
      // ดึงค่า day, month, year
      const day = String(createdAt.getDate()).padStart(2, "0");
      const month = String(createdAt.getMonth() + 1).padStart(2, "0");
      const year = createdAt.getFullYear();

      // แปลงเป็นรูปแบบ dd/mm/yyyy
      const formattedDate = `${day}/${month}/${year}`;
      const name =
        "คุณ " + orderRows[0].firstname + " " + orderRows[0].lastname;

      // ดึงที่อยู่จาก district, amphur และ province
      const [district] = await pool.query(
        "SELECT * FROM `district` WHERE `district_id` = ?",
        [orderRows[0].district_id]
      );
      const [amphur] = await pool.query(
        "SELECT * FROM `amphur` WHERE `amphur_id` = ?",
        [orderRows[0].amphur_id]
      );
      const [province] = await pool.query(
        "SELECT * FROM `province` WHERE `province_id` = ?",
        [orderRows[0].province_id]
      );

      const address =
        orderRows[0].address +
        " " +
        (district.length > 0 ? district[0].name : "") +
        " " +
        (amphur.length > 0 ? amphur[0].name : "") +
        " " +
        (province.length > 0 ? province[0].name : "") +
        " " +
        orderRows[0].postal_code;

      // ดึงข้อมูลคูปอง

      if (orderRows[0].coupons_id != null) {
        const [coupons] = await pool.query(
          "SELECT * FROM `coupons` WHERE `coupons_id` = ?",
          [orderRows[0].coupons_id]
        );
        if (coupons.length > 0) {
          name_coupons = `${coupons[0].coupon_name}(คูปองส่วนลด)`;
          // coupons_price = (orderRows[0].price - orderRows[0].sum_price).toFixed(2);
        }
      }

      const div_cc =
        orderRows[0].channel_code == "CC"
          ? '<div class="checked"><img src="https://api.japanallpass.com/imagesApi/img/check.png" alt="" /></div>'
          : '<div class="check"></div>';
      const div_qr =
        orderRows[0].channel_code === "QR" ||
        orderRows[0].channel_code === "MobileBanking" ||
        orderRows[0].channel_code === "PPQR"
          ? '<div class="checked"><img src="https://api.japanallpass.com/imagesApi/img/check.png" alt="" /></div>'
          : '<div class="check"></div>';

      // Query ข้อมูล order_traveler
      const [ordertraveler] = await pool.query(
        "SELECT * FROM `order_traveler` WHERE order_id = ? GROUP BY products_plans_id",
        [orderRows[0].order_id]
      );

      let product_list = [];
      let product_list_vat = [];
      let product_list_vat_hokuto = []; // Store product list for hotel_hokuto
      let number = 1;
      let numberVat = 1;
      let numberVatHokuto = 1; // Counter for hotel_hokuto
      let priceSum = 0;
      let priceSumVat = 0;
      let priceSumVatHokuto = 0; // Price sum for hotel_hokuto
      let hotel_count = 0
      let limit = 0;
      let pages = 1;
      let limitVat = 0;
      let pagesVat = 1;
      let limitVatHokuto = 0; // Limit for hotel_hokuto
      let pagesVatHokuto = 1; // Pages for hotel_hokuto
      let productSource = ""; // Store the product source for later use
      let check_In = ""; // Store check-in date
      let check_out = ""; // Store check-out date
      let price_Installment = 0.00
      let Installment_payment_vat = ''
      let start_installment = 0

      for (let row2 of ordertraveler) {
        const [products] = await pool.query(
          `SELECT * FROM products WHERE products_id = ?`,
          [row2.products_id]
        );
        // Store the product source for later use
        if (products.length > 0) {
          productSource = products[0].source;
        }
        // Store check-in and check-out dates for hotel_hokuto
        if (productSource === "hotel_hokuto") {
          check_In = row2.check_In || "";
          check_out = row2.check_out || "";
          price_Installment = price_Installment + 1000
        }
        console.log(price_Installment)
        const [products_plans] = await pool.query(
          `SELECT * FROM products_plans WHERE products_plans_id = ?`,
          [row2.products_plans_id]
        );
        let name = ``;
        if (products[0].source === "customize") {
          const jsonString = products_plans[0].json_data; // สมมติเป็น string JSON
          const jsonObj = JSON.parse(jsonString);
          const htmlList = Object.entries(jsonObj)
            .map(([key, value]) => `${key}: ${value}`)
            .join(" | ");
          name = `${products[0].product_name} - ${htmlList} - ${formatDateToThailandTimeZone(row2.day_departure)}`;
        } else {
          name = `${products[0].product_name} - ${products_plans[0].day} `;
        }
      
        const [rows] = await pool.query(
          "SELECT COUNT(*) as count FROM `order_traveler` WHERE products_plans_id = ? AND order_id = ?",
          [row2.products_plans_id, orderRows[0].order_id]
        );

        const count = rows[0].count;

        const status_vat = products[0].status_vat;
        if (status_vat === 1) {
          statusData_vat = "Vat";
          const Vat = row2.price * (7 / 107);
          let price = row2.price;
          // vat = vat + Vat * count;
          // priceSumVat = priceSumVat + price * count;
          if(row2.Installment_payment === 1){
            // vat = vat
            priceSumVat = vat
            // Installment_payment_vat = '(ชำระมัดจำงวดแรก),'
          }else if(row2.Installment_payment === 2){
            vat = vat
            priceSumVat = vat
            start_installment = 1
            // Installment_payment_vat = '(ชำระมัดจำงวดที่สอง),'
          }
          if(row2.promotion_type != "none"){
            bayOneGetOne = 'Promotion Buy One Get One ,'
          }
          // สำหรับ hotel_hokuto
          if (productSource === "hotel_hokuto") {
            const date1 = new Date(row2.check_In);
            const date2 = new Date(row2.check_out);
            const differenceInTime = date2 - date1;
            // Convert the difference to days
            hotel_count = differenceInTime / (1000 * 3600 * 24);
            vat_hotel = vat + Vat * hotel_count;
            // console.log("row2", row2);
            // priceSumVatHokuto = priceSumVatHokuto + price
            let sumPrice = price;
            price = price / hotel_count
            if(row2.Installment_payment === 2){
              priceSumVatHokuto = priceSumVatHokuto + price * hotel_count
              // Installment_payment_vat = '(ชำระมัดจำงวดที่สอง),'
            }
            // Format the date in Thai
            const check_in = await formatDate(date1)
            const check_out = await formatDate(date2)
            if (limitVatHokuto < 16) {
              limitVatHokuto++;
              product_list_vat_hokuto.push(
                ` <tr>
                    <td class="align-middle text-center">${numberVatHokuto}</td>
                    <td class="align-middle text-center">${products[0].code_products}</td>
                    <td colspan="2" class="align-middle text-center">
                        ${name} (ชำระเต็มจำนวน)
                    </td>
                    <td colspan="2" class="align-middle text-center">
                        ${check_in}
                    </td>
                    <td colspan="2" class="align-middle text-center">
                        ${check_out}
                    </td>
                    <td class="align-middle text-center">${count}</td>
                    <td class="align-middle text-center">${parseFloat(
                      price
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                    <td class="align-middle text-center">${parseFloat(
                      sumPrice
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                </tr>`
              );
            } else {
              limitVatHokuto = 1;
              pagesVatHokuto++;
              product_list_vat_hokuto.push(
                ` <tr class="ss">
                    <td class="align-middle text-center">${numberVatHokuto}</td>
                    <td class="align-middle text-center">${products[0].code_products}</td>
                    <td colspan="2" class="align-middle text-center">
                        ${name}
                    </td>
                    <td colspan="2" class="align-middle text-center">
                        ${check_in}
                    </td>
                    <td colspan="2" class="align-middle text-center">
                        ${check_out}
                    </td>
                    <td class="align-middle text-center">${count}</td>
                    <td class="align-middle text-center">${parseFloat(
                      price
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                    <td class="align-middle text-center">${(
                      sumPrice
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                </tr>`
              );
            }
            numberVatHokuto++;
          } else {
            // --- ส่วนที่ปรับปรุงการสร้าง 'name' (เหมือนเดิม) ---
          // ตรวจสอบและดึงค่า product_name
          let productName = products[0] && products[0].product_name ? products[0].product_name : '';
          // ตรวจสอบและดึงค่า day
          let productDay = products_plans[0] && products_plans[0].day ? products_plans[0].day : '';
          // ตรวจสอบและดึงค่า type
          let row2Type = row2.type ? row2.type : '';
      
          // ลบเครื่องหมาย {} และ "" ออกจากแต่ละส่วน
          // ใช้ String() เพื่อให้แน่ใจว่าเป็น String ก่อนเรียก replace
          productName = String(productName).replace(/[{}"']/g, '');
          productDay = String(productDay).replace(/[{}"']/g, '');
          row2Type = String(row2Type).replace(/[{}"']/g, '');
      
          // กรองค่าที่เป็นว่างเปล่า (null, undefined, หรือสตริงว่างเปล่าหลังจาก trim)
          const nameParts = [productName, productDay, row2Type].filter(part => String(part).trim() !== '');
      
          // รวมส่วนต่างๆ เข้าด้วยกัน โดยใช้ " - " เป็นตัวคั่น
          const name = nameParts.join(' - ');
          // --- สิ้นสุดส่วนที่ปรับปรุง 'name' ---
      
          if (limit < 16) {
              limit++;
              product_list_vat.push(
                  ` <tr>
                      <td class="align-middle text-center">${numberVat}</td>
                      <td class="align-middle text-center">${products[0] ? products[0].code_products : ''}</td>
                      <td colspan="2" class="align-middle text-center">
                          ${name}
                      </td>
                      <td class="align-middle text-center">${count}</td>
                      <td class="align-middle text-center">${parseFloat(
                          price / count
                      ).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                      })}</td>
                      <td class="align-middle text-center">${(
                          price
                      ).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                      })}</td>
                  </tr>`
              );
          } else {
              limitVat = 1;
              pagesVat++;
              product_list_vat.push(
                  ` <tr class="ss">
                      <td class="align-middle text-center">${numberVat}</td>
                      <td class="align-middle text-center">${products[0] ? products[0].code_products : ''}</td>
                      <td colspan="2" class="align-middle text-center">
                          ${name}
                      </td>
                      <td class="align-middle text-center">${count}</td>
                      <td class="align-middle text-center">${parseFloat(
                          price / count
                      ).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                      })}</td>
                      <td class="align-middle text-center">${(
                          price
                      ).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                      })}</td>
                  </tr>`
              );
          }
          numberVat++;
        }
      } 
        // number++;
      }

      let ss = "";
      let ss_vat = "";
      if (statusData_vat == "Vat") {
        if (pages == 1) {
          ss_vat =
            limitVat < 6
              ? `<section class="mt-3">`
              : `<section class="mt-3 ss">`;
        } else {
          ss_vat =
            limitVat < 14
              ? `<section class="mt-3">`
              : `<section class="mt-3 ss">`;
        }
      }
      let status = [];
      if (statusData_vat != "") {
        status.push({ status: statusData_vat });
      }
      const browser = await puppeteer.launch({
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });
      const page = await browser.newPage();
      let htmlContent = "";
      let nameFile = "";
      if (status.length === 1) {
        if (status[0].status === "Vat") {
          coupons_price_vat =
            parseFloat(coupons_price_vat, 10) + parseFloat(coupons_price, 10);
        } else {
          coupons_price =
            parseFloat(coupons_price_vat, 10) + parseFloat(coupons_price, 10);
        }
      }
        for (const i of status) {
          // Check if source is hotel_hokuto first
          if (productSource === "hotel_hokuto") {
            filePath = path.resolve(
              __dirname,
              "../../formmail/receipt/receipt_hokuto_Installment_vat.html"
            );
          }
      
        // อ่านไฟล์ HTML และ CSS จากระบบไฟล์
        htmlContent = fs.readFileSync(filePath, "utf8");
        // อ่าน CSS สำหรับ bootstrap และ receipt
        const bootstrapCssContent = fs.readFileSync(
          path.resolve(
            __dirname,
            "../../formmail/receipt/assets/css/bootstrap.min.css"
          ),
          "utf8"
        );
        const receiptCssContent = fs.readFileSync(
          path.resolve(
            __dirname,
            "../../formmail/receipt/assets/css/receipt.css"
          ),
          "utf8"
        );
        // สร้างเส้นทางฟอนต์ภาษาไทย
        const thaiFontCss = `
        @font-face {
            font-family: 'THSarabunNew';
            src: url('file://${path.resolve(
              __dirname,
              "../../formmail/receipt/assets/fonts/THSarabunNew.ttf"
            )}') format('truetype');
            font-weight: normal;
            font-style: normal;
        }
        body {
            font-family: 'THSarabunNew', sans-serif;
        }`;
        const no_jp = orderRows[0].number_order.substring(2);
        const port = process.env.PORT;
        // แทรก CSS ลงในแท็ก <head> ของ htmlContent ที่โหลดมา
        if (productSource === "hotel_hokuto") {
          // สำหรับ hotel_hokuto template
          htmlContent = htmlContent
            .replace("{logo}", `<img src="http://127.0.0.1:${port}/imagesApi/img/JAP_Logo.png" alt="JAPAN ALL PASS Logo" />`)
            .replace(
              "</head>",
              `<style>${bootstrapCssContent}</style>
              <style>${receiptCssContent}</style>
              <style>${thaiFontCss}</style>
              </head>`
            )
            .replace("{no_jp}", orderRows[0].number_order_vat)
            .replace("{number_order}", orderRows[0].number_order)
            .replace("{date}", formattedDate)
            .replace("{date2}", formattedDate)
            .replace("{name}", name)
            .replace("{code_user}", orderRows[0].code_user)
            .replace("{address}", address)
            .replace("{name_coupons}", name_coupons)
            .replace(
              "{coupons_price}",
              coupons_price_vat.toLocaleString(undefined, {
                minimumFractionDigits: 2,
              })
            )
            .replace("{product_list}", productSource === "hotel_hokuto" ? product_list_vat_hokuto.join("") : product_list_vat.join(""))
            .replace("{check_In}", check_In)
            .replace("{check_out}", check_out)
            .replace("{bayOneGetOne}", bayOneGetOne)
            .replace("{Installment_payment_vat}", Installment_payment_vat)
            .replace("{div_cc}", div_cc)
            .replace("{div_qr}", div_qr)
            .replace("{price_Installment}", price_Installment.toLocaleString(undefined, {
                minimumFractionDigits: 2,
              }))
            .replace(
              "{discount_amount}",
              priceSumVatHokuto.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })
            )
            .replace("{priceText}", bahttext(priceSumVatHokuto))
            .replace(
              "{sum_price_vat}",
              ((priceSumVatHokuto - price_Installment) - (priceSumVatHokuto - price_Installment) * (7 / 107)).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })
            )
            .replace(
              "{vat_price}",
              ((priceSumVatHokuto - price_Installment) * (7 / 107)).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              }))
            .replace(
              "{sum_price}",
              Math.max(
                0,
                parseFloat((priceSumVatHokuto - price_Installment) - coupons_price_vat)
              ).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })
            )
            .replace("{ss}", ss_vat);
        }
        await page.setContent(htmlContent, { waitUntil: "networkidle0" });
        // สร้างไฟล์ PDF
        const pdfBuffer = await page.pdf({ format: "A4" });

        // กำหนดเส้นทางสำหรับบันทึกไฟล์ (ใช้เส้นทางสัมพัทธ์)
        const numId = modDri(parseInt(no_jp, 10));

        if (productSource === "hotel_hokuto") {
          nameFile = "receipt_hokuto_vat_2.pdf";
        }
        const pdfPath = path.resolve(
          __dirname,
          "../../fileall",
          numId,
          nameFile
        );
        // ตรวจสอบว่ามีโฟลเดอร์สำหรับ numId แล้วหรือยัง ถ้าไม่มีให้สร้าง
        if (!fs.existsSync(path.dirname(pdfPath))) {
          fs.mkdirSync(path.dirname(pdfPath), { recursive: true });
        }

        // บันทึกไฟล์ PDF ลงไฟล์ระบบ
        await fs.writeFileSync(pdfPath, pdfBuffer);

        // ตัดเส้นทางหน้า 'fileall' ออกสำหรับการบันทึกในฐานข้อมูล
        const relativePdfPath = pdfPath.replace(
          path.resolve(__dirname, "../../fileall"),
          "fileall"
        );
        let newPath = relativePdfPath.slice(8);

        updateQuery =
          "UPDATE `order` SET `vat_price` = ?, `url_receipt_Installment_vat` = ? WHERE `number_order` = ?";
        await pool.query(updateQuery, [vat, relativePdfPath, number_order]);
        
        Data = relativePdfPath
      }
      // ส่งข้อความตอบกลับพร้อมเส้นทางไฟล์ PDF
      if (Data.length > 0) {
        return Data
      } else {
        const data1 = 0
        return data1
      }

      // ปิด browser
      await browser.close();
    } catch (error) {
      // res.status(400).json({ error: error.message });
      console.error("Error executing request OrderReceipt:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  }
// -------------------------------------------------------------------------------------------------------------------------
const orderController = {
  saveorder1: async (req, res) => {
    try {
      // Ensure token before proceeding
      ensureToken(req, res, async () => {
        // Process data after token verification
        try {
          const {
            address,
            firstName,
            lastName,
            email,
            tel,
            title,
            nojoborder,
            product_linktivity_id,
            product_linktivity_plan_id,
            count_adults,
            count_childs,
            adults_amount,
            childS_amount,
            adults_price,
            childs_price,
          } = req.body; // Receive data from query parameters

          const [rows1, fields1] = await pool.query(
            "SELECT * FROM order_step1 ORDER BY order_step1.no_job_order DESC"
          );

          let no_job_order;
          const no = "NX";
          const currentDate = new Date();

          const year = currentDate.getFullYear();
          const month = ("0" + (currentDate.getMonth() + 1)).slice(-2);
          const day = ("0" + currentDate.getDate()).slice(-2);
          const formattedDateString = `${year}${month}${day}`;
          const formattedDateString2 = `${year}${month}`;

          if (rows1.length > 0) {
            const lastOrder = rows1[0].no_job_order;

            // const test = 'NX202403150000020';
            let modifiedTest = lastOrder.slice(0, -7); // ตัดค่า '0000020' ออก
            let number = lastOrder.slice(-7); // เก็บค่า '0000020' เอามาบวก 1
            let result = parseInt(number) + 1;
            let resultWithZeros = `${result}`.padStart(number.length, "0");
            // console.log(modifiedTest + resultWithZeros); // จะแสดงค่า 'NX202403150000021'

            no_job_order = no + formattedDateString + resultWithZeros;

            // Insert data into the database
            const insertQuery =
              "INSERT INTO order_step1 (product_linktivity_id, product_linktivity_plan_id, no_job_order, prefix, firstname, lastname, email, telephone, address, created_at, updated_at ,count_adults,count_childs,adults_amount, childS_amount,adults_price,childs_price) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
            const insertValues = [
              product_linktivity_id,
              product_linktivity_plan_id,
              no_job_order,
              title,
              firstName,
              lastName,
              email,
              tel,
              address,
              currentDate,
              currentDate,
              count_adults,
              count_childs,
              adults_amount,
              childS_amount,
              adults_price,
              childs_price,
            ];
            const order_step1 = await pool.query(insertQuery, insertValues);
            const order_step1_id = order_step1[0].insertId;

            res.json({
              product_linktivity_id: product_linktivity_id,
              product_linktivity_plan_id: product_linktivity_plan_id,
              nojoborder: no_job_order,
              address: address,
              firstName: firstName,
              lastName: lastName,
              email: email,
              tel: tel,
              title: title,
              order_step1_id: order_step1_id, // Return order_step1_id in the response
            });
          } else {
            no_job_order = no + formattedDateString + "0000001";

            // Insert data into the database
            const insertQuery =
              "INSERT INTO order_step1 (product_linktivity_id, product_linktivity_plan_id, no_job_order, prefix, firstname, lastname, email, telephone, address, created_at, updated_at,count_adults,count_childs,adults_amount, childS_amount,adults_price,childs_price) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
            const insertValues = [
              product_linktivity_id,
              product_linktivity_plan_id,
              no_job_order,
              title,
              firstName,
              lastName,
              email,
              tel,
              address,
              currentDate,
              currentDate,
              count_adults,
              count_childs,
              adults_amount,
              childS_amount,
              adults_price,
              childs_price,
            ];
            const order_step1 = await pool.query(insertQuery, insertValues);
            const order_step1_id = order_step1[0].insertId;

            res.json({
              product_linktivity_id: product_linktivity_id,
              product_linktivity_plan_id: product_linktivity_plan_id,
              nojoborder: no_job_order,
              address: address,
              firstName: firstName,
              lastName: lastName,
              email: email,
              tel: tel,
              title: title,
              order_step1_id: order_step1_id, // Return order_step1_id in the response
            });
          }
        } catch (error) {
          console.error("Error executing query:", error);
          res.status(500).json({ error: "Internal server error : ", error });
        }
      });
    } catch (error) {
      console.error("Error ensuring token:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },

  saveorder2: async (req, res) => {
    try {
      // Ensure token before proceeding
      ensureToken(req, res, async () => {
        // Process data after token verification
        try {
          const {
            birthday,
            gender,
            idCard,
            lastName,
            name,
            title,
            nationality,
            order_step1_id,
            card_status,
          } = req.body; // Receive data from query parameters

          // Ensure you have currentDate defined
          const currentDate = new Date();

          // Insert data into the database
          const insertQuery =
            "INSERT INTO order_step2 (order_step1_id, prefix, firstname, lastname, birthday, passport, gender, Nationality_of_passport_holder,card_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?,?)";
          const insertValues = [
            order_step1_id,
            title,
            name,
            lastName,
            birthday,
            idCard,
            gender,
            nationality,
            card_status,
            currentDate,
            currentDate,
          ];
          await pool.query(insertQuery, insertValues);

          res.json({
            message: "Insert succeed",
          });
        } catch (error) {
          console.error("Error executing query:", error);
          res.status(500).json({ error: "Internal server error: " + error });
        }
      });
    } catch (error) {
      console.error("Error ensuring token:", error);
      res.status(500).json({ error: "Internal server error: " + error });
    }
  },

  getjwt: async (req, res) => {
    try {
      const { key } = req.body;
      if (key) {
        const datesend = new Date();
        const date = datesend.getDate(); // Day of the month (1-31)
        const month = datesend.getMonth() + 1; // Month (0-11, adding 1 to convert to 1-12)
        const year = datesend.getFullYear(); // Full year (YYYY)
        const hours = datesend.getHours(); // Hours (0-23)
        const minutes = datesend.getMinutes(); // Minutes (0-59)

        const datetime = `${date}/${month}/${year} ${hours}:${minutes}`;

        // Decrypt the provided key using AES encryption with the secret key
        const bytes = CryptoJS.AES.decrypt(key, process.env.SECRETKEY);

        // Convert the decrypted bytes to a string (assuming the original data was a string)
        const decryptedData = bytes.toString(CryptoJS.enc.Utf8);
        if (datetime == decryptedData) {
          const payload = { firstname: "non" };
          const secretKey = process.env.SECRETKEY;
          const token = jwt.sign(payload, secretKey, { expiresIn: "5m" });
          res.send({ token: token });
        } else {
          res.status(400).json({ error: "Key is missing" });
        }
      } else {
        // If key is not provided, respond with a bad request status
        res.status(400).json({ error: "Key is missing" });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },

  getjwt2c2pCC: async (req, res) => {
    try {
      // Ensure token before proceeding
      ensureToken(req, res, async () => {
        const { invoiceNo, description, amount } = req.body;
        const payload1 = {
          merchantID: "764764000014153",
          invoiceNo: invoiceNo,
          description: description,
          amount: amount,
          currencyCode: "THB",
          paymentChannel: ["CC"],
          frontendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2ptest`,
          backendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2p`,
        };
        const secretKey = process.env.SECRETKEY2C2P;
        const token = jwt.sign(payload1, secretKey, { expiresIn: "20m" });
        const data = {
          payload: token,
        };

        const options = {
          method: "POST", // ส่งเป็นวิธี POST
          url: process.env.API2C2P,
          headers: {
            "Content-Type": "application/json", // ระบุ Content-Type เป็น JSON
            // อาจจำเป็นต้องระบุ header อื่น ๆ ตามความต้องการ
          },
          data: data, // ส่งข้อมูลด้วย data ที่เรากำหนดไว้ด้านบน
        };

        axios(options)
          .then(function (response) {
            const payload = response.data.payload;
            const decoded = jwt.verify(payload, secretKey);
            res.send({ webPaymentUrl: decoded.webPaymentUrl });
          })
          .catch(function (error) {
            console.error(error); // แสดงข้อผิดพลาดหากมีการเกิดข้อผิดพลาดในการส่งคำขอ
          });

        // Extract necessary data from response and send to client
        // const paymentToken = response; // Adjust the property name based on the actual response structure
      });
    } catch (error) {
      console.error("Error ensuring token:", error);
      res.status(500).json({ error: "Internal server error: " + error });
    }
  },

  getjwt2c2pQR: async (req, res) => {
    try {
      // Ensure token before proceeding
      ensureToken(req, res, async () => {
        const { invoiceNo, description, amount } = req.body;
        const payload1 = {
          merchantID: "764764000014153",
          invoiceNo: invoiceNo,
          description: description,
          amount: amount,
          currencyCode: "THB",
          paymentChannel: ["QR"],
          frontendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2ptest`,
          backendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2p`,
        };
        const secretKey = process.env.SECRETKEY2C2P;
        const token = jwt.sign(payload1, secretKey, { expiresIn: "20m" });
        const data = {
          payload: token,
        };

        const options = {
          method: "POST", // ส่งเป็นวิธี POST
          url: process.env.API2C2P,
          headers: {
            "Content-Type": "application/json", // ระบุ Content-Type เป็น JSON
            // อาจจำเป็นต้องระบุ header อื่น ๆ ตามความต้องการ
          },
          data: data, // ส่งข้อมูลด้วย data ที่เรากำหนดไว้ด้านบน
        };

        axios(options)
          .then(function (response) {
            const payload = response.data.payload;
            const decoded = jwt.verify(payload, secretKey);
            res.send({ webPaymentUrl: decoded.webPaymentUrl });
          })
          .catch(function (error) {
            console.error(error); // แสดงข้อผิดพลาดหากมีการเกิดข้อผิดพลาดในการส่งคำขอ
          });

        // Extract necessary data from response and send to client
        // const paymentToken = response; // Adjust the property name based on the actual response structure
      });
    } catch (error) {
      console.error("Error ensuring token:", error);
      res.status(500).json({ error: "Internal server error: " + error });
    }
  },

  // checkstate2c2p: async (req, res) => {
  //   try {
  //     // Extracting payload from request body
  //     const { payload } = req.body;
  //     const secretKey = process.env.SECRETKEY2C2P;
  //     const decoded = jwt.verify(payload, secretKey);
  //     const invoiceNo = decoded.invoiceNo;
  //     const respCode = decoded.respCode;
  //     const amount = decoded.amount;

  //     // Update query and values
  //     let updateQuery;
  //     let updateValues;

  //     let htmlContent = fs.readFileSync(
  //       path.join(__dirname + '/../../formmail/mail_confirm_money.html'),
  //       "utf8"
  //     );
  //     htmlContent = htmlContent.replace("{invoiceNo}", invoiceNo);

  //     let [rows] = await pool.query(
  //       "SELECT * FROM `order` WHERE number_order = ?",
  //       [invoiceNo]
  //     );

  //     let mailOptions = {
  //       from: "JAPAN ALL PASS <system@japanallpass.com>",
  //       to: rows[0].email,
  //       subject: "confirm order",
  //       html: htmlContent, // Use HTML content here
  //     };

  //     updateQuery =
  //       "UPDATE `order` SET resp_code = ?, sum_price = ? WHERE number_order = ?";
  //     updateValues = [respCode, amount, invoiceNo];

  //     if (respCode == "0000") {
  //       // Sending confirmation email
  //       transporter.sendMail(mailOptions, async function (error, info) {
  //         if (error) {
  //           console.log(error);
  //           return res
  //             .status(500)
  //             .send({ status: "failed", message: error.message });
  //         }

  //         // After sending email successfully, update order status
  //         updateQuery =
  //           "UPDATE `order` SET status = ?, resp_code = ?, sum_price = ? WHERE number_order = ?";
  //         updateValues = [1, respCode, amount, invoiceNo];
  //         await pool.query(updateQuery, updateValues);

  //       })

  //     } else {
  //       updateQuery =
  //         "UPDATE `order` SET status = ?, resp_code = ? WHERE number_order = ?";
  //       updateValues = [0, respCode, invoiceNo];
  //       await pool.query(updateQuery, updateValues);
  //     }

  //     // Sending response
  //     res.send({ payload: decoded });
  //   } catch (error) {
  //     // Handling errors
  //     console.error("Error executing query:", error);
  //     res.status(500).json({ error: "Internal server error" });
  //   }
  // },
  checkstate2c2p: async (req, res) => {
    try {
      // Extracting payload from request body
      const { payload } = req.body;
      const secretKey = process.env.SECRETKEY2C2P;
      // const secretKey =
      //   "B406AA71F4BFF15F606CF2063FD01DDE3AAF4C6D4AC4E8081C3CBC854E17117D";
      const decoded = jwt.verify(payload, secretKey);
      const invoiceNo = decoded.invoiceNo;
      const respCode = decoded.respCode;
      const amount = decoded.amount;

      // const invoiceNo = payload;

      // // Update query and values
      // let updateQuery;
      // let updateValues;

      let htmlContent = fs.readFileSync(
        path.join(__dirname + "/../../formmail/mail_confirm_money.html"),
        "utf8"
      );
      htmlContent = htmlContent.replace("{invoiceNo}", invoiceNo);

      let [rows] = await pool.query(
        "SELECT * FROM `order` WHERE number_order = ?",
        [invoiceNo]
      );

      if (respCode == "0000") {
        if (rows && rows.length > 0 && rows[0].status === 0) {
          const data = await get2C2PReceipt(invoiceNo);
          const check_price =
            parseFloat(data.amount).toFixed(2) ===
            parseFloat(rows[0].sum_price).toFixed(2);
          const check_balance =
            parseFloat(rows[0].sum_price).toFixed(2) ===
            parseFloat(rows[0].price - (rows[0].coupons_price || 0)).toFixed(2);
          console.log("2c2p amount :", data.amount);
          console.log("order sum price :", rows[0].sum_price);
          console.log("coupon price :", rows[0].coupons_price || 0); //
          console.log(
            "price - coupon :",
            rows[0].price - (rows[0].coupons_price || 0)
          );
          console.log("check price :", check_price);
          console.log("check balance :", check_balance);

          // ดึง order_id จากเลข order
          const [orderRows] = await pool.query(
            "SELECT order_id FROM `order` WHERE number_order = ?",
            [invoiceNo]
          );
          if (orderRows && orderRows.length > 0) {
            const order_id = orderRows[0].order_id;
            // เรียก Genqrattraction ผ่าน internal function แทน fetch
            try {
              await orderController.Genqrattraction(
                { body: { order_id } },
                { 
                  status: () => ({ json: () => {} }),
                  json: () => {}
                }
              );
            } catch (err) {
              console.error("Error calling Genqrattraction:", err);
            }
          }


          let update;
          if (check_price && check_balance) {
            const querySelect =
              "UPDATE `order` SET status = ?, resp_code = ?, sum_price = ? WHERE number_order = ?";
            const queryValue = [2, respCode, amount, invoiceNo];
            [update] = await pool.query(querySelect, queryValue);
          } else {
            const querySelect =
              "UPDATE `order` SET status = ?, resp_code = ?, sum_price = ? WHERE number_order = ?";
            const queryValue = [1, respCode, amount, invoiceNo];
            [update] = await pool.query(querySelect, queryValue);
          }

          if (update.affectedRows > 0) {
            // const receiptLink = await get2C2PReceipt(invoiceNo);
            //ใส่ telagram
            await orderNoti(rows[0]);

            //จะทำการหาทริปแพลนเนอร์ที่อยู่ใน order นี้ และจะทำการ update point โดยอิงจาก Point rate เป็นหลัก
            const [trip_in_order] = await pool.query(
              `
              SELECT * FROM order_trip_planner WHERE order_id = ?
            `,
              [rows[0].order_id]
            );

            if (trip_in_order && trip_in_order.length > 0) {
              for (const item of trip_in_order) {
                //ดึงข้อมูล trip จาก order_traveler และ tripplanner พร้อมผลรวมราคา และดึงข้อมูล user เจ้าของ trip นี้
                const [order_traveler] = await pool.query(
                  `
                  SELECT price FROM order_traveler WHERE order_trip_planner_id = ?
                `,
                  [item.order_trip_planner_id]
                );

                const [trip_planner] = await pool.query(
                  `
                  SELECT * FROM trip_planner WHERE trip_planner_id = ?
                `,
                  [item.trip_planner_id]
                );

                const [users_applications] = await pool.query(
                  `
                  SELECT * FROM users_applications WHERE users_applications_id = ?
                `,
                  [trip_planner[0].user_id]
                );

                // เริ่มหา total sum price
                const totalPrice = order_traveler.reduce(
                  (total, row) => total + parseFloat(row.price),
                  0
                );

                //ดึง point rate
                const [rate_point] = await pool.query(
                  "SELECT * FROM rate_point WHERE rate_point_id = 1"
                );

                if (
                  trip_planner.length > 0 &&
                  users_applications.length > 0 &&
                  rate_point.length > 0
                ) {
                  const rate_price = parseFloat(rate_point[0].rate_price);

                  //คำนวนพ้อยท์ที่ควรจะได้รับ โดยคำนวนเป็น rate_price(%) * totalPrice
                  const point_get = (rate_price * totalPrice) / 100;

                  //เพิ่มพ้อยให้แต่ทริป และเปลี่ยนสถานะ status_buy เป็น 1 พร้อมเพิ่มพ้อยท์ และอัพเดตจำนวนสินค้าที่ขายไปแล้ว
                  await pool.query(
                    `
                  UPDATE trip_planner SET point = ?, status_buy = ?, sold = ?, updated_at = NOW() WHERE trip_planner_id = ?
                `,
                    [
                      parseFloat(trip_planner[0].point) + parseFloat(point_get),
                      1,
                      trip_planner[0].sold + 1,
                      item.trip_planner_id,
                    ]
                  );

                  //เพิ่มพ้อยให้ user ที่เป็นเจ้าของ trip นี้
                  await pool.query(
                    `
                  UPDATE users_applications SET point = ? WHERE users_applications_id = ?
                `,
                    [
                      parseFloat(users_applications[0].point) +
                        parseFloat(point_get),
                      users_applications[0].users_applications_id,
                    ]
                  );
                } else {
                  console.error(
                    "Missing data for trip_planner, users_applications, or rate_point"
                  );
                }
              }
            }

            // ทำการ Check สินค้า Customize ถ้าเป็นสินค้า Customize จะทำการอัพเดต status_download เป็น 1 อัตโนมัติเพื่อให้การรับ Crontab ข้ามการทำงานในการซื้อตั๋วจาก Partner
            const [order_travelers] = await pool.query(
              `
               SELECT order_traveler.order_traveler_id FROM order_traveler
               JOIN products ON 
                  products.products_id = order_traveler.products_id
               WHERE order_traveler.order_id = ? AND products.source = ?
            `,
              [rows[0].order_id, "customize"]
            );

            if (order_travelers && order_travelers.length > 0) {
              for (const item of order_travelers) {
                await pool.query(
                  `UPDATE order_traveler SET status_download = ? WHERE order_traveler_id = ?`,
                  [1, item.order_traveler_id]
                );
              }
            }
          }

          let [statusOrder] = await pool.query(
            "SELECT * FROM `order` WHERE number_order = ?",
            [invoiceNo]
          );
          if (statusOrder[0].status === 1 || statusOrder[0].status === 2) {
            await ReceiptAPI2c2p(invoiceNo, rows[0].email);
            await mailhokuto(invoiceNo);
            await updateStock(rows[0].order_id);
          }
        }
      } else {
        if(respCode && invoiceNo){
        const querySelect =
          "UPDATE `order` SET status = ?, resp_code = ? WHERE number_order = ?";
        const queryValue = [0, respCode, invoiceNo];
        await pool.query(querySelect, queryValue);
        }
      }

      // Executing the update query
      // await pool.query(updateQuery, updateValues);

      // Sending response
      return res.send({ payload: decoded });
    } catch (error) {
      // Handling errors
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  },

  // checkstate2c2ptest: async (req, res) => {
  //   const paymentResponse = req.body.paymentResponse;
  //   const decodedData = Buffer.from(paymentResponse, "base64").toString(
  //     "utf-8"
  //   );

  //   const decodedObject = JSON.parse(decodedData);
  //   const { invoiceNo, channelCode, respCode, respDesc } = decodedObject;

  //   const searchQuery = "SELECT *  FROM `order` WHERE number_order = ? ";
  //   const [rows1, fields1] = await pool.query(searchQuery, [invoiceNo]);

  //   // ตรวจสอบ channelCode และเปลี่ยนเส้นทางตามเงื่อนไข
  //   if (channelCode !== "" && rows1[0].status === 1) {
  //     const updateQuery =
  //       "UPDATE `order` SET channel_code = ?  WHERE number_order = ?";
  //     const updateValues = [channelCode, invoiceNo];

  //     // อัปเดตในฐานข้อมูล
  //     await pool.query(updateQuery, updateValues);

  //     // เรียก res.redirect() หลังจากการอัปเดตฐานข้อมูลเสร็จสิ้น
  //     res.redirect(`${process.env.Host_web_origin}/thankYou`);
  //   } else if (
  //     (channelCode === "CC" || channelCode === "QR") &&
  //     rows1[0].status === 0
  //   ) {
  //     res.redirect(`${process.env.Host_web_origin}/error`);
  //   } else {
  //     const updateQuery =
  //       "UPDATE `order` SET status_check = ?  WHERE number_order = ?";
  //     const updateValues = [1, invoiceNo];
  //     await pool.query(updateQuery, updateValues);
  //     res.redirect(`${process.env.Host_web_origin}/payMent`);
  //   }
  // },

  checkstate2c2ptest: async (req, res) => {
    try {
      const paymentResponse = req.body.paymentResponse;
      const decodedData = Buffer.from(paymentResponse, "base64").toString(
        "utf-8"
      );

      const decodedObject = JSON.parse(decodedData);
      // console.log(decodedObject);
      const { invoiceNo, channelCode, respCode, respDesc } = decodedObject;

      const searchQuery = "SELECT *  FROM `order` WHERE number_order = ? ";
      const [rows1, fields1] = await pool.query(searchQuery, [invoiceNo]);
      // console.log(searchQuery);
      // ตรวจสอบ channelCode และเปลี่ยนเส้นทางตามเงื่อนไข
      console.log("Invoice: ", invoiceNo);
      console.log("Order got canceled ");
      console.log("Channel code: ", channelCode);
      if (
        channelCode !== "" &&
        (rows1[0].status === 1 || rows1[0].status === 2)
      ) {
        const updateQuery =
          "UPDATE `order` SET channel_code = ?  WHERE number_order = ?";
        const updateValues = [channelCode, invoiceNo];

        // อัปเดตในฐานข้อมูล
        await pool.query(updateQuery, updateValues);

        // เรียก res.redirect() หลังจากการอัปเดตฐานข้อมูลเสร็จสิ้น
        res.redirect(`${process.env.Host_web_origin}/thankYou`);
      } else if (
        // (channelCode === "CC" || channelCode === "QR" || channelCode === "PPQR" || channelCode === "utrip") &&
        rows1[0].status === 0
      ) {
        res.redirect(`${process.env.Host_web_origin}/error`);
      } else {
        res.redirect(`${process.env.Host_web_origin}/payMent`);
      }
    } catch (error) {
      console.log(error);
    }
  },

  getproductlinkone: async (req, res) => {
    const { invoiceNo } = req.body;
    let datalist = {}; // Initialize datalist as an empty object instead of an array

    // Fetch data from the database
    const [rows1, fields1] = await pool.query(
      "SELECT * FROM order_step1 where no_job_order = ?",
      [invoiceNo]
    );
    const [rows2, fields2] = await pool.query(
      "SELECT * FROM order_step2 where order_step1_id = ?",
      [rows1[0].order_step1_id]
    );
    const [rows3, fields3] = await pool.query(
      "SELECT * FROM product_linktivity where product_linktivity_id = ?",
      [rows1[0].product_linktivity_id]
    );
    const [rows4, fields4] = await pool.query(
      "SELECT * FROM product_linktivity_plan where product_linktivity_plan_id = ?",
      [rows1[0].product_linktivity_plan_id]
    );
    const [rows5, fields5] = await pool.query(
      "SELECT * FROM product_linktivity_price_information_items where product_plan_linktivity_id = ?",
      [rows1[0].product_linktivity_plan_id]
    );

    let count = rows2.length;
    let checkcount = 0;
    let promises = []; // Array to store promises

    for (i = 0; i < count; i++) {
      const row = rows2[i];
      let planUnitItems = [];
      let perParticipantsBookingFields = [];

      if (row.card_status == 1) {
        planUnitItems.push({
          id: "CAESBAoCCAw=",
          count: 1,
        });
      } else {
        planUnitItems.push({
          id: "CAMSCAoCCAYSAggL",
          count: 1,
        });
      }

      let unitId;
      if (row.card_status == 1) {
        unitId = "CAESBAoCCAw=";
      } else {
        unitId = "CAMSCAoCCAYSAggL";
      }

      let responses = [
        {
          booking_fields_id: "first_name",
          responses: [row.firstname],
        },
        {
          booking_fields_id: "last_name",
          responses: [row.lastname],
        },
      ];

      let perParticipantsBookingField = {
        unit_id: unitId,
        responses: responses,
      };

      perParticipantsBookingFields.push(perParticipantsBookingField);

      let data = {
        language_code: "EN",
        activity_id: "JRKYUSHU-Northern_Kyushu_Area_Pass", //rows3[0].id_api,
        plan_id: "JRKYUSHU-Northern_Kyushu_Area_Pass-1", //  rows4[0].id
        plan_start_time_id: "JRKYUSHU-Northern_Kyushu_Area_Pass-1-1", //rows4[0].id + "-1"
        agent_booking_id: "JAPAN ALL PASS",
        plan_unit_items: planUnitItems,
        display_currency_code: "JPY",
        participant_first_name: "JAPAN",
        participant_last_name: "ALL PASS",
        participant_email_address: "japanallpass.ticket@gmail.com",
        destination_tel: "0828289988",
        per_participants_booking_fields: perParticipantsBookingFields,
      };

      let config = {
        method: "post",
        maxBodyLength: Infinity,
        url: "https://test-api.linktivity.io/v1/start-booking",
        headers: {
          "grpc-metadata-timestamp": "20231215T075325Z",
          "grpc-metadata-ota-id": "AGENTBOOKING",
          "grpc-metadata-group-id": "api-test",
          "grpc-metadata-api-key-id": "eF0v0oaiQwgMuWQy",
          "grpc-metadata-signature-key":
            "NzsrFnOSxLEk_PZlw1UFu6vpn6N0yK07MG0SLNd2aFo=",
          "Content-Type": "application/json",
        },
        data: data,
      };

      promises.push(
        axios
          .request(config)
          .then(async (response) => {
            const session_id = response.data.session_id;
            const updateQuery =
              "UPDATE order_step2 SET session_id = ? WHERE order_step2_id = ?";
            const updateValues = [session_id, row.order_step2_id]; // Assuming payload.status holds the new status value

            // Executing the update query
            await pool.query(updateQuery, updateValues);

            let data = {
              session_id: session_id,
            };

            let config = {
              method: "post",
              maxBodyLength: Infinity,
              url: "https://test-api.linktivity.io/v1/finalize-booking",
              headers: {
                "grpc-metadata-timestamp": "20231215T080159Z",
                "grpc-metadata-ota-id": "AGENTBOOKING",
                "grpc-metadata-group-id": "api-test",
                "grpc-metadata-api-key-id": "eF0v0oaiQwgMuWQy",
                "grpc-metadata-signature-key":
                  "jXL-KeR9Ls8qrddiq8zMetwuEPBD0G02V35TWznUPXc=",
                "Content-Type": "application/json",
              },
              data: data,
            };

            return axios.request(config);
          })
          .then(async (response) => {
            const booking_id = response.data.booking_id;
            const updateQuery =
              "UPDATE order_step2 SET booking_id = ? WHERE order_step2_id = ?";
            const updateValues = [booking_id, row.order_step2_id]; // Assuming payload.status holds the new status value

            // Executing the update query
            await pool.query(updateQuery, updateValues);

            let data = {
              booking_id: booking_id,
              inculde_child_booking_summaries: true,
            };

            let config = {
              method: "post",
              maxBodyLength: Infinity,
              url: "https://test-api.linktivity.io/v1/get-booking-details",
              headers: {
                "grpc-metadata-timestamp": "20231215T053618Z",
                "grpc-metadata-ota-id": "AGENTBOOKING",
                "grpc-metadata-group-id": "api-test",
                "grpc-metadata-api-key-id": "eF0v0oaiQwgMuWQy",
                "grpc-metadata-signature-key":
                  "XNQEnASIMzMIMSGjY83v21FINtDVskRiJb6yuQ_DWeE=",
                "Content-Type": "application/json",
              },
              data: data,
            };

            return axios.request(config);
          })
          .then(async (response) => {
            const voucher = response.data.voucher.printable_url;
            const updateQuery =
              "UPDATE order_step2 SET voucher = ? WHERE order_step2_id = ?";
            const updateValues = [voucher, row.order_step2_id]; // Assuming payload.status holds the new status value

            // Executing the update query
            await pool.query(updateQuery, updateValues);
          })
          .catch((error) => {
            console.log(error);
          })
      );

      checkcount++;
    }

    // Wait for all promises to resolve
    await Promise.all(promises);

    if (count == checkcount) {
      try {
        const [rows6, fields6] = await pool.query(
          "SELECT voucher FROM order_step2 where order_step1_id = ?",
          [rows1[0].order_step1_id]
        );
        const [rows7, fields7] = await pool.query(
          "SELECT name FROM product_linktivity_plan_title where product_linktivity_plan_title_id = ?",
          [rows1[0].product_linktivity_plan_id]
        );
        const [rows8, fields8] = await pool.query(
          "SELECT * FROM order_step2 WHERE order_step1_id = ? AND card_status = 1",
          [rows1[0].order_step1_id]
        );
        const [rows9, fields9] = await pool.query(
          "SELECT * FROM order_step2 WHERE order_step1_id = ? AND card_status = 2",
          [rows1[0].order_step1_id]
        );

        const count8 = rows8.length;
        const count9 = rows9.length;

        const name =
          rows1[0].prefix + ". " + rows1[0].firstname + " " + rows1[0].lastname;
        const address = rows1[0].address;
        const no_jp = invoiceNo.substring(2);

        const date2 = new Date(rows1[0].created_at);
        const day2 = date2.getDate();
        const month2 = date2.getMonth() + 1;
        const year2 = date2.getFullYear();
        const formattedDate = `${day2}/${
          month2 < 10 ? "0" : ""
        }${month2}/${year2}`;

        const amountText = bahttext(rows1[0].amount);
        const amount = rows1[0].amount.replace(/\d(?=(\d{3})+\.)/g, "$&,");

        const div_cc =
          rows1[0].channel_code == "CC"
            ? '<div class="checked"><img src="https://backofficedev.japanallpass.com/assets/check.png" alt="" /></div>'
            : '<div class="check"></div>';
        const div_qr =
          rows1[0].channel_code == "QR"
            ? '<div class="checked"><img src="https://backofficedev.japanallpass.com/assets/check.png" alt="" /></div>'
            : '<div class="check"></div>';

        const browser = await puppeteer.launch();
        const page = await browser.newPage();

        // Read HTML content from the file
        let htmlContent2 = fs.readFileSync(
          path.join(__dirname + "/../../formmail/receipt/receipt.html"),
          "utf8"
        );
        const port = process.env.PORT;
        htmlContent2 = htmlContent2
          .replace("{logo}", `<img src="http://127.0.0.1:${port}/imagesApi/img/JAP_Logo.png" alt="JAPAN ALL PASS Logo" />`)
          .replace("{invoiceNo}", invoiceNo)
          .replace("{name}", name)
          .replace("{address}", address)
          .replace("{no_jp}", no_jp)
          .replace("{date}", formattedDate)
          .replace("{count_adults}", rows1[0].count_adults)
          .replace("{count_childs}", rows1[0].count_childs)
          .replace("{adults_price}", rows1[0].adults_price)
          .replace("{childs_price}", rows1[0].childs_price)
          .replace("{adults_amount}", rows1[0].adults_amount)
          .replace("{childs_amount}", rows1[0].childs_amount)
          .replace("{product_title}", rows3[0].product_title)
          .replace("{product_title2}", rows3[0].product_title)
          .replace("{product_code}", rows5[0].product_code)
          .replace("{product_code2}", rows5[1].product_code)
          .replace("{div_cc}", div_cc)
          .replace("{div_qr}", div_qr)
          .replace("{amountText}", amountText)
          .replace("{amount}", amount);

        // Read CSS content from the files
        const bootstrapCssContent = fs.readFileSync(
          path.join(
            __dirname + "/../../formmail/receipt/assets/css/bootstrap.min.css"
          ),
          "utf8"
        );
        const receiptCssContent = fs.readFileSync(
          path.join(
            __dirname + "/../../formmail/receipt/assets/css/receipt.css"
          ),
          "utf8"
        );
        const cssContent = receiptCssContent + "\n" + bootstrapCssContent;

        // Set HTML content and CSS styles
        await page.setContent(htmlContent2, { waitUntil: "networkidle0" });
        await page.addStyleTag({ content: cssContent });

        // Set path for the PDF file
        const pdfFolderPath = path.join(__dirname, "..", "fileall", invoiceNo);
        const pdfPath = path.join(pdfFolderPath, "receipt.pdf");

        if (!fs.existsSync(pdfFolderPath)) {
          fs.mkdirSync(pdfFolderPath, { recursive: true });
        }

        // Generate PDF from HTML and save the PDF file
        await page.pdf({ path: pdfPath, format: "A4" });

        await browser.close();

        const htmlContent = fs.readFileSync(
          path.join(__dirname + "/../../formmail/mail.html"),
          "utf8"
        );
        const no_job_order = rows1[0].no_job_order;
        const product_title = rows3[0].product_title;
        const prefix = rows1[0].prefix;
        const firstname = rows1[0].firstname;
        const lastname = rows1[0].lastname;
        const day = rows7[0].name;
        const created_at = new Date(rows1[0].created_at);
        const date = created_at.toISOString().split("T")[0];
        let childs_title = "";

        const adults = [];
        rows8.forEach((row, index) => {
          adults.push(`
                        <p style="font-size: 16px; margin-bottom: 4px">
                            ${row.prefix}. ${row.firstname} ${row.lastname}
                        </p>
                        <p style="font-size: 16px; margin-bottom: 4px">ดาวน์โหลดตั๋วที่นี้ &#9193;
                            <a href="${row.voucher}">
                                <button style="background-color: #d9042b; color: white; padding: 5px 10px; border: none; border-radius: 8px; box-shadow: 0px 4px 8px rgba(0, 0, 0, 0.2); transition: background-color 0.3s, transform 0.3s; cursor: pointer;" onmouseover="this.style.backgroundColor='#ff5757'; this.style.transform='translateY(-2px)';" onmouseout="this.style.backgroundColor='#d9042b'; this.style.transform='translateY(0px)';">
                                    voucher_${index + 1}_adult.pdf
                                </button>
                            </a>
                        </p>
                    `);
        });

        let childs = [];
        if (count9 > 0) {
          childs_title = `<p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">เด็ก จำนวน  ${count9} คน (อายุ 6 - 11 ปี)</p>`;

          rows9.forEach((row, index) => {
            childs.push(`
                            <p style="font-size: 16px; margin-bottom: 4px">
                                ${row.prefix}. ${row.firstname} ${row.lastname}
                            </p>
                            <p style="font-size: 16px; margin-bottom: 4px">ดาวน์โหลดตั๋วที่นี้ &#9193;
                                <a href="${row.voucher}">
                                    <button style="background-color: #d9042b; color: white; padding: 5px 10px; border: none; border-radius: 8px; box-shadow: 0px 4px 8px rgba(0, 0, 0, 0.2); transition: background-color 0.3s, transform 0.3s; cursor: pointer;" onmouseover="this.style.backgroundColor='#ff5757'; this.style.transform='translateY(-2px)';" onmouseout="this.style.backgroundColor='#d9042b'; this.style.transform='translateY(0px)';">
                                        voucher_${index + 1}_child.pdf
                                    </button>
                                </a>
                            </p>
                        `);
          });
        }

        const modifiedHtmlContent = htmlContent
          .replace("{logo}", `<img src="http://127.0.0.1:${port}/imagesApi/img/JAP_Logo.png" alt="JAPAN ALL PASS Logo" />`)
          .replace("{no_job_order}", no_job_order)
          .replace("{product_title}", product_title)
          .replace("{prefix}", prefix)
          .replace("{firstname}", firstname)
          .replace("{lastname}", lastname)
          .replace("{day}", day)
          .replace("{created_at}", date)
          .replace("{count}", count8)
          .replace("{count9}", count9)
          .replace("{adults}", adults)
          .replace("{childs_title}", childs_title)
          .replace("{childs}", childs);

        const mailOptions = {
          from: "JAPAN ALL PASS <system@japanallpass.com>",
          to: rows1[0].email,
          subject: "Voucher Attachments",
          html: modifiedHtmlContent,
          attachments: [
            {
              filename: "receipt.pdf",
              path: pdfPath,
            },
          ],
        };

        transporter.sendMail(mailOptions, (error, info) => {
          if (error) {
            console.error("Error sending email:", error);
          } else {
            const updateQuery =
              "UPDATE order_step1 SET status_mail = 1 WHERE order_step1_id = ?";
            const updateValues = [rows1[0].order_step1_id];

            pool.query(updateQuery, updateValues, (err, result) => {
              if (err) {
                console.error("Error updating status_mail:", err);
              }
            });

            // console.log("Email sent:", info.response);
          }

          // Remove temporary directory and files after sending email
        });

        res.send({ statue: "succeed" });
      } catch (error) {
        console.error("Error:", error);
        res.status(500).send("Internal Server Error");
      }
    }
  },

  getpdfreceipt: async (req, res) => {
    try {
      const { invoiceNo } = req.body;

      const [rows1, fields1] = await pool.query(
        "SELECT * FROM order_step1 where no_job_order = ?",
        [invoiceNo]
      );
      const [rows3, fields3] = await pool.query(
        "SELECT * FROM product_linktivity where product_linktivity_id = ?",
        [rows1[0].product_linktivity_id]
      );
      const [rows5, fields5] = await pool.query(
        "SELECT * FROM product_linktivity_price_information_items where product_plan_linktivity_id = ?",
        [rows1[0].product_linktivity_plan_id]
      );

      const name =
        rows1[0].prefix + ". " + rows1[0].firstname + " " + rows1[0].lastname;
      const address = rows1[0].address;
      const no_jp = invoiceNo.substring(2);

      const date = new Date(rows1[0].created_at);
      const day = date.getDate();
      const month = date.getMonth() + 1;
      const year = date.getFullYear();
      const formattedDate = `${day}/${month < 10 ? "0" : ""}${month}/${year}`;

      const amountText = bahttext(rows1[0].amount);
      const amount = rows1[0].amount.replace(/\d(?=(\d{3})+\.)/g, "$&,");

      const div_cc =
        rows1[0].channel_code == "CC"
          ? '<div class="checked"><img src="https://backofficedev.japanallpass.com/assets/check.png" alt="" /></div>'
          : '<div class="check"></div>';
      const div_qr =
        rows1[0].channel_code == "QR"
          ? '<div class="checked"><img src="https://backofficedev.japanallpass.com/assets/check.png" alt="" /></div>'
          : '<div class="check"></div>';

      const browser = await puppeteer.launch();
      const page = await browser.newPage();

      // Read HTML content from the file
      let htmlContent = fs.readFileSync(
        path.join(__dirname + "/../../formmail/receipt/receipt.html"),
        "utf8"
      );
      const port = process.env.PORT;
      htmlContent = htmlContent
        .replace("{logo}", `<img src="http://127.0.0.1:${port}/imagesApi/img/JAP_Logo.png" alt="JAPAN ALL PASS Logo" />`)
        .replace("{invoiceNo}", invoiceNo)
        .replace("{name}", name)
        .replace("{address}", address)
        .replace("{no_jp}", no_jp)
        .replace("{date}", formattedDate)
        .replace("{count_adults}", rows1[0].count_adults)
        .replace("{count_childs}", rows1[0].count_childs)
        .replace("{adults_price}", rows1[0].adults_price)
        .replace("{childs_price}", rows1[0].childs_price)
        .replace("{adults_amount}", rows1[0].adults_amount)
        .replace("{childs_amount}", rows1[0].childs_amount)
        .replace("{product_title}", rows3[0].product_title)
        .replace("{product_title2}", rows3[0].product_title)
        .replace("{product_code}", rows5[0].product_code)
        .replace("{product_code2}", rows5[1].product_code)
        .replace("{div_cc}", div_cc)
        .replace("{div_qr}", div_qr)
        .replace("{amountText}", amountText)
        .replace("{amount}", amount);

      // Read CSS content from the files
      const bootstrapCssContent = fs.readFileSync(
        path.join(
          __dirname + "/../../formmail/receipt/assets/css/bootstrap.min.css"
        ),
        "utf8"
      );
      const receiptCssContent = fs.readFileSync(
        path.join(__dirname + "/../../formmail/receipt/assets/css/receipt.css"),
        "utf8"
      );
      const cssContent = receiptCssContent + "\n" + bootstrapCssContent;

      // Set HTML content and CSS styles
      await page.setContent(htmlContent, { waitUntil: "networkidle0" });
      await page.addStyleTag({ content: cssContent });

      // Set path for the PDF file
      const pdfFolderPath = path.join(__dirname, "..", "fileall", invoiceNo);
      const pdfPath = path.join(pdfFolderPath, "receipt.pdf");

      if (!fs.existsSync(pdfFolderPath)) {
        fs.mkdirSync(pdfFolderPath, { recursive: true });
      }

      // Generate PDF from HTML and save the PDF file
      await page.pdf({ path: pdfPath, format: "A4" });

      await browser.close();

      // Send the PDF file back to the user
      res.sendFile(pdfPath);
    } catch (error) {
      console.error("Error generating PDF:", error);
      res
        .status(500)
        .send({ status: "failed", message: "Error generating PDF" });
    }
  },

  // gettest: async (req, res) => {
  //     const { invoiceNo } = req.query;
  //     // ตรวจสอบว่ามีค่า invoiceNo หรือไม่
  //     if (invoiceNo) {
  //         // ส่งค่า invoiceNo กลับไปให้ผู้ใช้งาน
  //         res.send({ status: invoiceNo });
  //     } else {
  //         // ถ้าไม่มีค่า invoiceNo ให้ส่งข้อความแจ้งเตือนผู้ใช้งาน
  //         res.status(400).send('Missing invoiceNo parameter');
  //     }
  // }

  img: async (req, res) => {
    try {
      const { id } = req.params;
      const image = path.join(__dirname, "..", "..", "formmail", "image", id);
      console.log("Image path:", image); // Debug the path
      res.sendFile(image);
    } catch (error) {
      console.error("Error generating image path:", error);
      res
        .status(500)
        .send({ status: "failed", message: "Error generating image path" });
    }
  },

  saveorder: async (req, res) => {
    try {
      const { order, order_product, order_traveler } = req.body;
      // const { data } = req.body;

      const [rows1, fields1] = await pool.query(
        "SELECT * FROM `order` ORDER BY order_id DESC"
      );
      let no_job_order;
      const no = "NX";
      const currentDate = new Date();

      // Adjust the time to Bangkok time zone (UTC+7)
      const bangkokOffset = 7 * 60; // Bangkok is UTC+7
      const bangkokTime = new Date(
        currentDate.getTime() + bangkokOffset * 60 * 1000
      );

      // Extract the year, month, day, hours, minutes, and seconds
      const year = bangkokTime.getUTCFullYear();
      const month = ("0" + (bangkokTime.getUTCMonth() + 1)).slice(-2);
      const day = ("0" + bangkokTime.getUTCDate()).slice(-2);
      const hours = ("0" + bangkokTime.getUTCHours()).slice(-2);
      const minutes = ("0" + bangkokTime.getUTCMinutes()).slice(-2);
      const seconds = ("0" + bangkokTime.getUTCSeconds()).slice(-2);

      // Format the date string
      const formattedDateString = `${year}${month}${day}`;

      // Create ISO strings for createdAt and updatedAt
      const createdAt = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
      const updatedAt = createdAt;

      if (rows1.length > 0) {
        const lastOrder = rows1[0].number_order;
        let number = lastOrder.slice(-5);
        let result = parseInt(number) + 1;
        let resultWithZeros = `${result}`.padStart(number.length, "0");
        no_job_order = no + formattedDateString + resultWithZeros;
      } else {
        no_job_order = no + formattedDateString + "00001";
      }

      const users_applications_id = order.users_applications_id;

      const code_user = padWithZeroes(users_applications_id, 7);

      const insertOrderQuery = `INSERT INTO \`order\` 
      (users_applications_id, code_user, number_order, prefix, firstname, lastname, phone_number, email, address, district_id, amphur_id, province_id, postal_code, channel_code, price, vat_price, sum_price, coupons_id,created_at, updated_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

      const insertOrderValues = [
        order.users_applications_id,
        code_user,
        no_job_order,
        order.prefix,
        order.firstname,
        order.lastname,
        order.phone_number,
        order.email,
        order.address,
        order.district_id,
        order.amphur_id,
        order.province_id,
        order.postal_code,
        order.typepayment,
        order.price,
        order.vat_price,
        order.sum_price,
        order.coupons_id,
        createdAt,
        updatedAt,
      ];

      const [orderResult] = await pool.query(
        insertOrderQuery,
        insertOrderValues
      );
      const order_id = orderResult.insertId;

      const insertOrderVatAddressQuery = `INSERT INTO \`order_vat_address\` 
            (order_id, prefix, firstname, lastname, address, district_id, amphur_id, province_id, postal_code, created_at, updated_at) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

      // const insertOrderVatAddressValues = [
      //   order_id,
      //   order_vat_address.prefix,
      //   order_vat_address.firstname,
      //   order_vat_address.lastname,
      //   order_vat_address.address,
      //   order_vat_address.district_id,
      //   order_vat_address.amphur_id,
      //   order_vat_address.province_id,
      //   order_vat_address.postal_code,
      //   createdAt,
      //   updatedAt,
      // ];

      // const [orderVatAddressResult] = await pool.query(
      //   insertOrderVatAddressQuery,
      //   insertOrderVatAddressValues
      // );

      const insertProductQuery = `INSERT INTO order_product 
            (order_id, products_id, products_plans_id,trip_planner_id, adult_count, child_count, created_at, updated_at) 
            VALUES (?, ?, ?,?, ?, ?, ?, ?)`;

      for (const product of order_product) {
        const insertProductValues = [
          order_id,
          product.products_id,
          product.products_plans_id,
          product.trip_planner_id,
          product.adult_count,
          product.child_count,
          createdAt,
          updatedAt,
        ];
        const [productResult] = await pool.query(
          insertProductQuery,
          insertProductValues
        );

        const order_product_id = productResult.insertId;

        const insertTravelerQuery = `INSERT INTO order_traveler 
                (order_id, order_product_id, products_id, products_plans_id, type, prefix, firstname, lastname, gender, birthday, day_use, time_use, day_departure, passport, address, district_id, amphur_id, province_id, country_id, postal_code, price, created_at, updated_at) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

        const [plans] = await pool.query(
          "SELECT * FROM products_plans WHERE products_id = ? AND products_plans_id = ?",
          [product.products_id, product.products_plans_id]
        );
        const day = plans[0].day;

        const [plans2] = await pool.query(
          "SELECT products_plans_id FROM products_plans WHERE day = ?",
          [day]
        );
        const plansIds = plans2.map((plan) => plan.products_plans_id);

        for (const travel of order_traveler.filter(
          (t) =>
            t.products_id === product.products_id &&
            plansIds.includes(t.products_plans_id)
        )) {
          const insertTravelerValues = [
            order_id,
            order_product_id,
            travel.products_id,
            travel.products_plans_id,
            travel.type,
            travel.prefix,
            travel.firstname,
            travel.lastname,
            travel.gender,
            travel.birthday,
            travel.day_use,
            travel.time_use,
            travel.day_departure,
            travel.passport,
            travel.address,
            travel.district_id,
            travel.amphur_id,
            travel.province_id,
            travel.country_id,
            travel.postal_code,
            travel.price,
            createdAt,
            updatedAt,
          ];
          await pool.query(insertTravelerQuery, insertTravelerValues);
          // DELETE basket ---------------------------------------------
          const [row] = await pool.query(
            `
            DELETE basket_product, basket_product_type 
              FROM basket_product
              INNER JOIN basket_product_type 
              ON basket_product.basket_product_id = basket_product_type.basket_product_id
              WHERE basket_product.product_id = ? AND basket_product.user_id = ?`,
            [travel.products_id, order.users_applications_id]
          );
        }
      }
      const invoiceNo = no_job_order;
      const description = "test";
      const amount = order.sum_price;

      const payload1 = {
        merchantID: "764764000014153",
        invoiceNo: invoiceNo,
        description: description,
        amount: amount,
        currencyCode: "THB",
        paymentChannel: [order.typepayment],
        frontendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2ptest`,
        backendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2p`,
      };

      const secretKey = process.env.SECRETKEY2C2P;
      const token = jwt.sign(payload1, secretKey, { expiresIn: "20m" });
      const data1 = {
        payload: token,
      };

      const options = {
        method: "POST", // Send as POST method
        url: process.env.API2C2P,
        headers: {
          "Content-Type": "application/json", // Specify Content-Type as JSON
          // You might need to specify other headers as required
        },
        data: data1, // Send data with the payload we defined above
      };
      res.cookie("order_id", invoiceNo, {
        domain: process.env.DomainConfig ,
        maxAge: 1000 * 60 * 60, //*24 กำหนด timeout หน่วยเป็น millisecond
        httpOnly: false, // เพิ่มความปลอดภัยโดยป้องกันการเข้าถึงคุกกี้จาก client-side JavaScript
        secure: false, // ตั้งค่าเป็น true หากใช้ HTTPS
        // signed: true, // ใช้ signed cookies
        // sameSite: "none",
      });
      axios(options)
        .then(function (response) {
          const payload = response.data.payload;

          const decoded = jwt.verify(payload, secretKey);
          res.send({ webPaymentUrl: decoded.webPaymentUrl });
        })
        .catch(function (error) {
          console.error(error); // Display an error if there's an issue with the request
        });

      // res.send({  typepayment: typepayment, });

      // res.send({ order: order, order_vat_address: order_vat_address, order_product: order_product, order_traveler: order_traveler, no_job_order: no_job_order, code_user: code_user });
    } catch (error) {
      console.error("Error generating image path:", error);
      res.status(500).send({ status: "failed", message: error });
    }
  },

  sendmail: async (req, res) => {
    try {
      const { order_id } = req.body;
      const [rows1] = await pool.query(
        "SELECT * FROM `order` WHERE order_id = ?",
        [order_id]
      );
      const [rows2] = await pool.query(
        "SELECT * FROM `order_traveler` WHERE order_id = ?",
        [order_id]
      );
      const [rows3] = await pool.query(
        "SELECT * FROM `order_product` WHERE order_id = ?",
        [order_id]
      );

      if (rows1.length === 0) {
        throw new Error("Order not found");
      }
      if (rows1[0].status == 4 && rows1[0].status_mail == 0) {
        const invoiceNo = rows1[0].number_order;
        const created_at = new Date(rows1[0].created_at).toLocaleDateString(
          "th-TH",
          { year: "numeric", month: "2-digit", day: "2-digit" }
        );
        const name = "คุณ " + rows1[0].firstname + " " + rows1[0].lastname;
        const no_jp = invoiceNo.substring(2);
        const address = await getAddress(order_id);

        const numId = modDri(parseInt(no_jp, 10));
        // const numId = `05\\D15\\75BCD15`;
        let results = [];
        let statusEsim = 0;
        let startVoucher = 0;
        let pdfPath = "";
        for (const itemorder_traveler of rows2) {
          if (itemorder_traveler.type_nta != "Voucher") {
            const [rows4] = await pool.query(
              "SELECT * FROM `products` WHERE products_id  = ?",
              [itemorder_traveler.products_id]
            );
            if (itemorder_traveler.status_download == 1) {
              if (itemorder_traveler.type == "sim") {
                // Airalo ------------------
                if (rows4[0].source == "airalo") {
                  const [data] = await pool.query(
                    "SELECT iccid FROM `arl_order_esim` WHERE order_traveler_id  = ?",
                    [itemorder_traveler.order_traveler_id]
                  );
                  pdfPath = path.join(
                    __dirname,
                    "..",
                    "fileall",
                    numId,
                    `qrCode_ESIM${itemorder_traveler.order_traveler_id}`,
                    `${data[0].iccid}.png`
                  );
                  results.push({ voucher: pdfPath });
                }
                // Vacay -------------------
                if (rows4[0].source == "vacay") {
                  const [data] = await pool.query(
                    `SELECT vc_orderdetail.iccid FROM vc_order INNER JOIN vc_orderdetail ON vc_order.id = vc_orderdetail.vc_order_id WHERE vc_order.order_traveler_id  = ?`,
                    [itemorder_traveler.order_traveler_id]
                  );
                  pdfPath = path.join(
                    __dirname,
                    "..",
                    "fileall",
                    numId,
                    `${itemorder_traveler.order_traveler_id}`,
                    `${data[0].iccid}.png`
                  );
                  results.push({ voucher: pdfPath });
                }
                statusEsim = 1;
              } else {
                if (itemorder_traveler.firstname != null) {
                  pdfPath = path.join(
                    __dirname,
                    "..",
                    "fileall",
                    numId,
                    `e_ticket_${itemorder_traveler.order_traveler_id}`,
                    `${itemorder_traveler.firstname}_${itemorder_traveler.lastname}_${rows4[0].code_products}.pdf`
                  );
                } else {
                  pdfPath = path.join(
                    __dirname,
                    "..",
                    "fileall",
                    numId,
                    `e_ticket_${itemorder_traveler.order_traveler_id}`,
                    `${rows1[0].firstname}_${rows1[0].lastname}_${rows4[0].code_products}.pdf`
                  );
                }
                // const pdfPath = path.join(__dirname, "..", "fileall", numId, `e_ticket_${itemorder_traveler.order_traveler_id}`, `${itemorder_traveler.firstname || rows1[0].firstname}_${itemorder_traveler.lastname || rows1[0].lastname}_${rows4[0].code_products}.pdf`);
                results.push({ voucher: pdfPath });
                startVoucher = 1;
              }
            }
          }
        }
        let htmlContent = fs.readFileSync(
          path.join(__dirname + "/../../formmail/e-ticket-mail.html"),
          "utf8"
        );

        let productHtml = [];
        // Ordwe Product -------------------
        for (const item of rows3) {
          const [rows4] = await pool.query(
            "SELECT * FROM `products` WHERE products_id = ?",
            [item.products_id]
          );
          const [rows5] = await pool.query(
            "SELECT * FROM `products_plans` WHERE products_plans_id = ?",
            [item.products_plans_id]
          );
          const product_name = rows4[0]?.product_name || "";
          const day_plan = rows5[0]?.day || ""; // Assuming this is the correct field
          const type_nta = rows4[0].type_form_linktivity;
          let title = "ขอนำส่งตั๋ว e - ticket ตามไฟล์แนบค่ะ";
          if (type_nta == 10) {
            title = "ขอนำส่งข้อมูลรายละเอียดสินค้า voucher ค่ะ";
          }
          // ข้อมูลที่เป็น ESIM -----------------------------
          if (rows4[0].source == "airalo" || rows4[0].source == "vacay") {
            let dataSIM = [];
            let detail = {};
            if (rows4[0].source == "airalo") {
              const [rowDetail] = await pool.query(
                `SELECT data,day,voice,text FROM arl_packages WHERE id = ?`,
                [rows4[0].id_api]
              );
              const Detail = {
                data: rowDetail[0].data,
                sms: rowDetail[0].text,
                mins: rowDetail[0].voice,
                days: rowDetail[0].day,
              };
              const [rowData] = await pool.query(
                `SELECT 
                  arl_order_esim.id,
                  arl_order_esim.iccid,
                  arl_order_esim.order_code,
                  arl_order_esim.codes,
                  arl_order_esim.qrcode_url,
                  arl_order_esim.created_at
                FROM 
                  order_traveler
                JOIN 
                  arl_order_esim ON order_traveler.order_traveler_id  = arl_order_esim.order_traveler_id
                WHERE order_traveler.order_product_id = ?
                `,
                [item.order_product_id]
              );
              dataSIM.push(rowData);
              detail = Detail;
            }
            if (rows4[0].source == "vacay") {
              const [traveler] = await pool.query(
                `SELECT order_traveler_id FROM order_traveler WHERE products_id = ? AND order_id = ?`,
                [rows4[0].products_id,order_id]
              );
              const [rowDetail] = await pool.query(
                `SELECT totalGB, validity_date FROM vc_packages WHERE id = ?`,
                [rows4[0].id_api]
              );
              const Detail = {
                data: `${rowDetail[0].totalGB} GB`,
                sms: 0,
                mins: 0,
                days: rowDetail[0].validity_date,
              };
              const [rowData] = await pool.query(
                `
                SELECT 
                  vc_order.id,
                  vc_orderdetail.iccid,
                  vc_order.url as qrcode_url,
                  vc_order.created_at
                FROM 
                  vc_order 
                INNER JOIN vc_orderdetail ON vc_order.id = vc_orderdetail.vc_order_id 
                WHERE vc_order.order_traveler_id = ?`,
                [traveler[0].order_traveler_id]
              );
              dataSIM.push(rowData[0]);
              detail = Detail;
            }
            for (const data of dataSIM) {
              const createdDay = new Date(data.created_at).toLocaleDateString(
                "th-TH",
                { timeZone: "Asia/Bangkok" }
              );
              productHtml.push(`
                <p style="font-size: 16px; margin-bottom: 4px">
                    <span style="color: #ff0000; font-weight: bold;"> JAPAN ALL PASS </span> ขอนำส่งสินค้า Package E-sim ตามไฟล์แนบค่ะ
                </p>
                <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
                    Packages Name : ${product_name}
                </p>
                <p style="font-size: 16px; margin-bottom: 4px">
                    ผู้ซื้อ : <span style="font-size: 16px; margin-bottom: 4px">${name}</span>
                </p>
                <p style="font-size: 16px; margin-bottom: 4px">
                    วันที่ซื้อ : <span style="font-size: 16px; margin-bottom: 4px">${createdDay}</span>
                </p>
                <p style="font-size: 16px; margin-bottom: 4px">
                    ICCID : <span style="font-size: 16px; margin-bottom: 4px">${
                      data.iccid
                    }</span>
                </p>
                <ul style="font-size: 16px; margin-bottom: 4px">
                  <li>Internet : <span style="font-size: 16px; margin-bottom: 4px">${
                    detail.data
                  }</span></li>
                  <li>Call : <span style="font-size: 16px; margin-bottom: 4px">${
                    detail.mins
                  }</span></li>
                  <li>Texts : <span style="font-size: 16px; margin-bottom: 4px">${
                    detail.sms
                  }</span></li>
                  <li>Days : <span style="font-size: 16px; margin-bottom: 4px">${
                    detail.days
                  }</span></li>
                </ul>
                <p style="font-size: 16px; margin-bottom: 4px">
                    Code ส่วนลด : <span style="font-size: 16px; margin-bottom: 4px">${
                      data.codes ? data.codes : "-"
                    }</span>
                </p>
                <br>
                <p style="font-size: 16px; margin-bottom: 4px">
                    QRcode url : <a href="${
                      data.qrcode_url
                    }" style="font-size: 16px; margin-bottom: 4px">Link QRcode</a>
                </p>
                <br>
                <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">จำนวน ${
                  item.adult_count
                } package</p>
                <p style="font-size: 16px; margin-bottom: 4px">
                  <a style="color: #ab57ff; font-weight: bold;">คู่มือการใช้งาน ESIM</a> ${
                    process.env.Host_web_origin
                  }/eSim/eSimTutorial
                </p>
                <div style="margin-bottom: 16px"></div>
                <div class="horizontal-line"></div><br>`);
            }
          } else {
            // ข้อมูลที่เป็น ตั๋ว------------------------------------------
            productHtml.push(`
              <p style="font-size: 16px; margin-bottom: 16px;">
                <span style="color: #ff0000; font-weight: bold;">JAPAN ALL PASS</span> ${title}
              </p>
              <p style="font-weight: bold; font-size: 16px; margin-bottom: 16px;">
                บัตร ${product_name}
              </p>
              <p style="font-size: 16px; margin-bottom: 16px;">
                จองโดย : <span style="font-size: 16px; margin-bottom: 4px">${name}</span>
              </p>
              <p style="font-size: 16px; margin-bottom: 16px;">
                อายุการใช้งาน (Plan) : <span style="font-size: 16px; margin-bottom: 4px">${day_plan}</span>
              </p>
              <p style="font-size: 16px; margin-bottom: 16px;">
                จองวันที่ : <span style="font-size: 16px; margin-bottom: 4px">${created_at}</span>
              </p>
              <div style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
                ${
                  rows3[0].adult_count > 0
                    ? `<p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">ผู้ใหญ่จำนวน ${
                        item.adult_count
                      } คน</p>
                  ${rows2
                    .filter(
                      (t) =>
                        t.type === "adult" &&
                        t.order_product_id === item.order_product_id
                    )
                    .map((t) =>
                      t.firstname ? `คุณ ${t.firstname} ${t.lastname}` : ""
                    )
                    .filter((name) => name !== "") // กรองค่าออกที่เป็นค่าว่าง
                    .join("<br>")}
                  <br>`
                    : ""
                }
                ${
                  rows3[0].child_count > 0
                    ? `
                  ${
                    rows2.filter(
                      (t) =>
                        t.type === "child" &&
                        t.order_product_id === item.order_product_id
                    ).length > 0
                      ? `<p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">เด็กจำนวน ${item.child_count} คน</p>`
                      : ""
                  }
                  ${rows2
                    .filter(
                      (t) =>
                        t.type === "child" &&
                        t.order_product_id === item.order_product_id
                    )
                    .map((t) =>
                      t.firstname ? `คุณ ${t.firstname} ${t.lastname}` : ""
                    )
                    .filter((name) => name !== "") // กรองค่าออกที่เป็นค่าว่าง
                    .join("<br>")}
                  `
                    : ""
                }
              </div>
              <div class="horizontal-line"></div>
            `);
          }
        }
        // จัดข้อมูลส่ง เมล
        let voucher_text = "";
        if (rows1[0].status_voucher == 1) {
          voucher_text =
            "สินค้าที่เป็นประเภท voucher เราจะทำการส่งเลข tracking เป็นอีเมลกลับไปอีกครั้ง";
        }

        // Replace placeholders with actual values
        htmlContent = htmlContent
          .replace("{invoiceNo}", invoiceNo)
          .replace("{product}", productHtml.join(""))
          .replace("{voucher_text}", voucher_text);

        let mailOptions = {
          from: "JAPAN ALL PASS <system@japanallpass.com>",
          to: rows1[0].email,
          subject: "Voucher Attachments",
          html: htmlContent, // Use HTML content here
          attachments: [
            ...results
              .filter((result) => result.voucher) // Only include successful downloads
              .map((result) => ({
                filename: path.basename(result.voucher),
                path: result.voucher,
              })),
          ],
        };

        transporter.sendMail(mailOptions, async function (error, info) {
          if (error) {
            console.log(error);
            return res
              .status(500)
              .send({ status: "failed", message: error.message });
          } else {
            // console.log("Email sent: " + info.response);
            await pool.execute(
              "UPDATE `order` SET `status_mail` = 1 WHERE `order_id` = ?",
              [order_id]
            );
            res.send({
              status: "success",
              message: "Email sent successfully",
              results: results,
            });
          }
        });
        // }
      } else {
        res
          .status(500)
          .send({ status: "failed", message: "status ไม่ถูกต้อง" });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).send({ status: "failed", message: error.message });
    }
  },
  // Get Order History ----------
  getOrderHistory: async (req, res) => {
    try {
      const page = parseInt(req.query.page, 10) || 1; // Default to page 1 if not specified
      const limit = parseInt(req.query.limit, 10) || 10; // Default limit to 10 items per page
      const offset = (page - 1) * limit;
      const form = req.query.form || null; // Extract form directly without destructuring

      //check if the time has pass 1 day , if yes, it's gonna change to cancel order
      await pool.query(
        `
                UPDATE \`order\`
                SET status_cancel = 1
                WHERE users_applications_id = ?  
                AND status = 0
                AND created_at < NOW() - INTERVAL 1 DAY
      `,
        [req.params.id]
      );

      let [wating_orders_count] = await pool.query(
        `
                SELECT COUNT(*) AS total_waiting_orders FROM \`order\`
                WHERE users_applications_id = ?  
                AND \`order\`.status_cancel = 0 
                AND \`order\`.status = 0
      `,
        [req.params.id]
      );
      wating_orders_count = wating_orders_count[0] ? wating_orders_count[0].total_waiting_orders : 0;

      // Prepare the base query and conditions based on `form`
      let formCondition = "";
      if (form === "success") {
        formCondition = "AND `order`.status >= 1";
      } else if (form === "waiting") {
        formCondition = "AND `order`.status_cancel = 0 AND `order`.status = 0";
      } else if (form === "cancel") {
        formCondition = "AND `order`.status_cancel = 1 AND `order`.status = 0";
      }

      let rows = [];
      if (page && limit) {
        [rows] = await pool.query(
          `
          SELECT 
            \`order\`.*, 
            GROUP_CONCAT(coupons.coupon_name) AS coupon_names,
            GROUP_CONCAT(coupons.discount_type) AS discount_types,
            GROUP_CONCAT(coupons.discount_amount) AS discount_amounts,
            GROUP_CONCAT(coupons.coupon_start_date) AS coupon_start_dates,
            GROUP_CONCAT(coupons.coupon_start_time) AS coupon_start_times,
            GROUP_CONCAT(coupons.coupon_end_date) AS coupon_end_dates,
            GROUP_CONCAT(coupons.coupon_end_time) AS coupon_end_times
          FROM 
            \`order\`
          LEFT JOIN
            coupons ON FIND_IN_SET(coupons.coupons_id, COALESCE(\`order\`.coupons_id, '')) > 0
          WHERE 
            users_applications_id = ?
            ${formCondition}
          GROUP BY 
            \`order\`.order_id
          ORDER BY 
            \`order\`.created_at DESC
          LIMIT ? OFFSET ?
          `,
          [req.params.id, limit, offset]
        );
      } else {
        [rows] = await pool.query(
          `
          SELECT 
            \`order\`.*, 
            GROUP_CONCAT(coupons.coupon_name) AS coupon_names,
            GROUP_CONCAT(coupons.discount_type) AS discount_types,
            GROUP_CONCAT(coupons.discount_amount) AS discount_amounts,
            GROUP_CONCAT(coupons.coupon_start_date) AS coupon_start_dates,
            GROUP_CONCAT(coupons.coupon_start_time) AS coupon_start_times,
            GROUP_CONCAT(coupons.coupon_end_date) AS coupon_end_dates,
            GROUP_CONCAT(coupons.coupon_end_time) AS coupon_end_times
          FROM 
            \`order\`
          LEFT JOIN
            coupons ON FIND_IN_SET(coupons.coupons_id, COALESCE(\`order\`.coupons_id, '')) > 0
          WHERE 
            users_applications_id = ?
            ${formCondition}
          GROUP BY 
            \`order\`.order_id
          ORDER BY 
            \`order\`.created_at DESC
          `,
          [req.params.id]
        );
      }

      for (const order of rows) {
        const order_id = order.order_id;
        //normal product
        const [order_travelers] = await pool.query(
          `
          SELECT 
            order_traveler.*, 
            products.product_name AS product_name, 
            products_plans.day, 
            products_plans.json_data,
            products.source,
            products.type_form_linktivity AS form_product_id,
            products.id_api
          FROM 
            order_traveler 
          JOIN 
            products_plans ON order_traveler.products_plans_id = products_plans.products_plans_id
          JOIN 
            products ON order_traveler.products_id = products.products_id
          WHERE 
            order_id = ? AND order_trip_planner_id IS NULL
          `,
          [order_id]
        );

        for (const item of order_travelers) {
          if (item.source === "airalo") {
            const [result] = await pool.query(
              "SELECT * FROM arl_operators  WHERE id = ?",
              [item.id_api]
            );
            item.image = result[0].image;
          } else {
              const [existing_selected_image] = await pool.query(
                "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
              [item.products_id]
              );
             if (existing_selected_image.length > 0) {
                item.image = existing_selected_image[0].url_img;
              } else {
                const [result] = await pool.query(
                  "SELECT * FROM product_cover_img WHERE products_id = ?",
                  [item.products_id]
                );
                item.image = result[0].url_img;
              }
          }
        }

        const order_products = groupTravelersIntoOrderProducts(order_travelers);
        order.order_products = order_products;

        //tripplanner product
        const [order_travelers_tripplanner] = await pool.query(
          `
          SELECT \`order\`.*, order_trip_planner.*, trip_planner.name FROM order_trip_planner 
          LEFT JOIN trip_planner ON
            trip_planner.trip_planner_id = order_trip_planner.trip_planner_id
          LEFT JOIN \`order\` ON 
            \`order\`.order_id = order_trip_planner.order_id
          LEFT JOIN
            coupons ON FIND_IN_SET(coupons.coupons_id, COALESCE(\`order\`.coupons_id, '')) > 0
          WHERE order_trip_planner.order_id = ?
        `,
          [order_id]
        );

        for (const item of order_travelers_tripplanner) {
          const [order_travelers2] = await pool.query(
            `
            SELECT 
              order_traveler.*, 
              products.product_name AS product_name, 
              products_plans.day, 
              products_plans.json_data,
              products.source,
              products.type_form_linktivity AS form_product_id,
              products.id_api
            FROM 
              order_traveler 
            JOIN 
              products_plans ON order_traveler.products_plans_id = products_plans.products_plans_id
            JOIN 
              products ON order_traveler.products_id = products.products_id
            WHERE 
              order_trip_planner_id = ? 
            `,
            [item.order_trip_planner_id]
          );

          for (const item2 of order_travelers2) {
            if (item.source === "airalo") {
              const [result] = await pool.query(
                "SELECT * FROM arl_operators  WHERE id = ?",
                [item2.id_api]
              );
              item2.image = result[0].image;
            } else {
              const [existing_selected_image] = await pool.query(
                "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
              [item2.products_id]
              );
              if (existing_selected_image.length > 0) {
                  item2.image = existing_selected_image[0].url_img;
              } else {
                const [result] = await pool.query(
                  "SELECT * FROM product_cover_img WHERE products_id = ?",
                  [item2.products_id]
                );
                item2.image = result[0].url_img;
              }
            }
          }

          const order_products =
            groupTravelersIntoOrderProducts(order_travelers2);
          item.product_in_tripplanner = order_products;
        }

        order.order_products_tripplanner = order_travelers_tripplanner;
      }

      res.send({ data: rows, wating_orders_count: wating_orders_count });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).send({ data: [] });
    }
  },
  getTotalOrderHistoryNo: async (req, res) => {
    try {
      const profile_id = req.params.id;
      const form = req.query.form || null; // Get form from query, default to null if not provided

      // Prepare the condition based on `form`
      let formCondition = "";
      if (form === "success") {
        formCondition = "AND `order`.status >= 1";
      } else if (form === "waiting") {
        formCondition = "AND `order`.status_cancel = 0 AND `order`.status = 0";
      } else if (form === "cancel") {
        formCondition = "AND `order`.status_cancel = 1 AND `order`.status = 0";
      }

      const updateQuery = `
        SELECT COUNT(*) AS total_number 
        FROM \`order\` 
        WHERE users_applications_id = ? 
        ${formCondition}
      `;
      const updateValues = [profile_id];

      const [rows] = await pool.query(updateQuery, updateValues);
      if (rows.length === 0) {
        res.send({ status: "failed", message: "Data not found" });
      } else {
        res.status(200).json(rows[0]); // Return the count result
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).send({ status: "failed", message: error.message });
    }
  },
  chargebanking: async (req, res) => {
    const { email, amount, name } = req.body;
    const thbAmount = parseInt(amount) * 100; //ทำให้หน่วยจากสตางค์เป็นบาท
    try {
      let source = {
        type: "mobile_banking_scb",
        amount: parseInt(thbAmount),
        currency: "thb",
        email: email,
        name: name,
      };

      omise.sources
        .create(source)
        .then(function (resSource) {
          return omise.charges.create({
            amount: resSource.amount,
            source: resSource.id,
            currency: resSource.currency,
            return_uri: `${process.env.API_WEB_ORIGIN}/api/order/OPNpayment/redirect`,
          });
        })
        .then(function (charge) {
          res.status(200).json({ authorize_uri: charge.authorize_uri });
          // console.log(charge);
        })
        .catch(function (err) {
          res.status(400).json({ error: err.message });
        });
    } catch (error) {
      // Handle errors
      console.error("Error creating charge:", error.message);
      res.status(500).json({ error: error.message });
    }
  },
  chargeToken: async (req, res) => {
    const { data, amount, source_id } = req.body;

    //data.order data.order_vat_address data.order_product data.order_traveler
    try {
      const [rows1, fields1] = await pool.query(
        "SELECT * FROM `order` ORDER BY order_id DESC"
      );
      let no_job_order;
      const no = "NX";

      const currentDate = new Date();

      // Adjust the time to Bangkok time zone (UTC+7)
      const bangkokOffset = 7 * 60; // Bangkok is UTC+7
      const bangkokTime = new Date(
        currentDate.getTime() + bangkokOffset * 60 * 1000
      );

      // Extract the year, month, day, hours, minutes, and seconds
      const year = bangkokTime.getUTCFullYear();
      const month = ("0" + (bangkokTime.getUTCMonth() + 1)).slice(-2);
      const day = ("0" + bangkokTime.getUTCDate()).slice(-2);
      const hours = ("0" + bangkokTime.getUTCHours()).slice(-2);
      const minutes = ("0" + bangkokTime.getUTCMinutes()).slice(-2);
      const seconds = ("0" + bangkokTime.getUTCSeconds()).slice(-2);

      // Format the date string
      const formattedDateString = `${year}${month}${day}`;

      // Create ISO strings for createdAt and updatedAt
      const createdAt = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
      const updatedAt = createdAt;

      if (rows1.length > 0) {
        const lastOrder = rows1[0].number_order;
        let number = lastOrder.slice(-5);
        let result = parseInt(number) + 1;
        let resultWithZeros = `${result}`.padStart(number.length, "0");
        no_job_order = no + formattedDateString + resultWithZeros;
      } else {
        no_job_order = no + formattedDateString + "00001";
      }

      const users_applications_id = data.order.users_applications_id;
      const code_user = padWithZeroes(users_applications_id, 7);

      const insertOrderQuery = `INSERT INTO \`order\` 
            (users_applications_id, code_user, number_order, prefix, firstname, lastname, phone_number, email, address, district_id, amphur_id, province_id, postal_code, channel_code, price, vat_price, sum_price, coupons_id,created_at, updated_at) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

      const insertOrderValues = [
        data.order.users_applications_id,
        code_user,
        no_job_order,
        data.order.prefix,
        data.order.firstname,
        data.order.lastname,
        data.order.phone_number,
        data.order.email,
        data.order.address,
        data.order.district_id,
        data.order.amphur_id,
        data.order.province_id,
        data.order.postal_code,
        data.order.typepayment,
        data.order.price,
        data.order.vat_price,
        data.order.sum_price,
        data.order.coupons_id,
        createdAt,
        updatedAt,
      ];

      const [orderResult] = await pool.query(
        insertOrderQuery,
        insertOrderValues
      );
      const order_id = orderResult.insertId;

      // const insertOrderVatAddressQuery = `INSERT INTO \`order_vat_address\`
      //       (order_id, prefix, firstname, lastname, address, district_id, amphur_id, province_id, postal_code, created_at, updated_at)
      //       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

      // const insertOrderVatAddressValues = [
      //   order_id,
      //   data.order_vat_address.prefix,
      //   data.order_vat_address.firstname,
      //   data.order_vat_address.lastname,
      //   data.order_vat_address.address,
      //   data.order_vat_address.district_id,
      //   data.order_vat_address.amphur_id,
      //   data.order_vat_address.province_id,
      //   data.order_vat_address.postal_code,
      //   createdAt,
      //   updatedAt,
      // ];

      // const [orderVatAddressResult] = await pool.query(
      //   insertOrderVatAddressQuery,
      //   insertOrderVatAddressValues
      // );

      const insertProductQuery = `INSERT INTO order_product 
            (order_id, products_id, products_plans_id, adult_count, child_count, created_at, updated_at) 
            VALUES (?, ?, ?, ?, ?, ?, ?)`;

      for (const product of data.order_product) {
        const insertProductValues = [
          order_id,
          product.products_id,
          product.products_plans_id,
          product.adult_count,
          product.child_count,
          createdAt,
          updatedAt,
        ];
        const [productResult] = await pool.query(
          insertProductQuery,
          insertProductValues
        );

        const order_product_id = productResult.insertId;

        const insertTravelerQuery = `INSERT INTO order_traveler 
        (order_id, order_product_id, products_id, products_plans_id, type, prefix, firstname, lastname, gender, birthday, day_use, time_use, day_departure, passport, address, district_id, amphur_id, province_id, country_id, postal_code, price, created_at, updated_at) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

        const [plans] = await pool.query(
          "SELECT * FROM products_plans WHERE products_id = ? AND products_plans_id = ?",
          [product.products_id, product.products_plans_id]
        );
        const day = plans[0].day;

        const [plans2] = await pool.query(
          "SELECT products_plans_id FROM products_plans WHERE day = ?",
          [day]
        );
        const plansIds = plans2.map((plan) => plan.products_plans_id);

        for (const travel of data.order_traveler.filter(
          (t) =>
            t.products_id === product.products_id &&
            plansIds.includes(t.products_plans_id)
        )) {
          const insertTravelerValues = [
            order_id,
            order_product_id,
            travel.products_id,
            travel.products_plans_id,
            travel.type,
            travel.prefix,
            travel.firstname,
            travel.lastname,
            travel.gender,
            travel.birthday,
            travel.day_use,
            travel.time_use,
            travel.day_departure,
            travel.passport,
            travel.address,
            travel.district_id,
            travel.amphur_id,
            travel.province_id,
            travel.country_id,
            travel.postal_code,
            travel.price,
            createdAt,
            updatedAt,
          ];
          await pool.query(insertTravelerQuery, insertTravelerValues);
        }
      }

      //     const description = "test";
      // Create a charge using the provided source ID
      const charge = await omise.charges.create({
        description: "no_job_order",
        amount: amount,
        currency: "THB",
        source: source_id, // Use the source ID received from the frontend
        metadata: {
          no_job_order,
        },
        // return_uri:`${Host_web_origin}/thankYou`,
        return_uri: `${process.env.Host_web_origin}`,
      });

      // รอถาม MAX
      // req.session.charge_id = charge.id;
      // req.session.order_id = charge.metadata.no_job_order;
      res.cookie("order_id", charge.metadata.no_job_order, {
        domain: process.env.DomainConfig ,
        maxAge: 1000 * 60 * 60, //*24 กำหนด timeout หน่วยเป็น millisecond
        httpOnly: false, // เพิ่มความปลอดภัยโดยป้องกันการเข้าถึงคุกกี้จาก client-side JavaScript
        secure: false, // ตั้งค่าเป็น true หากใช้ HTTPS
        // signed: true, // ใช้ signed cookies
        // sameSite: "none",
      });
      res.status(200).json(charge.authorize_uri); // Respond with the charge object
    } catch (error) {
      console.error("Error reating charge:", error.message);
      res.status(500).json({ error: error.message });
    }

    /*try {
          const charge = await omise.charges.create({
            amount: parseInt(amount),
            source: source_id,
            return_uri: `${process.env.Host_web_origin}/thankYou`,
          });
      
          res.json(charge);
        } catch (error) {
          res.status(500).json({ error: error.message });
          console.log(error)
        }*/
  },
  UpdateForOPN: async (req, res) => {
    //    console.log("web Hook body",req.body)
    if ((req.body.key = "charge.complete")) {
      const { data, metadata } = req.body;
      // const chartID = data.id
      const orderid = data.metadata.no_job_order;
      const amount = data.amount / 100;
      const status = data.status;

      let htmlContent = fs.readFileSync(
        path.join(__dirname + "/../../formmail/mail_confirm_money.html"),
        "utf8"
      );
      htmlContent = htmlContent.replace("{invoiceNo}", orderid);

      let [rows] = await pool.query(
        "SELECT * FROM `order` WHERE number_order = ?",
        [orderid]
      );

      let mailOptions = {
        from: "JAPAN ALL PASS <system@japanallpass.com>",
        to: rows[0].email,
        subject: "confirm order",
        html: htmlContent, // Use HTML content here
      };

      if (status === "successful") {
        // Update query and values
        transporter.sendMail(mailOptions, async function (error, info) {
          if (error) {
            console.log(error);
            return res
              .status(500)
              .send({ status: "failed", message: error.message });
          }
        });

        let updateQuery;
        let updateValues;
        updateQuery =
          "UPDATE `order` SET status = ?, resp_code = ?, sum_price = ? WHERE number_order = ?";
        updateValues = [1, status, amount, orderid];
        await pool.query(updateQuery, updateValues);
      } else if (status === "failed") {
        let updateQuery;
        let updateValues;
        updateQuery =
          "UPDATE `order` SET status = ?, resp_code = ?, sum_price = ? WHERE number_order = ?";
        updateValues = [0, status, amount, orderid];
        await pool.query(updateQuery, updateValues);
      }
    }
  },
  Checkcoupon: async (req, res) => {
    const { namecoupon, user_id } = req.body;
    try {
      const [rows1] = await pool.query(
        "SELECT * FROM `coupons` WHERE `coupon_name` = ? and status = 1",
        [namecoupon]
      );
      if (rows1.length > 0) {
        let limit_per_person = rows1[0].limit_per_person;
        const [rows2] = await pool.query(
          "SELECT * FROM `order` WHERE `coupons_id` = ? and users_applications_id =  ?",
          [rows1[0].coupons_id, user_id]
        );
        let count = rows2.length;
        if (count < limit_per_person) {
          let discount_amount = rows1[0].discount_amount;

          const query = `
                        SELECT 
                            lp.products_id,
                            lp.products_plans_id,
                            lp.status
                        FROM 
                            coupons_products cp
                        JOIN 
                            coupons c ON cp.coupons_id = c.coupons_id
                        JOIN 
                            list_products lp ON cp.list_products_id = lp.list_products_id
                        WHERE 
                            c.coupon_name = ?;
                    `;
          const [rows3] = await pool.query(query, [namecoupon]);

          res.send({
            coupons_id: rows1[0].coupons_id,
            discount: discount_amount,
            list_product: rows3,
          });
        } else {
          res.status(400).json({ error: "คูปองนี้ครบจำนวนที่กำหนดเเล้ว" });
        }
      } else {
        res.status(400).json({ error: "คูปองนี้ไม่มีในระบบ" });
      }
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  },

  Checkstatueorder: async (req, res) => {
    const { number_order } = req.body;
    try {
      // Query to get the order details based on number_order
      const [orderRows] = await pool.query(
        "SELECT * FROM `order` WHERE number_order = ?",
        [number_order]
      );

      // Check if the order exists
      if (orderRows.length === 0) {
        return res.status(404).json({ error: "Order not found" });
      }

      const order = orderRows[0];

      // If the order status is 1, get the order products
      if (order.status === 1) {
        const [orderProductRows] = await pool.query(
          "SELECT * FROM order_product WHERE order_id = ?",
          [order.order_id]
        );

        // Clear session charge_id and order_id

        // Send response with order status and product details
        res.clearCookie("order_id", {
          domain: process.env.DomainConfig ,
          httpOnly: false,
          secure: false,
          path: "/",
        });
        return res
          .status(200)
          .send({ status: order.status, product_id: orderProductRows });
      } else {
        // Send response with order status
        return res.status(200).send({ status: order.status });
      }
    } catch (error) {
      // Handle any errors that occur during the process
      return res.status(400).json({ error: error.message });
    }
  },

  ClearSessionOrder: async (req, res) => {
    req.session.charge_id = null;
    req.session.order_id = null;
    res.status.send({ message: "ชำระเงินเสร็จสิ้น" });
  },

  SendmailVoucher: async (req, res) => {
    try {
      const { number_order, tracking_no, email } = req.body;
      let htmlContent = fs.readFileSync(
        path.join(__dirname + "/../../formmail/voucher_mail.html"),
        "utf8"
      );
      htmlContent = htmlContent.replace("{no_job_order}", number_order);
      htmlContent = htmlContent.replace("{tracking}", tracking_no);

      let mailOptions = {
        from: "JAPAN ALL PASS <system@japanallpass.com>",
        to: email,
        subject: "voucher",
        html: htmlContent,
      };

      transporter.sendMail(mailOptions, async function (error, info) {
        if (error) {
          console.log(error);
          return res
            .status(500)
            .send({ status: "failed", message: error.message });
        } else {
          res.send({ number_order: number_order });
        }
      });

      res.send({ email: email });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  },

  SendmailEticket: async (req, res) => {
    try {
      const { number_order, tracking_no, email } = req.body;
      let productHtml = [];
      let results = [];
      const sql = `
        SELECT
          order.firstname as orderFirstname,
          order.lastname as orderLastname,
          order_traveler.order_traveler_id,
          order_traveler.order_id,
          products.product_name,
          products.code_products,
          order_traveler.firstname,
          order_traveler.lastname,
          order_traveler.products_plans_id,
          products_plans.day,
          order_traveler.type,
          order_traveler.type_nta,
          order_product.adult_count,
          order_product.child_count,
          order_traveler.created_at
        FROM \`order\`
        INNER JOIN order_traveler ON \`order\`.order_id = order_traveler.order_id
        INNER JOIN products ON order_traveler.products_id = products.products_id
        INNER JOIN products_plans ON order_traveler.products_plans_id = products_plans.products_plans_id
        INNER JOIN order_product ON order_traveler.order_product_id = order_product.order_product_id
        WHERE \`order\`.number_order = ? 
          AND (order_traveler.type != ? AND (order_traveler.type_nta != ? OR order_traveler.type_nta IS NULL))
          GROUP BY order_traveler.products_plans_id`;
      const [result] = await pool.query(sql, [number_order, "sim", "Voucher"]);
      // console.log("result: ",result)
      // ข้อมูลที่เป็น ตั๋ว------------------------------------------
      for (const item of result) {
        const invoiceNo = number_order;
        const no_jp = invoiceNo.substring(2);
        const numId = modDri(parseInt(no_jp, 10));
        if (item.firstname != null) {
          pdfPath = path.join(
            __dirname,
            "..",
            "fileall",
            numId,
            `e_ticket_${item.order_traveler_id}`,
            `${item.firstname}_${item.lastname}_${item.code_products}.pdf`
          );
        } else {
          pdfPath = path.join(
            __dirname,
            "..",
            "fileall",
            numId,
            `e_ticket_${item.order_traveler_id}`,
            `${item.orderFirstname}_${item.orderLastname}_${item.code_products}.pdf`
          );
        }
        results.push({ voucher: pdfPath });
        const dataMail = await SendmailDataEticket(item);
        if (dataMail.length > 0) {
          productHtml.push(dataMail);
        }
      }
      let htmlContent = fs.readFileSync(
        path.join(__dirname + "/../../formmail/e-ticket-mail.html"),
        "utf8"
      );
      htmlContent = htmlContent.replace("{invoiceNo}", number_order);
      // htmlContent = htmlContent.replace("{tracking}", tracking_no);
      htmlContent = htmlContent.replace("{product}", productHtml);

      let mailOptions = {
        from: "JAPAN ALL PASS <system@japanallpass.com>",
        to: email,
        subject: "E-Ticket",
        html: htmlContent,
        attachments: [
          ...results
            .filter((result) => result.voucher) // Only include successful downloads
            .map((result) => ({
              filename: path.basename(result.voucher),
              path: result.voucher,
            })),
        ],
      };

      transporter.sendMail(mailOptions, async function (error, info) {
        if (error) {
          console.log(error);
          return res
            .status(500)
            .send({ status: "failed", message: error.message });
        } else {
          res.send({ number_order: number_order });
        }
      });
      return res
        .status(200)
        .json({ success: true, message: "Successfully", email: email });
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ success: false, error: "Internal server error" });
    }
  },

  Testsendmail: async (req, res) => {
    try {
      const { number_order } = req.body;
      console.log(number_order,"number_order");
      let htmlContent = fs.readFileSync(
        path.join(__dirname + "/../../formmail/mail_confirm_money.html"),
        "utf8"
      );
      htmlContent = htmlContent.replace("{invoiceNo}", number_order);

      let mailOptions = {
        from: "JAPAN ALL PASS <system@japanallpass.com>",
        to: "tarta12296@hotmail.co.th",
        subject: "แจ้งหมายเลขติดตามพัสดุ",
        html: htmlContent, // Use HTML content here
      };

      transporter.sendMail(mailOptions, async function (error, info) {
        if (error) {
          console.log(error);
          return res
            .status(500)
            .send({ status: "failed", message: error.message });
        } else {
          res.send({ number_order: number_order });
        }
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  },
  orderProduct: async (req, res) => {
    try {
      const { order_id } = req.body;

      const [order_travelers] = await pool.query(
        `SELECT order_traveler.*, products_plans.day FROM order_traveler 
        JOIN products_plans ON 
          order_traveler.products_plans_id =products_plans.products_plans_id
        WHERE order_id = ?`,
        [order_id]
      );

      const order_products = groupTravelersIntoOrderProducts(order_travelers);

      res.json({
        data: order_products,
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  },

  Orderpdf: async (req, res) => {
    try {
      const [orderRows] = await pool.query(
        "SELECT * FROM `order` WHERE number_order = ?",
        [req.params.id]
      );


      const createdAt = new Date(orderRows[0].created_at);

      // ดึงค่า day, month, year
      const day = String(createdAt.getDate()).padStart(2, "0");
      const month = String(createdAt.getMonth() + 1).padStart(2, "0");
      const year = createdAt.getFullYear();

      // แปลงเป็นรูปแบบ dd/mm/yyyy
      const formattedDate = `${day}/${month}/${year}`;
      const name =
        "คุณ " + orderRows[0].firstname + " " + orderRows[0].lastname;

      // ดึงที่อยู่จาก district, amphur และ province
      const [district] = await pool.query(
        "SELECT * FROM `district` WHERE `district_id` = ?",
        [orderRows[0].district_id]
      );
      const [amphur] = await pool.query(
        "SELECT * FROM `amphur` WHERE `amphur_id` = ?",
        [orderRows[0].amphur_id]
      );
      const [province] = await pool.query(
        "SELECT * FROM `province` WHERE `province_id` = ?",
        [orderRows[0].province_id]
      );

      const address =
        orderRows[0].address +
        " " +
        (district.length > 0 ? district[0].name : "") +
        " " +
        (amphur.length > 0 ? amphur[0].name : "") +
        " " +
        (province.length > 0 ? province[0].name : "") +
        " " +
        orderRows[0].postal_code;

      // ดึงข้อมูลคูปอง
      let name_coupons = "";
      let coupons_price = 0.0;
      if (orderRows[0].coupons_id != null) {
        for(const item of orderRows){
          const text = item.coupons_id;
          const coupons_id = text.split(',').map(x => parseInt(x, 10));
          for(const i of coupons_id){
            const [coupons] = await pool.query(
            "SELECT * FROM `coupons` WHERE `coupons_id` = ?",
            [i]
            )
            if(name_coupons === ""){
              if(coupons[0].coupon_name != null){
                name_coupons = `${coupons[0].coupon_name}(คูปองส่วนลด)`;
              }
            }else{
              if(coupons[0].coupon_name != null){
                name_coupons = `${coupons[0].coupon_name}(คูปองส่วนลด),${name_coupons}`;
              }
            }
          coupons_price = (orderRows[0].price - orderRows[0].sum_price).toFixed(2);
          console.log("coupons_price", coupons_price);
          }
        }
      }

      // การตั้งค่า payment method
      const channel_code =
        orderRows[0].channel_code == "CC"
          ? "ชำระผ่านบัตรเครดิต/เดบิต"
          : "ชำระผ่าน Qr code";

      // ดึงข้อมูล order traveler
      const [ordertraveler] = await pool.query(
        "SELECT * FROM `order_traveler` WHERE order_id = ? GROUP BY products_plans_id",
        [orderRows[0].order_id]
      );

      let product_list = [];
      for (const [index, orderproduct] of ordertraveler.entries()) {
        let number = index + 1; // ลำดับที่

        // ใช้ await กับ pool.query() เพื่อให้คำสั่งรอจนกว่าการ query จะเสร็จสิ้น
        const [products] = await pool.query(
          "SELECT * FROM `products` WHERE products_id = ?",
          [orderproduct.products_id]
        );

        const [productsplans] = await pool.query(
          "SELECT * FROM `products_plans` WHERE products_plans_id = ?",
          [orderproduct.products_plans_id]
        );

        const [rows] = await pool.query(
          "SELECT COUNT(*) as count FROM `order_traveler` WHERE products_plans_id = ? AND order_id = ?",
          [orderproduct.products_plans_id, orderRows[0].order_id]
        );

        const count = rows[0].count;

        const get_customize_type = (day) => {
          const jsonObj = JSON.parse(day);
          const day_customize = Object.entries(jsonObj)
          .map(([key, value]) => `${key}: ${value}`)
          .join(" | ");
          return `${day_customize} - ${formatDateToThailandTimeZone(orderproduct.day_departure)}` || "";
        }

        // คำนวณชื่อสินค้า
        let name = `${products[0].product_name} - ${products[0].source === "customize"? get_customize_type(productsplans[0].day) : productsplans[0].day} ${orderproduct.type ? `- ${orderproduct.type}`: ""}`;
        let pricesum = orderproduct.price * count;

        // ผลักแถว HTML เข้าสู่ product_list
        product_list.push(
          ` <tr>
              <td class="align-middle text-center">${number}</td>
              <td class="align-middle text-center">${
                products[0].code_products
              }</td>
              <td colspan="2" class="align-middle text-center">
                ${name}
              </td>
              <td class="align-middle text-center">${count}</td>
              <td class="align-middle text-center">
                ${parseFloat(orderproduct.price).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}
              </td>
              <td class="align-middle text-center"> ${parseFloat(
                pricesum
              ).toLocaleString(undefined, {
                minimumFractionDigits: 2,
              })}</td>
            </tr>`
        );
      }

      // เปิด Puppeteer พร้อมตั้งค่า no-sandbox
      const browser = await puppeteer.launch({
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });
      const page = await browser.newPage();

      // อ่านไฟล์ HTML และ CSS จากระบบไฟล์
      const filePath = path.resolve(
        __dirname,
        path.join(
          __dirname + "/../../formmail/receiptorder/receipt_no_vat.html"
        )
      );
      let htmlContent = fs.readFileSync(filePath, "utf8");

      // อ่าน CSS สำหรับ bootstrap และ receipt
      const bootstrapCssContent = fs.readFileSync(
        path.resolve(
          __dirname,
          path.join(
            __dirname +
              "/../../formmail/receiptorder/assets/css/bootstrap.min.css"
          )
        ),
        "utf8"
      );
      const receiptCssContent = fs.readFileSync(
        path.resolve(
          __dirname,
          path.join(
            __dirname + "/../../formmail/receiptorder/assets/css/receipt.css"
          )
        ),
        "utf8"
      );

      // สร้างเส้นทางฟอนต์ภาษาไทย
      const thaiFontCss = `
          @font-face {
              font-family: 'THSarabunNew';
              src: url('file://${path.resolve(
                __dirname,
                "../../formmail/receiptorder/assets/fonts/THSarabunNew.ttf"
              )}') format('truetype');
              font-weight: normal;
              font-style: normal;
          }
          body {
              font-family: 'THSarabunNew', sans-serif;
          }
      `;

      // แทรก CSS ลงในแท็ก <head> ของ htmlContent ที่โหลดมา
      const port = process.env.PORT;
      htmlContent = htmlContent
        .replace("{logo}", `<img src="http://127.0.0.1:${port}/imagesApi/img/JAP_Logo.png" alt="JAPAN ALL PASS Logo" />`)
        .replace(
          "</head>",
          `<style>${bootstrapCssContent}</style>
          <style>${receiptCssContent}</style>
          <style>${thaiFontCss}</style>
          </head>`
        )
        .replace("{no_jp}", req.params.id)
        .replace("{date}", formattedDate)
        .replace("{name}", name)
        .replace("{address}", address)
        .replace("{name_coupons}", name_coupons)
        .replace("{code_user}", orderRows[0].code_user)
        .replace("{product_list}", product_list.join(""))
        .replace(
          "{discount_amount}",
          parseFloat(orderRows[0].price).toLocaleString(undefined, {
            minimumFractionDigits: 2,
          })
        )
        .replace("{priceText}", bahttext(orderRows[0].sum_price))
        .replace("{channel_code}", channel_code)
        .replace(
          "{coupons_price}", 
          parseFloat(coupons_price).toLocaleString(undefined, {
            minimumFractionDigits: 2,
          }))
        .replace(
          "{sum_price}",
          parseFloat(orderRows[0].sum_price).toLocaleString(undefined, {
            minimumFractionDigits: 2,
          })
        );

      // ใส่เนื้อหา HTML ลงในหน้า
      await page.setContent(htmlContent, { waitUntil: "networkidle0" });

      // สร้างไฟล์ PDF
      const pdfBuffer = await page.pdf({ format: "A4" });

      // ปิด browser
      await browser.close();

      // ส่งไฟล์ PDF ให้เบราว์เซอร์แสดงโดยตรง
      res.set({
        "Content-Type": "application/pdf", // บอกเบราว์เซอร์ว่าเป็นไฟล์ PDF
        "Content-Disposition": "inline", // ใช้ 'inline' เพื่อแสดง PDF บนเว็บแทนการดาวน์โหลด
      });

      // ส่งเนื้อหา PDF ไปยังเบราว์เซอร์
      res.send(pdfBuffer);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  },

  OrederReceipt: async (req, res) => {
    try {
      const { number_order } = req.body;
      let Data = [];
      let statusData = "";
      let statusData_vat = "";
      let filePath = "";
      let name_coupons = "";
      let coupons_price = 0;
      let coupons_price_vat = 0;
      let vat = 0;
      let vat_hotel = 0
      let bayOneGetOne = ""
      // Query ข้อมูล order
      const [orderRows] = await pool.query(
        "SELECT * FROM `order` WHERE number_order = ?",
        [number_order]
      );
      // ตรวจสอบว่ามีข้อมูล order หรือไม่
      if (orderRows.length === 0) {
        return res.status(404).json({ error: "Order not found" });
      }
      coupons_price = orderRows[0].coupons_price;
      coupons_price_vat = orderRows[0].coupons_price_vat;
      const createdAt = new Date(orderRows[0].created_at);
      // ดึงค่า day, month, year
      const day = String(createdAt.getDate()).padStart(2, "0");
      const month = String(createdAt.getMonth() + 1).padStart(2, "0");
      const year = createdAt.getFullYear();

      // แปลงเป็นรูปแบบ dd/mm/yyyy
      const formattedDate = `${day}/${month}/${year}`;
      const name =
        "คุณ " + orderRows[0].firstname + " " + orderRows[0].lastname;

      // ดึงที่อยู่จาก district, amphur และ province
      const [district] = await pool.query(
        "SELECT * FROM `district` WHERE `district_id` = ?",
        [orderRows[0].district_id]
      );
      const [amphur] = await pool.query(
        "SELECT * FROM `amphur` WHERE `amphur_id` = ?",
        [orderRows[0].amphur_id]
      );
      const [province] = await pool.query(
        "SELECT * FROM `province` WHERE `province_id` = ?",
        [orderRows[0].province_id]
      );

      const address =
        orderRows[0].address +
        " " +
        (district.length > 0 ? district[0].name : "") +
        " " +
        (amphur.length > 0 ? amphur[0].name : "") +
        " " +
        (province.length > 0 ? province[0].name : "") +
        " " +
        orderRows[0].postal_code;

      // ดึงข้อมูลคูปอง

      if (orderRows[0].coupons_id != null) {
        const [coupons] = await pool.query(
          "SELECT * FROM `coupons` WHERE `coupons_id` = ?",
          [orderRows[0].coupons_id]
        );
        if (coupons.length > 0) {
          name_coupons = `${coupons[0].coupon_name}(คูปองส่วนลด)`;
          // coupons_price = (orderRows[0].price - orderRows[0].sum_price).toFixed(2);
        }
      }

      const div_cc =
        orderRows[0].channel_code == "CC"
          ? '<div class="checked"><img src="https://api.japanallpass.com/imagesApi/img/check.png" alt="" /></div>'
          : '<div class="check"></div>';
      const div_qr =
        orderRows[0].channel_code === "QR" ||
        orderRows[0].channel_code === "MobileBanking" ||
        orderRows[0].channel_code === "PPQR"
          ? '<div class="checked"><img src="https://api.japanallpass.com/imagesApi/img/check.png" alt="" /></div>'
          : '<div class="check"></div>';

      // Query ข้อมูล order_traveler
      const [ordertraveler] = await pool.query(
        "SELECT * FROM `order_traveler` WHERE order_id = ? GROUP BY products_plans_id",
        [orderRows[0].order_id]
      );

      let product_list = [];
      let product_list_vat = [];
      let product_list_vat_hokuto = []; // Store product list for hotel_hokuto
      let number = 1;
      let numberVat = 1;
      let numberVatHokuto = 1; // Counter for hotel_hokuto
      let priceSum = 0;
      let priceSumVat = 0;
      let priceSumVatHokuto = 0; // Price sum for hotel_hokuto
      let hotel_count = 0
      let limit = 0;
      let pages = 1;
      let limitVat = 0;
      let pagesVat = 1;
      let limitVatHokuto = 0; // Limit for hotel_hokuto
      let pagesVatHokuto = 1; // Pages for hotel_hokuto
      let productSource = ""; // Store the product source for later use
      let check_In = ""; // Store check-in date
      let check_out = ""; // Store check-out date
      let Installment_payment = ''
      let Installment_payment_vat = ''

      for (let row2 of ordertraveler) {
        const [products] = await pool.query(
          `SELECT * FROM products WHERE products_id = ?`,
          [row2.products_id]
        );
        // Store the product source for later use
        if (products.length > 0) {
          productSource = products[0].source;
        }
        // Store check-in and check-out dates for hotel_hokuto
        if (productSource === "hotel_hokuto") {
          check_In = row2.check_In || "";
          check_out = row2.check_out || "";
        }
        const [products_plans] = await pool.query(
          `SELECT * FROM products_plans WHERE products_plans_id = ?`,
          [row2.products_plans_id]
        );
        let name = ``;
        if (products[0].source === "customize") {
          const jsonString = products_plans[0].json_data; // สมมติเป็น string JSON
          const jsonObj = JSON.parse(jsonString);
          const htmlList = Object.entries(jsonObj)
            .map(([key, value]) => `${key}: ${value}`)
            .join(" | ");
          name = `${products[0].product_name} - ${htmlList} - ${formatDateToThailandTimeZone(row2.day_departure)}`;
        } else {
          name = `${products[0].product_name} - ${products_plans[0].day} `;
        }
      
        const [rows] = await pool.query(
          "SELECT COUNT(*) as count FROM `order_traveler` WHERE products_plans_id = ? AND order_id = ?",
          [row2.products_plans_id, orderRows[0].order_id]
        );

        const count = rows[0].count;

        const status_vat = products[0].status_vat;
        if (status_vat === 0) {
          statusData = "Novat";
          priceSum = priceSum + row2.price * count;
          if(row2.Installment_payment === 1){
            // Installment_payment = '(ชำระมัดจำงวดแรก),'
          }
          if(row2.promotion_type != "none"){
            bayOneGetOne = 'Promotion Buy One Get One ,'
          }
          if (limit < 16) {
            limit++;
            product_list.push(
              ` <tr>
                    <td class="align-middle text-center">${number}</td>
                    <td class="align-middle text-center">${
                      products[0].code_products
                    }</td>
                    <td colspan="2" class="align-middle text-center">
                        ${name} 
                    </td>
                    <td class="align-middle text-center">${count}</td>
                    <td class="align-middle text-center">${parseFloat(
                      row2.price
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                    <td class="align-middle text-center">${(
                      row2.price * count
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                </tr>`
            );
          } else {
            limit = 1;
            pages++;
            product_list.push(
              ` <tr>
                    <td class="align-middle text-center">${number}</td>
                    <td class="align-middle text-center">${
                      products[0].code_products
                    }</td>
                    <td colspan="2" class="align-middle text-center">
                        ${name} 
                    </td>
                    <td class="align-middle text-center">${count}</td>
                    <td class="align-middle text-center">${parseFloat(
                      row2.price
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                    <td class="align-middle text-center">${(
                      row2.price * count
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                </tr>`
            );
          }
          number++;
        } else if (status_vat === 1) {
          statusData_vat = "Vat";
          const Vat = row2.price * (7 / 107);
          const price = row2.price - Vat;
          vat = vat + Vat * count;
          priceSumVat = priceSumVat + price * count;
          if(row2.Installment_payment === 1){
            vat = vat
            // Installment_payment_vat = '(ชำระมัดจำงวดแรก),'
          }else{

          }
          if(row2.promotion_type != "none"){
            bayOneGetOne = 'Promotion Buy One Get One ,'
          }
          // สำหรับ hotel_hokuto
          if (productSource === "hotel_hokuto") {
            const date1 = new Date(row2.check_In);
            const date2 = new Date(row2.check_out);
            const differenceInTime = date2 - date1;
            let priceHotel = 0.00
            let sumPrice = 0.00
            // Convert the difference to days
            hotel_count = differenceInTime / (1000 * 3600 * 24);
            vat_hotel = vat + Vat * hotel_count;
            priceHotel = price / hotel_count
            // priceSumVatHokuto = priceSumVatHokuto + priceHotel * hotel_count;
            // const sumPrice = priceHotel * hotel_count;
            
            if(row2.Installment_payment > 0){
              // vat_hotel = 0
              priceHotel = 1000
              sumPrice = sumPrice + 1000
              // priceSumVatHokuto = (priceSumVatHokuto * 50)/100 // เปอร์เซ็นของราคาเต็ม
              priceSumVatHokuto = (priceSumVatHokuto + 1000)
              vat_hotel = priceSumVatHokuto * (7 / 107);
              name = `${name} (มัดจำ)`
              // Installment_payment_vat = '(ชำระมัดจำงวดแรก),'
            }else{
              vat_hotel = (row2.price * (7 / 107));
              priceHotel =  row2.price / hotel_count
              sumPrice = sumPrice + Math.floor(row2.price)
              priceSumVatHokuto = priceSumVatHokuto + sumPrice
            }
            // Format the date in Thai
            const check_in = await formatDate(date1)
            const check_out = await formatDate(date2)
            if (limitVatHokuto < 16) {
              limitVatHokuto++;
              product_list_vat_hokuto.push(
                ` <tr>
                    <td class="align-middle text-center">${numberVatHokuto}</td>
                    <td class="align-middle text-center">${products[0].code_products}</td>
                    <td colspan="2" class="align-middle text-center">
                        ${name}
                    </td>
                    <td colspan="2" class="align-middle text-center">
                        ${check_in}
                    </td>
                    <td colspan="2" class="align-middle text-center">
                        ${check_out}
                    </td>
                    <td class="align-middle text-center">${count}</td>
                    <td class="align-middle text-center">${parseFloat(
                      priceHotel
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                    <td class="align-middle text-center">${(
                      sumPrice
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                </tr>`
              );
            } else {
              limitVatHokuto = 1;
              pagesVatHokuto++;
              product_list_vat_hokuto.push(
                ` <tr class="ss">
                    <td class="align-middle text-center">${numberVatHokuto}</td>
                    <td class="align-middle text-center">${products[0].code_products}</td>
                    <td colspan="2" class="align-middle text-center">
                        ${name}
                    </td>
                    <td colspan="2" class="align-middle text-center">
                        ${check_in}
                    </td>
                    <td colspan="2" class="align-middle text-center">
                        ${check_out}
                    </td>
                    <td class="align-middle text-center">${count}</td>
                    <td class="align-middle text-center">${parseFloat(
                      priceHotel
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                    <td class="align-middle text-center">${(
                      sumPrice
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                </tr>`
              );
            }
            numberVatHokuto++;
          } else {
            // --- ส่วนที่ปรับปรุงการสร้าง 'name' (เหมือนเดิม) ---
          // ตรวจสอบและดึงค่า product_name
          let productName = products[0] && products[0].product_name ? products[0].product_name : '';
          // ตรวจสอบและดึงค่า day
          let productDay = products_plans[0] && products_plans[0].day ? products_plans[0].day : '';
          // ตรวจสอบและดึงค่า type
          let row2Type = row2.type ? row2.type : '';
      
          // ลบเครื่องหมาย {} และ "" ออกจากแต่ละส่วน
          // ใช้ String() เพื่อให้แน่ใจว่าเป็น String ก่อนเรียก replace
          productName = String(productName).replace(/[{}"']/g, '');
          productDay = String(productDay).replace(/[{}"']/g, '');
          row2Type = String(row2Type).replace(/[{}"']/g, '');
      
          // กรองค่าที่เป็นว่างเปล่า (null, undefined, หรือสตริงว่างเปล่าหลังจาก trim)
          const nameParts = [productName, productDay, row2Type].filter(part => String(part).trim() !== '');
      
          // รวมส่วนต่างๆ เข้าด้วยกัน โดยใช้ " - " เป็นตัวคั่น
          const name = nameParts.join(' - ');
          // --- สิ้นสุดส่วนที่ปรับปรุง 'name' ---
      
          if (limit < 16) {
              limit++;
              product_list_vat.push(
                  ` <tr>
                      <td class="align-middle text-center">${numberVat}</td>
                      <td class="align-middle text-center">${products[0] ? products[0].code_products : ''}</td>
                      <td colspan="2" class="align-middle text-center">
                          ${name}
                      </td>
                      <td class="align-middle text-center">${count}</td>
                      <td class="align-middle text-center">${parseFloat(
                          price
                      ).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                      })}</td>
                      <td class="align-middle text-center">${(
                          price * count
                      ).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                      })}</td>
                  </tr>`
              );
          } else {
              limitVat = 1;
              pagesVat++;
              product_list_vat.push(
                  ` <tr class="ss">
                      <td class="align-middle text-center">${numberVat}</td>
                      <td class="align-middle text-center">${products[0] ? products[0].code_products : ''}</td>
                      <td colspan="2" class="align-middle text-center">
                          ${name}
                      </td>
                      <td class="align-middle text-center">${count}</td>
                      <td class="align-middle text-center">${parseFloat(
                          price
                      ).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                      })}</td>
                      <td class="align-middle text-center">${(
                          price * count
                      ).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                      })}</td>
                  </tr>`
              );
          }
          numberVat++;
        }
      } else {
          statusData = "Novat";
          priceSum = priceSum + row2.price * count;
          name = `${products[0].product_name} - ${products_plans[0].day}  - ${row2.type}`;
          if (limit < 16) {
            limit++;
            product_list.push(
              ` <tr>
                    <td class="align-middle text-center">${number}</td>
                    <td class="align-middle text-center">${
                      products[0].code_products
                    }</td>
                    <td colspan="2" class="align-middle text-center">
                        ${name} 
                    </td>
                    <td class="align-middle text-center">${count}</td>
                    <td class="align-middle text-center">${parseFloat(
                      row2.price
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                    <td class="align-middle text-center">${(
                      row2.price * count
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                </tr>`
            );
          } else {
            limit = 1;
            pages++;
            product_list.push(
              ` <tr class="ss">
                    <td class="align-middle text-center">${number}</td>
                    <td class="align-middle text-center">${
                      products[0].code_products
                    }</td>
                    <td colspan="2" class="align-middle text-center">
                        ${name} 
                    </td>
                    <td class="align-middle text-center">${count}</td>
                    <td class="align-middle text-center">${parseFloat(
                      row2.price
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                    <td class="align-middle text-center">${(
                      row2.price * count
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}</td>
                </tr>`
            );
          }
          number++;
        }
        // number++;
      }

      let ss = "";
      let ss_vat = "";
      if (statusData == "Novat") {
        if (pages == 1) {
          ss =
            limit < 6 ? `<section class="mt-3">` : `<section class="mt-3 ss">`;
        } else {
          ss =
            limit < 14 ? `<section class="mt-3">` : `<section class="mt-3 ss">`;
        }
      }
      if (statusData_vat == "Vat") {
        if (pages == 1) {
          ss_vat =
            limitVat < 6
              ? `<section class="mt-3">`
              : `<section class="mt-3 ss">`;
        } else {
          ss_vat =
            limitVat < 14
              ? `<section class="mt-3">`
              : `<section class="mt-3 ss">`;
        }
      }
      let status = [];
      if (statusData_vat != "") {
        status.push({ status: statusData_vat });
      }
      if (statusData != "") {
        status.push({ status: statusData });
      }

      const browser = await puppeteer.launch({
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });
      const page = await browser.newPage();
      let htmlContent = "";
      let nameFile = "";
      if (status.length === 1) {
        if (status[0].status === "Vat") {
          coupons_price_vat =
            parseFloat(coupons_price_vat, 10) + parseFloat(coupons_price, 10);
        } else {
          coupons_price =
            parseFloat(coupons_price_vat, 10) + parseFloat(coupons_price, 10);
        }
      }
              for (const i of status) {
          // Check if source is hotel_hokuto first
          if (productSource === "hotel_hokuto") {
            filePath = path.resolve(
              __dirname,
              "../../formmail/receipt/receipt_hokuto_vat.html"
            );
          } else if (i.status == "Novat") {
          filePath = path.resolve(
            __dirname,
            "../../formmail/receipt/receipt_no_vat.html"
          );
        } else {
          filePath = path.resolve(
            __dirname,
            "../../formmail/receipt/receipt_vat.html"
          );
        }
      
        // อ่านไฟล์ HTML และ CSS จากระบบไฟล์
        htmlContent = fs.readFileSync(filePath, "utf8");
        // อ่าน CSS สำหรับ bootstrap และ receipt
        const bootstrapCssContent = fs.readFileSync(
          path.resolve(
            __dirname,
            "../../formmail/receipt/assets/css/bootstrap.min.css"
          ),
          "utf8"
        );
        const receiptCssContent = fs.readFileSync(
          path.resolve(
            __dirname,
            "../../formmail/receipt/assets/css/receipt.css"
          ),
          "utf8"
        );
        // สร้างเส้นทางฟอนต์ภาษาไทย
        const thaiFontCss = `
        @font-face {
            font-family: 'THSarabunNew';
            src: url('file://${path.resolve(
              __dirname,
              "../../formmail/receipt/assets/fonts/THSarabunNew.ttf"
            )}') format('truetype');
            font-weight: normal;
            font-style: normal;
        }
        body {
            font-family: 'THSarabunNew', sans-serif;
        }`;
        const no_jp = orderRows[0].number_order.substring(2);
        const port = process.env.PORT;
        // แทรก CSS ลงในแท็ก <head> ของ htmlContent ที่โหลดมา
        if (productSource === "hotel_hokuto") {
          // สำหรับ hotel_hokuto template
          htmlContent = htmlContent
            .replace("{logo}", `<img src="http://127.0.0.1:${port}/imagesApi/img/JAP_Logo.png" alt="JAPAN ALL PASS Logo" />`)
            .replace(
              "</head>",
              `<style>${bootstrapCssContent}</style>
              <style>${receiptCssContent}</style>
              <style>${thaiFontCss}</style>
              </head>`
            )
            .replace("{no_jp}", orderRows[0].number_order_vat)
            .replace("{number_order}", orderRows[0].number_order)
            .replace("{date}", formattedDate)
            .replace("{date2}", formattedDate)
            .replace("{name}", name)
            .replace("{code_user}", orderRows[0].code_user)
            .replace("{address}", address)
            .replace("{name_coupons}", name_coupons)
            .replace(
              "{coupons_price}",
              coupons_price_vat.toLocaleString(undefined, {
                minimumFractionDigits: 2,
              })
            )
            .replace("{product_list}", productSource === "hotel_hokuto" ? product_list_vat_hokuto.join("") : product_list_vat.join(""))
            .replace("{check_In}", check_In)
            .replace("{check_out}", check_out)
            .replace("{bayOneGetOne}", bayOneGetOne)
            .replace("{Installment_payment_vat}", Installment_payment_vat)
            .replace("{div_cc}", div_cc)
            .replace("{div_qr}", div_qr)
            .replace( 
              "{discount_amount}",
              priceSumVatHokuto.toLocaleString(undefined, {
                minimumFractionDigits: 2,
              })
            )
            .replace("{priceText}", bahttext(priceSumVatHokuto))
            .replace(
              "{sum_price_vat}",
              ((priceSumVatHokuto - vat_hotel - coupons_price_vat).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              }))
            )
            .replace(
              "{vat_price}",
              (priceSumVatHokuto*(7/107)).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })
            )
            .replace(
              "{sum_price}",
              Math.max(
                0,
                parseFloat(priceSumVatHokuto - coupons_price_vat)
              ).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })
            )
            .replace("{ss}", ss_vat);
        } else if (i.status == "Novat") {
          htmlContent = htmlContent
            .replace("{logo}", `<img src="http://127.0.0.1:${port}/imagesApi/img/JAP_Logo.png" alt="JAPAN ALL PASS Logo" />`)
            .replace(
              "</head>",
              `<style>${bootstrapCssContent}</style>
              <style>${receiptCssContent}</style>
              <style>${thaiFontCss}</style>
              </head>`
            )
            .replace("{no_jp}", orderRows[0].number_order_no_vat)
            .replace("{number_order}", orderRows[0].number_order)
            .replace("{date}", formattedDate)
            .replace("{date2}", formattedDate)
            .replace("{name}", name)
            .replace("{address}", address) 
            .replace("{name_coupons}", name_coupons)
            .replace("{bayOneGetOne}", bayOneGetOne)
            .replace("{Installment_payment}", Installment_payment)
            .replace(
              "{coupons_price}",
              coupons_price.toLocaleString(undefined, {
                minimumFractionDigits: 2,
              })
            )
            .replace("{Installment_payment}", Installment_payment)
            .replace("{product_list}", product_list.join(""))
            .replace("{div_cc}", div_cc)
            .replace("{div_qr}", div_qr)
            .replace(
              "{discount_amount}",
              priceSum.toLocaleString(undefined, { minimumFractionDigits: 2 })
            )
            .replace("{priceText}", bahttext(priceSum))
            .replace(
              "{sum_price}",
              Math.max(0, priceSum - coupons_price).toLocaleString(undefined, {
                minimumFractionDigits: 2,
              })
            )
            .replace("{ss}", ss);
        } else {
          htmlContent = htmlContent
            .replace("{logo}", `<img src="http://127.0.0.1:${port}/imagesApi/img/JAP_Logo.png" alt="JAPAN ALL PASS Logo" />`)
            .replace(
              "</head>",
              `<style>${bootstrapCssContent}</style>
              <style>${receiptCssContent}</style>
              <style>${thaiFontCss}</style>
              </head>`
            )
            .replace("{no_jp}", orderRows[0].number_order_vat)
            .replace("{number_order}", orderRows[0].number_order)
            .replace("{date}", formattedDate)
            .replace("{date2}", formattedDate)
            .replace("{name}", name)
            .replace("{code_user}", orderRows[0].code_user)
            .replace("{address}", address)
            .replace("{name_coupons}", name_coupons)
            .replace("{bayOneGetOne}", bayOneGetOne)
            .replace("{Installment_payment_vat}", Installment_payment_vat)
            .replace(
              "{coupons_price}",
              coupons_price_vat.toLocaleString(undefined, {
                minimumFractionDigits: 2,
              })
            )
            .replace("{product_list}", product_list_vat.join(""))
            .replace("{div_cc}", div_cc)
            .replace("{div_qr}", div_qr)
            .replace(
              "{discount_amount}",
              priceSumVat.toLocaleString(undefined, {
                minimumFractionDigits: 2,
              })
            )
            .replace("{priceText}", bahttext(priceSumVat))
            .replace(
              "{sum_price_vat}",
              priceSumVat.toLocaleString(undefined, {
                minimumFractionDigits: 2,
              })
            )
            .replace(
              "{vat_price}",
              vat.toLocaleString(undefined, { minimumFractionDigits: 2 })
            )
            .replace(
              "{sum_price}",
              Math.max(
                0,
                parseFloat(priceSumVat + vat - coupons_price_vat)
              ).toLocaleString(undefined, {
                minimumFractionDigits: 2,
              })
            )
            .replace("{ss}", ss_vat);
        }
        await page.setContent(htmlContent, { waitUntil: "networkidle0" });
        // สร้างไฟล์ PDF
        const pdfBuffer = await page.pdf({ format: "A4" });

        // กำหนดเส้นทางสำหรับบันทึกไฟล์ (ใช้เส้นทางสัมพัทธ์)
        const numId = modDri(parseInt(no_jp, 10));

        if (productSource === "hotel_hokuto") {
          nameFile = "receipt_hokuto_vat.pdf";
        } else if (i.status == "Novat") {
          nameFile = "receipt.pdf";
        } else {
          nameFile = "receiptVat.pdf";
        }
        const pdfPath = path.resolve(
          __dirname,
          "../../fileall",
          numId,
          nameFile
        );
        // ตรวจสอบว่ามีโฟลเดอร์สำหรับ numId แล้วหรือยัง ถ้าไม่มีให้สร้าง
        if (!fs.existsSync(path.dirname(pdfPath))) {
          fs.mkdirSync(path.dirname(pdfPath), { recursive: true });
        }

        // บันทึกไฟล์ PDF ลงไฟล์ระบบ
        await fs.writeFileSync(pdfPath, pdfBuffer);
        // ตัดเส้นทางหน้า 'fileall' ออกสำหรับการบันทึกในฐานข้อมูล
        const relativePdfPath = pdfPath.replace(
          path.resolve(__dirname, "../../fileall"),
          "fileall"
        );
        let newPath = relativePdfPath.slice(8);

        // อัปเดตเส้นทาง PDF ลงในฐานข้อมูล
        if (i.status == "Novat") {
          updateQuery =
            "UPDATE `order` SET `url_receipt_no_vat` = ? WHERE `number_order` = ?";
          await pool.query(updateQuery, [relativePdfPath, number_order]);
        } else {
          updateQuery =
            "UPDATE `order` SET `vat_price` = ?, `url_receipt_vat` = ? WHERE `number_order` = ?";
          await pool.query(updateQuery, [vat, relativePdfPath, number_order]);
        }
        const dataReturn = {
          message: `PDF Receipt-${i.status}`,
          path: relativePdfPath,
          url: `https://api.japanallpass.com/fileApi/${newPath}`,
        };
        // console.log("NO order:", number_order);
        // console.log(dataReturn);
        Data.push(dataReturn);
      }
      // ส่งข้อความตอบกลับพร้อมเส้นทางไฟล์ PDF
      if (Data.length > 0) {
        res.status(200).json({ success: true, data: Data, total: Data.length });
      } else {
        res.status(200).json({ success: false, error: "No data found" });
      }

      // ปิด browser
      await browser.close();
    } catch (error) {
      // res.status(400).json({ error: error.message });
      console.error("Error executing request OrderReceipt:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  orderNoti: async (req, res) => {
    const { order_id } = req.body;
    const [rows] = await pool.query(
      `SELECT * FROM \`order\` where order_id = ?`,
      [order_id]
    );
    if (rows && rows.length === 0) {
      return res.status(404).json("Order not found");
    }
    await orderNoti(rows[0]);

    res.json({ message: "Success" });
  },
  orderErrorNoti: async (req, res) => {
    try {
      const { number_order, topic, message } = req.body;
      await orderErrorNoti(number_order, topic, message);

      res.json({ message: "Success" });
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  orderEmailNoti: async (req, res) => {
    try {
      const { order_id } = req.body;
      await orderEmailNoti(order_id);

      res.json({ message: "Success" });
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  orderTrackingNoti: async (req, res) => {
    try {
      const { order_id, tracking_no } = req.body;
      await orderTrackingNoti(order_id, tracking_no);

      res.json({ message: "Success" });
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  getTest: async (req, res) => {
    const { invoiceNo } = req.body;
    const data = await get2C2PReceipt(invoiceNo);
    res.json(data);
  },
  sendMailAndReceipt: async (req, res) => {
    try {
      const { number_order } = req.body;

      const [order_data] = await pool.query(
        "SELECT * FROM `order` WHERE number_order = ?",
        [number_order]
      );

      if (order_data && order_data.length === 0) {
        return res.status(404).json({ message: "Order not found" });
      }
      await ReceiptAPI2c2p(order_data[0].number_order, order_data[0].email);

      res.sendStatus(200);
    } catch (error) {
      console.error(error);
    }
  },
  sendMailLimonTracking: async (req, res) => {
    try {
      const { tracking_number } = req.body;
      console.log(tracking_number,"tracking_number");

      const [order_rows] = await pool.query(
        "SELECT email FROM `order` WHERE tracking_number = ?",
        [tracking_number]
      );
      
      if (order_rows.length === 0) {
        return res.status(404).send({ status: "failed", message: "ไม่พบหมายเลขติดตามพัสดุนี้ในระบบ" });
      }
      
      const customerEmail = order_rows[0].email; // ดึงอีเมลจากผลลัพธ์ฐานข้อมูล
      
      console.log(tracking_number, "tracking_number");
      console.log(customerEmail, "email"); // ใช้ customerEmail แทน
      
      let htmlContent = fs.readFileSync(
        path.join(__dirname + "/../../formmail/mail_tracking.html"),
        "utf8"
      );
      htmlContent = htmlContent.replace("{tracking_number}", tracking_number);
      // คุณอาจต้องการแทนที่ order_number ในเทมเพลตด้วย ถ้ามี
      // htmlContent = htmlContent.replace("{order_number}", orderNumber);
      
      let mailOptions = {
        from: "JAPAN ALL PASS <system@japanallpass.com>",
        to: customerEmail, // ใช้อีเมลที่ได้จากฐานข้อมูล
        subject: "แจ้งหมายเลขติดตามพัสดุ",
        html: htmlContent,
      };

      transporter.sendMail(mailOptions, async function (error, info) {
        if (error) {
          console.log(error);
          return res
            .status(500)
            .send({ status: "failed", message: error.message });
        } else {
          res.send({ tracking_number: tracking_number });
        }
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  },
  sendMailLimonAndCustomOrder: async (req, res) => {
    try {
      const { number_order } = req.body;
      const [rows] = await pool.query(`SELECT order_id FROM \`order\` WHERE number_order = ?`, [number_order]);
      if (rows && rows.length === 0) {
        return res.status(404).json({ message: 'Order not found' });
      }
      const order_id = rows[0].order_id;

      const [order_data] = await pool.query(
        "SELECT * FROM `order` WHERE number_order = ?",
        [number_order]
      );

      if (order_data && order_data.length === 0) {
        return res.status(404).json({ message: "Order not found" });
      }
      const [order_travelers] = await pool.query(
        `SELECT order_traveler.* FROM order_traveler 
        JOIN products ON 
          order_traveler.products_id = products.products_id
        WHERE order_traveler.order_id = ? AND products.source = 'customize'`,
        [order_data[0].order_id]
      );

      if (order_travelers && order_travelers.length === 0) {
        return res
          .status(404)
          .json({
            message: "There are no limon | custom orders done having tickets",
          });
      }

      const [bus_pass_limon_vouchers] = await pool.query(
        `SELECT order_traveler.path_vouher FROM order_traveler 
        JOIN products ON 
          order_traveler.products_id = products.products_id
        WHERE order_traveler.order_id = ? 
        AND products.source = 'customize' 
        AND products.product_type_id = 12
        `,
        [order_data[0].order_id]
      );

      const [tour_limon_vouchers] = await pool.query(
        `SELECT order_traveler.path_vouher FROM order_traveler 
         JOIN products ON 
           order_traveler.products_id = products.products_id
         WHERE order_traveler.order_id = ? 
         AND products.source = 'customize' 
         AND products.product_type_id = 13
         `,
        [order_data[0].order_id]
      );

      const [tour_wonder_tour_hokkaido_vouchers] = await pool.query(
        `SELECT order_traveler.path_vouher FROM order_traveler 
         JOIN products ON 
           order_traveler.products_id = products.products_id
         WHERE order_traveler.order_id = ? 
         AND products.source = 'customize' 
         AND products.product_type_id = 14
         `,
        [order_data[0].order_id]
      );

      // Helper function to send email with real PDF files
      const sendEmailWithPDFs = async (to, subject, text, tickets) => {
        try{
          const attachments = tickets
            .filter((t) => fs.existsSync(t.path_vouher))
            .map((t) => {
              return {
                filename: path.basename(t.path_vouher),
                content: fs.readFileSync(t.path_vouher),
                contentType: "application/pdf",
              };
            });
        
          await transporter.sendMail({
            from: `JAPAN ALL PASS <system@japanallpass.com>`,
            to: to,
            subject: subject,
            html: text,
            attachments,
          });

          await orderEmailNotiLimon(order_id);
        } 
        catch (error) {
          await orderErrorNoti(number_order, "แจ้งเตือน! เกิดปัญหาระบบจำหน่ายตั๋ว Limon", error)
        }
      };

      const bus_pass_limon_vouchers_text = fs
        .readFileSync(
          path.join(__dirname + "/../../formmail/custom/bus-pass-limon.html"),
          "utf8"
        )
        .replace("{invoiceNo}", order_data[0].number_order);

      const tour_limon_vouchers_text = fs
        .readFileSync(
          path.join(__dirname + "/../../formmail/custom/tour-limon.html"),
          "utf8"
        )
        .replace("{invoiceNo}", order_data[0].number_order);

      const tour_wonder_tour_hokkaido_vouchers_text = fs
        .readFileSync(
          path.join(
            __dirname + "/../../formmail/custom/tour-wonder-tour-hokkaido.html"
          ),
          "utf8"
        )
        .replace("{invoiceNo}", order_data[0].number_order);

      // Send each type if it has files
      if (bus_pass_limon_vouchers.length > 0) {
        await sendEmailWithPDFs(
          order_data[0].email,
          "Bus Pass - Limon x Japan All Pass",
          bus_pass_limon_vouchers_text,
          bus_pass_limon_vouchers
        );
      }

      if (tour_limon_vouchers.length > 0) {
        await sendEmailWithPDFs(
          order_data[0].email,
          "Tour - Limon x Japan All Pass",
          tour_limon_vouchers_text,
          tour_limon_vouchers
        );
      }

      if (tour_wonder_tour_hokkaido_vouchers.length > 0) {
        await sendEmailWithPDFs(
          order_data[0].email,
          "Tour - Wonder Tour Hokkaido x Japan All Pass",
          tour_wonder_tour_hokkaido_vouchers_text,
          tour_wonder_tour_hokkaido_vouchers
        );
      }

      return res
        .status(200)
        .json({ message: "Emails sent successfully with PDF attachments" });
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  },
  savePdfLimonCustomizeTicket: async (req, res) => {
    try {
      const travelerId = req.body.order_traveler_id;
      const filename = Date.now() + "_" + req.file.originalname;

      //ลบไฟล์เก่า
      // const [traveler] = await pool.query(
      //   `SELECT path_vouher FROM order_traveler WHERE order_traveler_id = ?`,
      //   [travelerId]
      // );
      // if (traveler && traveler.length > 0) {
      //   const oldPath = traveler[0].path_vouher;
      //   if (fs.existsSync(oldPath) && fs.lstatSync(oldPath).isFile()) {
      //     fs.unlinkSync(oldPath); // ลบไฟล์
      //   }
      // }

      const resultFolder = modDri(travelerId); // เข้ารหัสชื่อโฟลเดอร์
      const folderPath = path.resolve(
        __dirname,
        "../../fileall",
        resultFolder,
        "voucher_" + travelerId
      );

      fs.mkdirSync(folderPath, { recursive: true });

      const targetPath = path.join(folderPath, filename);
      fs.renameSync(req.file.path, targetPath);

      const pdfPath =
        "/home/vhost/nooxs/api/fileall/" +
        resultFolder +
        "/" +
        "voucher_" +
        travelerId +
        "/" +
        filename;
      // บันทึก path กลับไปยัง PHP ผ่าน response หรือ webhook
      res.json({ success: true, path: pdfPath });
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  },
  notiAmountPerDay: async (req, res) => {
    try {
      const now = new Date();
      // ปรับเวลา +7 ชั่วโมง (Bangkok = UTC+7)
      const bangkokTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
      // สร้างรูปแบบ YYYY-MM-DD
      const yyyy = bangkokTime.getUTCFullYear();
      const mm = String(bangkokTime.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(bangkokTime.getUTCDate()).padStart(2, "0");
      const dayStr = `${yyyy}-${mm}-${dd}`;

      const [rows] = await pool.query(
        `
        SELECT SUM(sum_price) AS total_sum_price
        FROM \`order\`
        WHERE status = 4
          AND DATE(created_at) = ?
      `,
        [dayStr]
      );

      const total = rows[0].total_sum_price || 0;

      res.json({
        success: true,
        total_sum_price: total,
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({
        success: false,
        message: "เกิดข้อผิดพลาดในการคำนวณยอดรวม",
      });
    }
  },
  getUpdateStatusOrder: async (req, res) => {
    await pool.query(`UPDATE \`order\` SET status = 4 WHERE status_mail = 1`);
    res.json("Success")
  },
  Genqrattraction: async (req, res) => {
    const { order_id } = req.body;
    const [rows] = await pool.query(`SELECT * FROM \`order\` WHERE order_id = ?`, [order_id]);
    if (rows && rows.length === 0) {
      return res.status(404).json({ message: 'Order not found' });
    }
    const order = rows[0];

    const [order_travelers] = await pool.query(`SELECT * FROM order_traveler WHERE order_id = ?`, [order_id]);
    if (order_travelers && order_travelers.length === 0) {
      return res.status(404).json({ message: 'Order traveler not found' });
    }

    for (const order_traveler of order_travelers) {
      console.log(order_traveler.order_traveler_id);
      const [products] = await pool.query(`SELECT * FROM products WHERE products_id = ?`, [order_traveler.products_id]);
      if (products[0].source === 'attraction') {
        console.log(555);
      // สร้าง QR code จาก order_traveler.order_traveler_id และบันทึกลง fileall
      const QRCode = require('qrcode');
      const fs = require('fs');
      const path = require('path');

      // กำหนด path สำหรับบันทึกไฟล์ QR code
      const qrDir = path.join(__dirname, '../../fileall', String(order.number_order));
      // ตรวจสอบว่ามีโฟลเดอร์หรือยัง ถ้ายังไม่มีให้สร้าง
      if (!fs.existsSync(qrDir)) {
        fs.mkdirSync(qrDir, { recursive: true });
      }
      const qrFileName = `qr_${order_traveler.order_traveler_id}.png`;
      const qrFilePath = path.join(qrDir, qrFileName);
      const path_vouher = qrFilePath;

      await pool.query(
        `UPDATE order_traveler SET path_vouher = ?, status_download = 1 WHERE order_traveler_id = ?`,
        [path_vouher , order_traveler.order_traveler_id]
      );
      console.log('QR code updated successfully');

      try {
        // สร้าง QR code และบันทึกไฟล์
        await QRCode.toFile(qrFilePath, String(order_traveler.order_traveler_id), {
          width: 300,
          height: 300,
          color: {
            dark: '#222',  // สี QR
            light: '#FFF'  // สีพื้นหลัง
          }
        });
        console.log(`QR code saved to ${qrFilePath}`);

      } catch (err) {
        console.error('Error generating QR code:', err);
      }
      }
      
    }

    return res.status(200).json({ message: 'Order found' });

  },

  sendmailInstallment: async (req, res) => {
    try {
      const body = req.body;
      console.log(body.body)
      // for(const i of body['body[]']){
        const [rows1] = await pool.query(
        `
          SELECT 
            number_order
          FROM \`order\`
          WHERE order_id = ?
        `,
          [body.body]
        );
      const number_order = rows1[0].number_order
      console.log('number_order',number_order)
      const productHtml = [];
      
      const [rows] = await pool.query(
        `
        SELECT 
          o.order_id,
          ot.order_traveler_id,
          o.firstname,
          o.lastname,
          o.email,
          ot.check_In,
          o.url_receipt_Installment_vat
        FROM \`order\` o
        jOIN order_traveler ot ON o.order_id = ot.order_id
        WHERE o.number_order = ? 
        AND (ot.Installment_payment = 1 OR ot.Installment_payment = 2)
      `,
        [number_order]
      );
      if(rows.length > 0){
        const email = rows[0].email
        // console.log('rows: ',rows)
        for(const item of rows){
          let sqlUpdate = `
          UPDATE order_traveler
          SET 
              Installment_payment = ?, 
              updated_at = NOW()
          WHERE order_traveler_id = ?`
          const values = [2, item.order_traveler_id]
          await pool.query(sqlUpdate, values)
        }
        const url_receipt_Installment_vat = await OrederReceiptInstallment(number_order)
        const Filepath = []
        if(url_receipt_Installment_vat != 0){
          Filepath.push(
            {
              filename: "invoice.pdf", // ตั้งชื่อไฟล์ที่จะแนบ
              path: path.join(__dirname, `/../../${url_receipt_Installment_vat}`), // เส้นทางไฟล์ PDF ที่ต้องการแนบ
              contentType: "application/pdf", // กำหนดประเภทไฟล์ให้เป็น PDF
            }
          )
        }
        productHtml.push(
            `<p style="font-size: 16px; margin-bottom: 4px">   ขอขอบคุณ ${rows[0] ? rows[0].firstname : ''} ${rows[0] ? rows[0].lastname : ''} ได้ทำการชำระเงินครบถ้วนสำหรับคำสั่งซื้อหมายเลข ${number_order} ของท่าน</p>
            <p style="font-size: 16px; margin-bottom: 4px">การชำระเงินของท่านได้รับการยืนยันเรียบร้อยแล้ว และคำสั่งซื้อของท่านจะได้รับการดำเนินการต่อไปในขั้นตอนถัดไป</p>`
        );

        let htmlContent = fs.readFileSync(
          path.join(__dirname + "/../../formmail/mail-hotel_installment.html"),
          "utf8"
        );
        htmlContent = htmlContent.replace("{invoiceNo}", number_order);
        htmlContent = htmlContent.replace("{productHtml}", productHtml);

        let mailOptions = {
          from: "JAPAN ALL PASS <system@japanallpass.com>",
          to: email,
          subject: "การชำระเงินครบถ้วน",
          html: htmlContent, // Use HTML content here
          attachments: Filepath
        };
        const data = {
          message: `PDF Receipt-Vat`,
          path: url_receipt_Installment_vat,
          url: `https://api.japanallpass.com/fileApi/${url_receipt_Installment_vat}`,
        }
        console.log('data: ',data)
        transporter.sendMail(mailOptions, async function (error, info) {
          if (error) {
            console.log(error);
            return res
              .status(500)
              .send({ status: "failed", message: error.message });
          } else {
            res.send({ success: true, data: data });
          }
        });
      }else{
        res.status(404).json({ error: "No data found" });
      }
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  },
  
};

module.exports = orderController;
