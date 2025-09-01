const { error, time } = require("console");
const pool = require("../../database/index");
const moment = require("moment");
const axios = require("axios");
const jwt = require("jsonwebtoken");
const { json } = require("stream/consumers");
const xml2js = require("xml2js");
const crypto = require('crypto-js');
const { product } = require("./search.controller");

const turnToThaitime = (time, date_use) => {
  // ตรวจสอบว่า date_use เป็นออบเจ็กต์ Date หรือไม่
  const datePart = (date_use instanceof Date)
    ? date_use.toISOString().split('T')[0] // แปลง Date เป็นสตริงแล้วตัดเฉพาะวันที่
    : date_use.split('T')[0]; // หากเป็นสตริงอยู่แล้วก็ใช้ได้เลย

  // รวมวันที่และเวลาเข้าด้วยกัน
  const dateTimeString = datePart + 'T' + time + 'Z';
  const date = new Date(dateTimeString);

  // แปลงเป็นเวลาประเทศไทย (UTC+7)
  const options = {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  };
  const thaiTime = new Intl.DateTimeFormat('th-TH', options).format(date);

  return thaiTime;
};

const check_flashsale = (product) => {
  if (
    !product.promotion_start_date ||
    !product.promotion_start_time ||
    !product.promotion_end_date ||
    !product.promotion_end_time
  ) {
    return false;
  }

  const currentDate = new Date();
  const startDate = new Date(product.promotion_start_date);
  const startTime = product.promotion_start_time;
  const endDate = new Date(product.promotion_end_date);
  const endTime = product.promotion_end_time;

  //แยกเป็นชั่วโมง นาที และวินาที
  const [startHours, startMinutes, startSeconds] = startTime
    .split(":")
    .map(Number);
  const [endHours, endMinutes, endSeconds] = endTime.split(":").map(Number);

  //เซ็ตเวลาที่เริ่ม และเวลาที่หมด ลงไปรวมกับวัน
  startDate.setHours(startHours, startMinutes, startSeconds);
  endDate.setHours(endHours, endMinutes, endSeconds);

  return currentDate >= startDate && currentDate <= endDate;
};

const generateOrderNumber = async () => {
  const [rows1] = await pool.query(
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

  // Extract the year, month, and day
  const year = bangkokTime.getUTCFullYear();
  const month = ("0" + (bangkokTime.getUTCMonth() + 1)).slice(-2);
  const day = ("0" + bangkokTime.getUTCDate()).slice(-2);

  // Extract the current date in the same format as the order number
  const formattedDateString = `${year}${month}${day}`;

  // Create ISO strings for createdAt and updatedAt
  const hours = ("0" + bangkokTime.getUTCHours()).slice(-2);
  const minutes = ("0" + bangkokTime.getUTCMinutes()).slice(-2);
  const seconds = ("0" + bangkokTime.getUTCSeconds()).slice(-2);
  const createdAt = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  const updatedAt = createdAt;

  if (rows1.length > 0) {
    // Get the last order's date and number
    const lastOrder = rows1[0].number_order;
    const lastOrderDate = lastOrder.slice(no.length, no.length + 8); // Extract the date part

    if (lastOrderDate === formattedDateString) {
      // If the date matches, increment the number
      let number = lastOrder.slice(-5); // Extract the last 5 digits
      let result = parseInt(number) + 1;
      let resultWithZeros = `${result}`.padStart(5, "0");
      no_job_order = no + formattedDateString + resultWithZeros;
    } else {
      // If the date doesn't match, start at 00001
      no_job_order = no + formattedDateString + "00001";
    }
  } else {
    // If there are no previous orders, start at 00001
    no_job_order = no + formattedDateString + "00001";
  }

  return no_job_order;
};

const generateOrderNumberVat = async () => {
  const [rows1] = await pool.query(
    "SELECT * FROM `order` WHERE number_order_vat IS NOT NULL ORDER BY order_id DESC"
  );

  let no_job_order;
  const no = "OIV";
  const currentDate = new Date();

  // Adjust the time to Bangkok time zone (UTC+7)
  const bangkokOffset = 7 * 60; // Bangkok is UTC+7
  const bangkokTime = new Date(
    currentDate.getTime() + bangkokOffset * 60 * 1000
  );

  // Extract the year, month, and day
  const year = bangkokTime.getUTCFullYear();
  const month = ("0" + (bangkokTime.getUTCMonth() + 1)).slice(-2);
  const day = ("0" + bangkokTime.getUTCDate()).slice(-2);

  // Extract the current date in the same format as the order number
  const formattedDateString = `${year}${month}${day}`;

  // Create ISO strings for createdAt and updatedAt
  const hours = ("0" + bangkokTime.getUTCHours()).slice(-2);
  const minutes = ("0" + bangkokTime.getUTCMinutes()).slice(-2);
  const seconds = ("0" + bangkokTime.getUTCSeconds()).slice(-2);
  const createdAt = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  const updatedAt = createdAt;

  if (rows1.length > 0) {
    // Get the last order's date and number
    const lastOrder = rows1[0].number_order_vat;
    const lastOrderDate = lastOrder.slice(no.length, no.length + 8); // Extract the date part

    if (lastOrderDate === formattedDateString) {
      // If the date matches, increment the number
      let number = lastOrder.slice(-5); // Extract the last 5 digits
      let result = parseInt(number) + 1;
      let resultWithZeros = `${result}`.padStart(5, "0");
      no_job_order = no + formattedDateString + resultWithZeros;
    } else {
      // If the date doesn't match, start at 00001
      no_job_order = no + formattedDateString + "00001";
    }
  } else {
    // If there are no previous orders, start at 00001
    no_job_order = no + formattedDateString + "00001";
  }

  return no_job_order;
};

const generateOrderNumberNoVat = async () => {
  const [rows1] = await pool.query(
    "SELECT * FROM `order` WHERE 	number_order_no_vat IS NOT NULL ORDER BY order_id DESC"
  );

  let no_job_order;
  const no = "OL";
  const currentDate = new Date();

  // Adjust the time to Bangkok time zone (UTC+7)
  const bangkokOffset = 7 * 60; // Bangkok is UTC+7
  const bangkokTime = new Date(
    currentDate.getTime() + bangkokOffset * 60 * 1000
  );

  // Extract the year, month, and day
  const year = bangkokTime.getUTCFullYear();
  const month = ("0" + (bangkokTime.getUTCMonth() + 1)).slice(-2);
  const day = ("0" + bangkokTime.getUTCDate()).slice(-2);

  // Extract the current date in the same format as the order number
  const formattedDateString = `${year}${month}${day}`;

  // Create ISO strings for createdAt and updatedAt
  const hours = ("0" + bangkokTime.getUTCHours()).slice(-2);
  const minutes = ("0" + bangkokTime.getUTCMinutes()).slice(-2);
  const seconds = ("0" + bangkokTime.getUTCSeconds()).slice(-2);
  const createdAt = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  const updatedAt = createdAt;

  if (rows1.length > 0) {
    // Get the last order's date and number
    const lastOrder = rows1[0].number_order_no_vat;
    const lastOrderDate = lastOrder.slice(no.length, no.length + 8); // Extract the date part

    if (lastOrderDate === formattedDateString) {
      // If the date matches, increment the number
      let number = lastOrder.slice(-5); // Extract the last 5 digits
      let result = parseInt(number) + 1;
      let resultWithZeros = `${result}`.padStart(5, "0");
      no_job_order = no + formattedDateString + resultWithZeros;
    } else {
      // If the date doesn't match, start at 00001
      no_job_order = no + formattedDateString + "00001";
    }
  } else {
    // If there are no previous orders, start at 00001
    no_job_order = no + formattedDateString + "00001";
  }

  return no_job_order;
};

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

const deleteBasketProduct = async (basketProductId) => {
  try {
    const basketQuery = `
      SELECT 
        bp.basket_product_id,
        bp.user_id,
        bp.product_id,
        p.product_name,
        p.id_api,
        bp.from_id,
        bp.date_use,
        bp.time,
        bp.day,
        bp.package_product_id,
        bp.trip_planner_id,
        fp.name as form_name
      FROM basket_product bp
      LEFT JOIN products p ON bp.product_id = p.products_id
      LEFT JOIN form_product fp ON bp.from_id = fp.form_product_id
      WHERE bp.basket_product_id = ?
    `;

    const [basketItems] = await pool.query(basketQuery, [basketProductId]);

    if (basketItems.length === 0) {
      return;
    }

    const sqlDeleteBasketProduct = `DELETE FROM basket_product WHERE basket_product_id = ?`;

    if (basketItems[0].package_product_id) {
      const sqlDeleteBasketProductPackage = `DELETE FROM basket_product_package WHERE basket_product_id = ?`;
      const sqlDeleteBasketOrderTravelerPackage = `DELETE FROM basket_order_traveler WHERE basket_product_type_package_id = ?`;
      const sqlDeleteBasketOrderTypePackage  = `DELETE FROM basket_product_type_package WHERE basket_product_package_id = ?`;
     const [packageRows] = await pool.query(
      `SELECT basket_product_package_id FROM basket_product_package WHERE basket_product_id = ?`,
      [basketProductId]
    );
    if(packageRows.length > 0){
         
      for(const item of packageRows){
        const [basketProductPackageType] = await pool.query(
          `SELECT basket_product_type_package_id FROM basket_product_type_package WHERE basket_product_package_id = ?`,
          [item.basket_product_package_id]
        );
        if (basketProductPackageType?.length > 0) {
          for(const item2 of basketProductPackageType){
            await pool.query(sqlDeleteBasketOrderTravelerPackage, [item2.basket_product_type_package_id]);
          }
        }
        await pool.query(sqlDeleteBasketOrderTypePackage, [item.basket_product_package_id]);
      }
     }
     
     await pool.query(sqlDeleteBasketProductPackage, [basketProductId]);
    } else {
      const sqlDeleteBasketProductType = `DELETE FROM basket_product_type WHERE basket_product_id = ?`;
      const sqlDeleteBasketOrderTraveler = `DELETE FROM basket_order_traveler WHERE basket_product_type_id = ?`;

      const [basketProductType] = await pool.query(
        `SELECT basket_product_type_id FROM basket_product_type WHERE basket_product_id = ?`,
        [basketProductId]
      );

      await pool.query(sqlDeleteBasketProduct, [basketProductId]);
      await pool.query(sqlDeleteBasketProductType, [basketProductId]);

      if (basketProductType?.length > 0) {
        for (const value of basketProductType) {
          await pool.query(sqlDeleteBasketOrderTraveler, [value.basket_product_type_id]);
        }
      }
    }
  } catch (error) {
    console.error('Error in deleteBasketProduct:', error);
    throw error;
  }
};
 
const convertToThaiTimeZone = (timeString) => {
  // Split the time into components
  const [hours, minutes, seconds] = timeString.split(":").map(Number);

  // Create a Date object for today at the specified time in UTC
  const utcDate = new Date(Date.UTC(1970, 0, 1, hours, minutes, seconds));

  // Convert to Thai time zone (UTC+7) using Intl.DateTimeFormat
  const thaiTime = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    // second: '2-digit',
    hour12: false,
  }).format(utcDate);

  return thaiTime;
};
 

const salt1 = 'congaree';
const salt2 = 'veltra';
const apiKey = '6px4pashWXoPjFm4wXrX0EINmy0H9seDmiuAzWgeqAHQeO3T6HrRbYeCvSxl6Y_FD_pkpqQRK68jQevMfGtN3HFTRYkl8RNziJqY3CdusIcn53iSZYhyDktDz96tWLGw';
const apiKeytest = 'TcpFLiMmCI876eBr6QngOROmHOQ9-R7bJ2xwiN25oSSk_AAKaspO8tdOUo07EJoV5qBILCxQVzPva2WWgDGHlZOGWHJavl4y8YloAouHGZpkhhwC0KD0GuihUU1guu13'
const endpoint = 'api.linktivity.io';
const endpointtest = 'test-api.linktivity.io'
const getSignature = (endpoint, path, apiKey, timestamp) => {
  const k1 = crypto.HmacSHA256(timestamp, salt1 + apiKey);
  const k2 = crypto.HmacSHA256(endpoint, k1);
  const k3 = crypto.HmacSHA256(path, k2);
  const k = crypto.HmacSHA256(salt2, k3);
  return crypto.enc.Base64.stringify(k).replace(/\+/g, "-").replace(/\//g, "_");
}
const checkJTRAvailability = async (item) => {
  const url = `http://overseas.jtrchina.com/api/price.jsp?custId=6697211&apikey=180378FDA253AFD140D2C8B92AA7BE59&productNo=${item.id_api}&travelDate=${item.day}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
  const xmlData = await response.text();
  const result = await new Promise((resolve, reject) => {
    xml2js.parseString(xmlData, { explicitArray: false }, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });

  const priceData = result.result?.prices?.price || [];
  const availability = priceData.find(
    (price) => price.date === item.day && price.remainNum > 0
  );
  return { available: !!availability };
};

// Function ตรวจสอบ Linktivity Availability
const checkLinktivityAvailability = async (item, plans) => {

  if (!Array.isArray(plans) || plans.length === 0) {
    return { available: false };
  }

  try {
    const timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
    const path = `/v1/get-availabilities-calendar`;
    const signature = getSignature(endpoint, path, apiKey, timestamp);

    const dateUse = moment(item.date_use).format("YYYY-MM-DD");
    const nextDate = moment(dateUse).add(1, "day").format("YYYY-MM-DD");

    const data = {
      language_code: "EN",
      activity_id: item.id_api,
      target_date_from: dateUse,
      target_date_to: nextDate,
    };

    const response = await axios.post(
      "https://api.linktivity.io/v1/get-availabilities-calendar",
      data,
      {
        headers: {
          "grpc-metadata-timestamp": timestamp,
          "grpc-metadata-signature-key": signature,
          "Content-Type": "application/json",
          "grpc-metadata-ota-id": "JAP",
          "grpc-metadata-group-id": "411",
          "grpc-metadata-api-key-id": "gUN8oWQXiQ1A10qZ",
        },
      }
    );

    if (!response.data.plans || !Array.isArray(response.data.plans)) {
      console.warn("Unexpected API response for item:", item.product_id, response.data);
      return { available: false };
    }
    // finalResult.some((value) =>
    //           value.start_times.some(
    //             (x) =>
    //               x.time === convertToThaiTimeZone(item.time) &&
    //               x.target_dates[0].allotment_quantity > 0
    //           )
    //         );
    const available = response.data.plans.some((value) =>
      value.start_times.some((timeSlot) => {
        const hasStock = timeSlot.target_dates.some((date) => {
          return date.allotment_quantity > 0;
        });
        const matchesTime = timeSlot.time === convertToThaiTimeZone(item.time);

        return hasStock && matchesTime;
      })
    );


    return { available };
  } catch (error) {
    console.error("Error in Linktivity API for item:", item.product_id, error);
    return { available: false };
  }
};

const deleteBasketForPackage = async (basket_product_id)=>{

  const [check_package] = await pool.query(`
    SELECT package_product_id FROM basket_product WHERE basket_product_id = ?
 `, [basket_product_id]);
  if (check_package && check_package.length > 0 && check_package[0].package_product_id) {
    // Delete basket_product_package AND basket_product_type_package
    const [data_product_package] = await pool.query(
      `SELECT basket_product_package_id  FROM basket_product_package WHERE basket_product_id = ?`,
      [basket_product_id]
    );
    // Delete basket_product_package
    await pool.query(
      `DELETE FROM basket_product_package WHERE basket_product_id = ?`,
      [basket_product_id]
    );
    // Delete basket_product_type_product_package
    if (data_product_package && data_product_package.length > 0) {
      for (const item1 of data_product_package) {
        // Query all basket_product_type_package at once for a specific basket_product_package_id
        const basket_basket_product_type_package = await pool.query(`
          SELECT * FROM basket_product_type_package WHERE basket_product_package_id = ?`, 
          [item1.basket_product_package_id]
        );
    
        if (basket_basket_product_type_package && basket_basket_product_type_package.length > 0) {
          // Create an array to store all basket_product_type_package_id that need to be deleted
          const basketProductTypePackageIds = basket_basket_product_type_package.map(item2 => item2.basket_product_type_package_id);
    
          // Query for basket_order_traveler for all basket_product_type_package_id in one go
          const resultbasket_order_traveler = await pool.query(`
            SELECT * FROM basket_order_traveler WHERE basket_product_type_package_id IN (?)`, 
            [basketProductTypePackageIds]
          );
    
          // Delete all basket_order_traveler entries
          if (resultbasket_order_traveler && resultbasket_order_traveler.length > 0) {
            await pool.query(`
              DELETE FROM basket_order_traveler WHERE basket_product_type_package_id IN (?)`, 
              [basketProductTypePackageIds]
            );
          }
    
          // Delete all basket_product_type_package entries
          await pool.query(`
            DELETE FROM basket_product_type_package WHERE basket_product_package_id = ?`, 
            [item1.basket_product_package_id]
          );
        }
      }
    }
    await pool.query(
      `DELETE FROM basket_product WHERE basket_product_id = ?`,
      [basket_product_id]
    );
  }

}
const basketController = {
  // Checktest: async (req,res) => {
   
  //   try{
  //     const {product_no,date} = req.body ;
  //     const response = await fetch(`https://api.japanallpass.com/api/products/jtr_price_date`,{
  //       method:"POST",
  //       headers:{"Content-Type": "application/json"},
  //       body:JSON.stringify({ 
  //         product_no: product_no , 
  //         date: date 
  //         } )
  //     })
  
  //     // if(!response.ok){
  //     //   throw new Error('ผิดพลาด')
  //     // }
  
  //     const result = await response.json()
  //     res.status(200).json(result)
  //   } catch(error) {
  //     console.error("Internal server error:", error);
  //       res.status(500).json({ error: "Internal server error" });
  //   }
    
  //   },
  // ตระกร้ายังไม่ได้ดึงรูปภาพของสินค้า hokuto
  BasketGet: async (req, res) => {
    try {
      const { user_id } = req.query;
      let data = [];
      let daysSet = new Set();
      let isChanged  = false ;

      let sql = `
      SELECT 
        basket_product.basket_product_id,
        basket_product.user_id,
        basket_product.product_id,
        products.product_params,
        products.product_name,
        products.id_api,
        products.source,
        products.status_vat,
        products.status_confirm,
        products.status,
        products.status_combo,
        basket_product.from_id,
        basket_product.date_use,
        basket_product.time,
        basket_product.day,
        basket_product.hotel_check_in,
        basket_product.hotel_check_out,
        form_product.form_product_id,
        form_product.name AS form_name,
        form_product.type1,
        form_product.type2,
        form_product.type3,
        form_product.type4,
        form_product.type5,
        form_product.type6,
        form_product.type7,
        form_product.type8,
        basket_product.status_check_can_be_booking,
        basket_product.package_product_id,
        basket_product.trip_planner_id,
        basket_product.created_at,
        basket_product.updated_at,
        basket_product.guest_number,
        (
          SELECT 
            COALESCE(
              MAX(CASE WHEN pp.promotion_type = 'buy1get1' THEN 'buy1get1' END),
              MIN(NULLIF(pp.promotion_type, 'none')),
              NULLIF(basket_product.promotion_type, 'none'),
              'none'
            )
          FROM basket_product_type pp
          WHERE pp.basket_product_id = basket_product.basket_product_id
        ) AS final_promotion,
        (
          SELECT 
            CASE
              WHEN COUNT(*) > 0 AND SUM(pp.promotion_type != 'none') > 0 THEN 'plan'
              WHEN basket_product.promotion_type != 'none' THEN 'product'
              ELSE 'none'
            END
          FROM basket_product_type pp
          WHERE pp.basket_product_id = basket_product.basket_product_id
        ) AS promotion_source
      FROM basket_product
      LEFT JOIN products ON basket_product.product_id = products.products_id
      LEFT JOIN form_product ON basket_product.from_id = form_product.form_product_id
      WHERE basket_product.user_id = ?
      `;

      // const [rows11] = await pool.query(
      //   `SELECT 
      //     p.basket_product_id AS basket_product_id,
      //     COALESCE(
      //         NULLIF(pp.promotion_type, 'none'),  
      //         NULLIF(p.promotion_type, 'none'),
      //         'none'
      //     ) AS final_promotion,
      //     CASE
      //         WHEN pp.promotion_type != 'none' THEN 'plan'
      //         WHEN pp.promotion_type = 'none' AND p.promotion_type != 'none' THEN 'product'
      //         ELSE 'none'
      //     END AS promotion_source
      //   FROM basket_product p
      //   LEFT JOIN basket_product_type pp ON p.basket_product_id = pp.	basket_product_id
      //   WHERE p.basket_product_id = ?
      //   GROUP BY p.basket_product_id`,
      //   [item.basket_product_id]
      // );
      let [row] = await pool.query(sql, [user_id]);

      for (const item of row) {
        //In case the product is trip planner


        if (item.package_product_id) {
          // package_product
          const [package_detail] = await pool.query(`SELECT package_product_id,
           name,package_product_params,final_discount  FROM package_product WHERE package_product_id = ? 
           AND status = 1 AND status_confirm = 1`, [item.package_product_id])
          let sql_products_package = `
                SELECT 
              basket_product_package.basket_product_package_id,
              basket_product_package.product_id,
              products.product_params,
              products.product_name,
              products.id_api,
              products.source ,
              products.status_vat,
              products.status_confirm ,
              products.status ,
              basket_product_package.form_id ,
              basket_product_package.date_use,
              basket_product_package.time,
              basket_product_package.day,
              basket_product_package.package_product_id,
              basket_product_package.created_at,
              basket_product_package.updated_at
          FROM basket_product_package
          INNER JOIN products ON basket_product_package.product_id = products.products_id
          INNER JOIN form_product ON basket_product_package.form_id = form_product.form_product_id
          WHERE basket_product_package.basket_product_id = ? AND 	basket_product_package.package_product_id = ?;
        `
      
          const [row_products_package] = await pool.query(sql_products_package, [item.basket_product_id,item.package_product_id])
          if( package_detail.length === 0){
            await  deleteBasketForPackage(item.basket_product_id)
            isChanged = true
            continue
            }
          if(row_products_package && row_products_package.length > 0 ){
            for (const basket_product_package of row_products_package) {
              const [searchForm] = await pool.query(`SELECT  
                form_product_id,
                form_product.name as form_name,
                form_product.type1,
                form_product.type2,
                form_product.type3,
                form_product.type4,
                form_product.type5,
                form_product.type6,
                form_product. type7,
                form_product.type8 FROM form_product WHERE  form_product_id = ? `, [basket_product_package.form_id])
              const [basket_product_type_package] = await pool.query(`
                SELECT 
                basket_product_type_package.basket_product_type_package_id,
                basket_product_type_package.type_product_id,
                type_product.name,
                products_plans.name AS sub_type_name,
                sub_type_product_summary.max_age,
                sub_type_product_summary.min_age,
                basket_product_type_package.product_plan_id,
                products_plans.day,
                basket_product_type_package.count,
                basket_product_type_package.day_use,
                basket_product_type_package.time_use,
                basket_product_type_package.created_at,
                basket_product_type_package.updated_at,
                products.promotion_start_date,
                products.promotion_end_date,
                products.promotion_start_time,
                products.promotion_end_time,
                products.status_confirm ,
                products.status ,
                products_plans.initial_price,
                products_plans.price,
                products_plans.flash_sale_price,
                vc_packages.name AS vacay_name
              FROM basket_product_type_package
              LEFT JOIN type_product ON basket_product_type_package.type_product_id = type_product.type_product_id
              LEFT JOIN (
              SELECT type_product_id, MAX(max_age) AS max_age, MIN(min_age) AS min_age
              FROM sub_type_product
              GROUP BY type_product_id
            ) sub_type_product_summary ON basket_product_type_package.type_product_id = sub_type_product_summary.type_product_id
              LEFT JOIN products_plans ON basket_product_type_package.product_plan_id = products_plans.products_plans_id
              LEFT JOIN products ON products_plans.products_id = products.products_id 
              LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
              WHERE basket_product_type_package.basket_product_package_id = ?;
            `, [basket_product_package.basket_product_package_id]);
                
              let planData = await Promise.all(
                basket_product_type_package.map(async (plan) => {
                  const [list_products_to_package] = await pool.query(`SELECT * FROM package_product_list 
                WHERE package_product_id = ? AND 
                  products_id = ? AND products_plans_id = ?`, [
                    item.package_product_id, basket_product_package.product_id, plan.product_plan_id
                  ])
                  // daysSet.add(plan.day);
                  daysSet.add(`${plan.product_id}_${plan.day}`);
                  if(list_products_to_package&&list_products_to_package.length>0){
                    return {
                      basket_product_type_package_id: plan.basket_product_type_package_id,
                      type_product_id: plan.type_product_id,
                      name: plan.name,
                      vacay_name: plan.vacay_name,
                      sub_type_name: plan.sub_type_name,
                      max_age:plan.max_age || 0,
                      min_age:plan.min_age || 0,
                      product_plan_id: plan.product_plan_id,
                      day: plan.day,
                      count: plan.count,
                      price: list_products_to_package[0].initial_price,
                      discount: list_products_to_package[0].discount > 0 ? list_products_to_package[0].discount :
                        list_products_to_package[0].discount_baht,
                      discount_baht: list_products_to_package[0].discount_baht,
                      day_use: plan.day_use,
                      form_id: item.form_id,
                      form_name: item.form_name,
                      status_vat: item.status_vat,
                      created_at: plan.created_at,
                      updated_at: plan.updated_at,
                    };
                  }
                  else {
                     await  deleteBasketForPackage(item.basket_product_id)
                     isChanged = true
                    
                  }
                 
                })
              );
  
              if (basket_product_package.source === 'airalo') {
                const [result] = await pool.query("SELECT * FROM arl_operators   WHERE id = ?", [basket_product_package.id_api]);
  
                if (result.length > 0) {
  
                  basket_product_package.url_img = result[0].image;
                } else {
                  basket_product_package.url_img = null
                }
              } else {
                const [result] = await pool.query("SELECT * FROM product_cover_img   WHERE products_id = ? AND status_home = 1", [basket_product_package.product_id]);
  
  
                if (result.length > 0) {
                  basket_product_package.url_img = result[0].url_img;
                } else {
                  basket_product_package.url_img = null
                }
              }
              basket_product_package.basket_product_type_package = planData;
              basket_product_package.form_name = searchForm[0].form_name;
              basket_product_package.form_product_id = searchForm[0].form_product_id;
              basket_product_package.productForm = searchForm[0];
            }
          }  else{
              await  deleteBasketForPackage(item.basket_product_id)
              isChanged = true
              continue
            }
      
          data.push({
            basket_product_id: item.basket_product_id,
            user_id: item.user_id,
            product_id: item.product_id,
            product_params: item.product_params,
            product_name: item.product_name,
            id_api: item.id_api,
            vacay_name: item.vacay_name,
            from_id: item.from_id,
            form_name: item.form_name,
            day: item.day,
            date_use: item.date_use,
            time: item.time,
            status_check_can_be_booking: item.status_check_can_be_booking,
            package_product_id: item.package_product_id,
            // trip_planner_id: item.trip_planner_id,
            package_detail: package_detail,
            created_at: item.created_at,
            updated_at: item.updated_at,
            url_img: item.url_img,
            source: item.source,
            status_vat: item.status_vat,
            status_confirm: item.status_confirm,
            status: item.status,
            guest_number: item.guest_number,
            promotion_source: item.promotion_source,
            final_promotion: item.final_promotion,
            basket_product_package: row_products_package,
          });
          // res.status(200).json({massage:"success",value:row_products_package })
        } else {
          let sql2 = ``
          if(item.source ==="customize"|| item.source ==="attraction"){
            sql2 = `
            SELECT 
              basket_product_type.basket_product_type_id,
              basket_product_type.type_product_id,
              products_plans.name AS sub_type_name,
              basket_product_type.product_plan_id,
              products_plans.day,
              basket_product_type.list_package_product_id,
              basket_product_type.count,
              basket_product_type.day_use,
              basket_product_type.time_use,
              basket_product_type.created_at,
              basket_product_type.updated_at,
              basket_product_type.payment_status,
              products.promotion_start_date,
              products.promotion_end_date,
              products.promotion_start_time,
              products.status_confirm ,
              products.status ,
              products.promotion_end_time,
              products_plans.initial_price,
              products_plans.price,
              products_plans.flash_sale_price,
              products_plans.promotion_type,
              vc_packages.name AS vacay_name
            FROM basket_product_type

            INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
            INNER JOIN products ON products_plans.products_id = products.products_id 
            LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
            WHERE basket_product_type.basket_product_id = ?;
          `;
          }
          else if(item.source === 'hotel_hokuto'){
            sql2 = `
            SELECT 
              basket_product_type.basket_product_type_id,
              basket_product_type.type_product_id,
              products_plans.name AS sub_type_name,
              basket_product_type.product_plan_id,
              products_plans.day,
              basket_product_type.list_package_product_id,
              basket_product_type.count,
              basket_product_type.day_use,
              basket_product_type.time_use,
              basket_product_type.created_at,
              basket_product_type.updated_at,
              basket_product_type.payment_status,
              products.promotion_start_date,
              products.promotion_end_date,
              products.promotion_start_time,
              products.status_confirm ,
              products.status ,
              products.promotion_end_time,
              products_plans.initial_price,
              products_plans.price,
              products_plans.flash_sale_price,
              products_plans.promotion_type,
              hotel_plans.number_guests,
              vc_packages.name AS vacay_name
            FROM basket_product_type
            INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
            INNER JOIN products ON products_plans.products_id = products.products_id 
            INNER JOIN hotel_plans ON products_plans.hotels_plans_id = hotel_plans.id
            LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
            WHERE basket_product_type.basket_product_id = ?;
          `;
          }
          else{
           sql2 = `
                SELECT 
                  basket_product_type.basket_product_type_id,
                  basket_product_type.type_product_id,
                  type_product.name,
                  products_plans.name AS sub_type_name,
                  basket_product_type.product_plan_id,
                  products_plans.day,
                  basket_product_type.list_package_product_id,
                  basket_product_type.count,
                  basket_product_type.day_use,
                  basket_product_type.time_use,
                  basket_product_type.payment_status,
                  basket_product_type.created_at,
                  basket_product_type.updated_at,
                  basket_product_type.payment_status,
                  products.promotion_start_date,
                  products.promotion_end_date,
                  products.promotion_start_time,
                  products.status_confirm ,
                  products.status ,
                  products.promotion_end_time,
                  products_plans.initial_price,
                  products_plans.price,
                  products_plans.flash_sale_price,
                  products_plans.promotion_type,
                  sub_type_product_summary.max_age,
                  sub_type_product_summary.min_age,
                  vc_packages.name AS vacay_name
                FROM basket_product_type
                INNER JOIN type_product ON basket_product_type.type_product_id = type_product.type_product_id
                INNER JOIN (
                 SELECT type_product_id, MAX(max_age) AS max_age, MIN(min_age) AS min_age
                 FROM sub_type_product
                 GROUP BY type_product_id
                ) sub_type_product_summary ON basket_product_type.type_product_id = sub_type_product_summary.type_product_id
                INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                INNER JOIN products ON products_plans.products_id = products.products_id 
                LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                WHERE basket_product_type.basket_product_id = ?;
              `;
          }
          let  sqlForComboList = `SELECT * FROM products_group_combo_list WHERE  products_id = ? `

          const [searchForCombolist] = await pool.query(sqlForComboList,[item.product_id])
  
          if(searchForCombolist&&searchForCombolist.length>0){
              const sqlForCombo = `SELECT products_id,status_confirm,status FROM products WHERE products_id = ? `
              const [searchForCombo] = await pool.query(sqlForCombo,[searchForCombolist[0].list_products_id])
            if(searchForCombo&&searchForCombo.length>0){
                if(searchForCombo[0].status === 1 && 	searchForCombo[0].status_confirm === 1){
                  const [row2] = await pool.query(sql2, [item.basket_product_id]);
                  if (item.source === 'airalo') {
                    const [result] = await pool.query("SELECT * FROM arl_operators   WHERE id = ?", [item.id_api]);
                    if (result.length > 0) {
                      item.url_img = result[0].image;
                    } else {
                      item.url_img = null
                    }
                  } else {
                    const [result] = await pool.query("SELECT * FROM product_cover_img   WHERE products_id = ? AND status_home = 1", [item.product_id]);
                    if (result.length > 0) {
                      item.url_img = result[0].url_img;
                    } else {
                      const [result_none_status_home] = await pool.query("SELECT * FROM product_cover_img   WHERE products_id = ?", [item.product_id]);
                      if (result_none_status_home && result_none_status_home.length > 0) {
                        item.url_img = result_none_status_home[0].url_img;
                      } else {
                        item.url_img = null
                      }
                    }
                  }
         
        
                  let planData = await Promise.all(
                    row2.map(async (plan) => {
                      const sqlForAttraction = `SELECT * FROM attraction_list WHERE products_plans_id = ?`;
                      const [searchForAttraction] = await pool.query(sqlForAttraction,[plan.product_plan_id]);
                      if(searchForAttraction&&searchForAttraction.length>0){
                        plan.attraction_list = searchForAttraction;
                      }
                      const promotionStartDate = moment(plan.promotion_start_date).format(
                        "YYYY-MM-DD"
                      );
                      const promotionStartTime = plan.promotion_start_time;
        
                      const promotionEndDate = moment(plan.promotion_end_date).format(
                        "YYYY-MM-DD"
                      );
                      const promotionEndTime = plan.promotion_end_time;
        
                      if (promotionStartDate && promotionStartTime) {
                        const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                        plan.promotion_start_datetime = moment(
                          startDateTime,
                          moment.ISO_8601
                        ).format("YYYY-MM-DDTHH:mm:ss");
                      } else {
                        plan.promotion_start_datetime = null;
                      }
        
                      if (promotionEndDate && promotionEndTime) {
                        const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                        plan.promotion_end_datetime = moment(
                          endDateTime,
                          moment.ISO_8601
                        ).format("YYYY-MM-DDTHH:mm:ss");
                      } else {
                        plan.promotion_end_datetime = null;
                      }
        
                      const now = moment();
                      let diffDay = moment(new Date()).diff(
                        moment(plan.updated_at),
                        "days"
                      );
                      let isPromotionPeriod =
                        plan.promotion_start_datetime &&
                        plan.promotion_end_datetime &&
                        now.isBetween(
                          plan.promotion_start_datetime,
                          plan.promotion_end_datetime
                        );
        
                      if (isPromotionPeriod && plan.flash_sale_price > 0) {
                        if(plan.payment_status === 'full'){
                          plan.product_price = plan.flash_sale_price;
                          plan.original_price = plan.flash_sale_price;
                        }else if(plan.payment_status === 'deposit'){
                          // plan.product_price = plan.flash_sale_price*0.5;
                          plan.product_price = 1000;
                          plan.original_price = plan.flash_sale_price;
                        }

                      } else {
                        if (plan.price === "0.00" || plan.price === "0" || diffDay > 7) {
                          if(plan.payment_status === 'full'){
                            plan.product_price = plan.initial_price;
                            plan.original_price = plan.initial_price;
                          }else if(plan.payment_status === 'deposit'){
                            // plan.product_price = plan.initial_price*0.5;
                            plan.product_price = 1000;
                            plan.original_price = plan.initial_price;
                          }
                        } else {
                          if(plan.payment_status === 'full'){
                            plan.product_price = plan.price;
                            plan.original_price = plan.price;
                          }else if(plan.payment_status === 'deposit'){
                            // plan.product_price = plan.price*0.5;
                            plan.product_price = 1000;
                            plan.original_price = plan.price;
                          }
                        }
                      }
        
                      // daysSet.add(plan.day);
                      daysSet.add(`${plan.product_id}_${plan.day}`);
         
                      return {
                        basket_product_type_id: plan.basket_product_type_id,
                        type_product_id: plan.type_product_id,
                        name: plan.name,
                        vacay_name: plan.vacay_name,
                        sub_type_name: plan.sub_type_name,
                        max_age:plan.max_age || 0,
                        min_age:plan.min_age || 0,
                        product_plan_id: plan.product_plan_id,
                        day: plan.day,
                        list_package_product_id: plan.list_package_product_id,
                        count: plan.count,
                        payment_status: plan.payment_status,
                        promotion_type: plan.promotion_type,
                        basket_attraction_list: plan.attraction_list,
                        price: parseFloat(plan.product_price).toFixed(2),
                        original_price: parseFloat(plan.original_price).toFixed(2),
                        day_use: plan.day_use,
                        from_id: item.from_id,
                        form_name: item.form_name,
                        status_vat: item.status_vat,
                        created_at: plan.created_at,
                        updated_at: plan.updated_at,
                      };
                    })
                  );

                  data.push({
                    basket_product_id: item.basket_product_id,
                    user_id: item.user_id,
                    product_id: item.product_id,
                    product_params: item.product_params,
                    product_name: item.product_name,
                    id_api: item.id_api,
                    vacay_name: item.vacay_name,
                    from_id: item.from_id,
                    form_name: item.form_name,
                    productForm: { type1: item.type1, type2: item.type2, type3: item.type3, type4: item.type4, type5: item.type5, type6: item.type6, type7: item.type7, type8: item.type8 },
                    day: item.day,
                    date_use: item.date_use,
                    time: item.time,
                    status_check_can_be_booking: item.status_check_can_be_booking,
                    package_product_id: item.package_product_id,
                    trip_planner_id: item.trip_planner_id,
                    created_at: item.created_at,
                    updated_at: item.updated_at,
                    url_img: item.url_img,
                    source: item.source,
                    status_vat: item.status_vat,
                    status_confirm: item.status_confirm,
                    status: item.status,
                    guest_number: item.guest_number,
                    promotion_source: item.promotion_source,
                    final_promotion: item.final_promotion,
                    basket_product_type: planData,
                  });
                }else{
                  await deleteBasketProduct(item.basket_product_id);
                  continue ;
                }
              }else{
                await deleteBasketProduct(item.basket_product_id);
                isChanged = true ; 

                continue ;
              }
        
          }
          else{
           if(item.status === 1 && item.status_confirm === 1){
            const [row2] = await pool.query(sql2, [item.basket_product_id]);
        
            if (item.source === 'airalo') {
              const [result] = await pool.query("SELECT * FROM arl_operators   WHERE id = ?", [item.id_api]);
              if (result.length > 0) {
                item.url_img = result[0].image;
              } else {
                item.url_img = null
              }
            } else {
              const [result] = await pool.query("SELECT * FROM product_cover_img   WHERE products_id = ? AND status_home = 1", [item.product_id]);
              if (result.length > 0) {
                item.url_img = result[0].url_img;
              } else {
                const [result_none_status_home] = await pool.query("SELECT * FROM product_cover_img   WHERE products_id = ?", [item.product_id]);
                if (result_none_status_home && result_none_status_home.length > 0) {
                  item.url_img = result_none_status_home[0].url_img;
                } else {
                  item.url_img = null
                }
              }
            }
  
  
            let planData = await Promise.all(
              row2.map(async (plan) => {
                const sqlForAttraction = `SELECT * FROM attraction_list WHERE products_plans_id = ?`;
                const [searchForAttraction] = await pool.query(sqlForAttraction,[plan.product_plan_id]);
                if(searchForAttraction&&searchForAttraction.length>0){
                  plan.attraction_list = searchForAttraction;
                }
                const promotionStartDate = moment(plan.promotion_start_date).format(
                  "YYYY-MM-DD"
                );
                const promotionStartTime = plan.promotion_start_time;
  
                const promotionEndDate = moment(plan.promotion_end_date).format(
                  "YYYY-MM-DD"
                );
                const promotionEndTime = plan.promotion_end_time;
  
                if (promotionStartDate && promotionStartTime) {
                  const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                  plan.promotion_start_datetime = moment(
                    startDateTime,
                    moment.ISO_8601
                  ).format("YYYY-MM-DDTHH:mm:ss");
                } else {
                  plan.promotion_start_datetime = null;
                }
  
                if (promotionEndDate && promotionEndTime) {
                  const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                  plan.promotion_end_datetime = moment(
                    endDateTime,
                    moment.ISO_8601
                  ).format("YYYY-MM-DDTHH:mm:ss");
                } else {
                  plan.promotion_end_datetime = null;
                }
  
                const now = moment();
                let diffDay = moment(new Date()).diff(
                  moment(plan.updated_at),
                  "days"
                );
                let isPromotionPeriod =
                  plan.promotion_start_datetime &&
                  plan.promotion_end_datetime &&
                  now.isBetween(
                    plan.promotion_start_datetime,
                    plan.promotion_end_datetime
                  );
  
                if (isPromotionPeriod && plan.flash_sale_price > 0) {
                  if(plan.payment_status === 'full'){
                    plan.product_price = plan.flash_sale_price;
                    plan.original_price = plan.flash_sale_price;
                  }else if(plan.payment_status === 'deposit'){
                    // plan.product_price = plan.flash_sale_price*0.5;
                    plan.product_price = 1000;
                    plan.original_price = plan.flash_sale_price;
                  }
                } else {
                  if (plan.price === "0.00" || plan.price === "0" || diffDay > 7) {
                    if(plan.payment_status === 'full'){
                      plan.product_price = plan.initial_price;
                      plan.original_price = plan.initial_price;
                    }else if(plan.payment_status === 'deposit'){
                      // plan.product_price = plan.initial_price*0.5;
                      plan.product_price = 1000;
                      plan.original_price = plan.initial_price;
                    }
                  } else {
                    if(item.source === 'attraction'){
                      plan.product_price = plan.price;
                      plan.original_price = plan.initial_price;
                    }else{
                    if(plan.payment_status === 'full'){
                      plan.product_price = plan.price;
                      plan.original_price = plan.price;
                    }else if(plan.payment_status === 'deposit'){
                      // plan.product_price = plan.price*0.5;
                      plan.product_price = 1000;
                      plan.original_price = plan.price;
                    }
                  }
                  }
                }
  
                // daysSet.add(plan.day);
                daysSet.add(`${plan.product_id}_${plan.day}`);
  
                return {
                  basket_product_type_id: plan.basket_product_type_id,
                  type_product_id: plan.type_product_id,
                  name: plan.name,
                  vacay_name: plan.vacay_name,
                  sub_type_name: plan.sub_type_name,
                  max_age:plan.max_age || 0,
                  min_age:plan.min_age || 0,
                  product_plan_id: plan.product_plan_id,
                  day: plan.day,
                  list_package_product_id: plan.list_package_product_id,
                  count: plan.count,
                  basket_attraction_list: plan.attraction_list,
                  price: parseFloat(plan.product_price).toFixed(2),
                  original_price: parseFloat(plan.original_price).toFixed(2),
                  day_use: plan.day_use,
                  from_id: item.from_id,
                  form_name: item.form_name,
                  number_guests: plan.number_guests,
                  payment_status: plan.payment_status,
                  promotion_type: plan.promotion_type,
                  status_vat: item.status_vat,
                  created_at: plan.created_at,
                  updated_at: plan.updated_at,
                };
              })
            );

            data.push({
              basket_product_id: item.basket_product_id,
              user_id: item.user_id,
              product_id: item.product_id,
              product_params: item.product_params,
              product_name: item.product_name,
              id_api: item.id_api,
              vacay_name: item.vacay_name,
              from_id: item.from_id,
              form_name: item.form_name,
              productForm: { type1: item.type1, type2: item.type2, type3: item.type3, type4: item.type4, type5: item.type5, type6: item.type6, type7: item.type7, type8: item.type8 },
              day: item.day,
              date_use: item.date_use,
              time: item.time,
              status_check_can_be_booking: item.status_check_can_be_booking,
              package_product_id: item.package_product_id,
              trip_planner_id: item.trip_planner_id,
              created_at: item.created_at,
              updated_at: item.updated_at,
              url_img: item.url_img,
              source: item.source,
              status_vat: item.status_vat,
              status_confirm: item.status_confirm,
              status: item.status,
              hotel_check_in: item.hotel_check_in,
              hotel_check_out: item.hotel_check_out,
              guest_number: item.guest_number,
              promotion_source: item.promotion_source,
              final_promotion: item.final_promotion,
              basket_product_type: planData,
            });
          }else{
            await deleteBasketProduct(item.basket_product_id);
            continue ;
          }

          }


        }
      }

      if (data.length === 0) {
        res.status(404).json({ error: "No data found", success: false,isChanged,  data:data||[] ,  total: (data && data.length) || 0});
      } else {
        res.status(200).json({
          success: true,
          message: "successfully",
          data: data,
          total: data.length,
          isChanged 
        });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  CheckStockProducts: async (req, res) => {
    try {
      const { user_id } = req.query;

      // Validate user_id
      if (!user_id) {
        return res.status(400).json({ error: "Missing or invalid user_id" });
      }

      // Query basket items
      const basketQuery = `
        SELECT 
          bp.basket_product_id,
          bp.user_id,
          bp.product_id,
          p.product_name,
          p.id_api,
          bp.from_id,
          bp.date_use,
          bp.time,
          bp.day,
          bp.package_product_id,
          bp.trip_planner_id,
          bp.hotel_check_in,
          bp.hotel_check_out,
          bp.guest_number,
          fp.name as form_name
        FROM basket_product bp
        LEFT JOIN products p ON bp.product_id = p.products_id
        LEFT JOIN form_product fp ON bp.from_id = fp.form_product_id
        WHERE bp.user_id = ?
      `;

      const [basketItems] = await pool.query(basketQuery, [user_id]).catch((err) => {
        throw new Error("Database query error");
      });
      if (!basketItems || basketItems.length === 0) {
        return res.json("No items in cart");
      }


      // Get product IDs
      const productIds = basketItems.map((item) => item.product_id);
      // const package_productIds = basketItems.map((item) => item.package_product_id);
      //ต่อ
      // if(package_productIds&&package_productIds.length>0){
      //   const packagePlan = await pool.query()
      // }
      // Query product plans
      const productPlansQuery = `
        SELECT products_plans_id, products_id 
        FROM products_plans 
        WHERE products_id IN (?) AND deleted_at IS NULL
      `;
      const [productPlans] = await pool.query(productPlansQuery, [productIds]).catch((err) => {
        console.error("Error fetching product plans:", err);
        throw new Error("Database query error");
      });

      const productPlansMap = productPlans.reduce((acc, item) => {
        if (!acc[item.products_id]) acc[item.products_id] = [];
        acc[item.products_id].push(item.products_plans_id);
        return acc;
      }, {});

      // Process each item

      const results = await Promise.allSettled(
        basketItems.map(async (item) => {
          try { 
            if (typeof item.form_name === 'string' && item.form_name.includes("JTR")) {
              const apiResult = await checkJTRAvailability(item);
      
              if (apiResult.available) {
                return { productId: item.basket_product_id, stock: true };
              } else {
                await deleteBasketProduct(item.basket_product_id);
                return { productId: item.basket_product_id, stock: false };
              }
            } else if (item.from_id === 4) {
              const apiResult = await checkLinktivityAvailability(
                item,
                productPlansMap[item.product_id] || []
              );
              if (apiResult.available) {
                return { productId: item.basket_product_id, stock: true };
              } else {
                await deleteBasketProduct(item.basket_product_id);
                return { productId: item.basket_product_id, stock: false };
              }

            }
            else if (item.form_name === 'hokuto') {
              const date = new Date(item.hotel_check_in);
              const dateNow = new Date()
              // เพิ่มเวลา 7 ชั่วโมง (Bangkok time)
              dateNow.setHours(date.getHours() + 7);
              date.setHours(date.getHours() + 7);
              const formatted = date.toISOString().split('T')[0]; // 'YYYY-MM-DD'
              const formattedNow = dateNow.toISOString().split('T')[0]; // 'YYYY-MM-DD'
              
              if(formattedNow<=formatted){
                return { productId: item.basket_product_id, stock: true };
              }
              else{
                await deleteBasketProduct(item.basket_product_id);
                return { productId: item.basket_product_id, stock: false };
              }
            }
            else if (item.form_name === 'customize') {
              const date = new Date(item.date_use);
              const dateNow = new Date()
              // เพิ่มเวลา 7 ชั่วโมง (Bangkok time)
                dateNow.setHours(date.getHours() + 7);
                date.setHours(date.getHours() + 7);
            const formatted = date.toISOString().split('T')[0]; // 'YYYY-MM-DD'
            const formattedNow = dateNow.toISOString().split('T')[0]; // 'YYYY-MM-DD'
              
            if(formattedNow<=formatted){
                return { productId: item.basket_product_id, stock: true };
              }
            else{
                await deleteBasketProduct(item.basket_product_id);
                return { productId: item.basket_product_id, stock: false };
              }
      
            } else if (item.package_product_id) {
              // Optimize query by selecting only needed columns and using INNER JOIN
              const basketQueryPackage = `
                SELECT 
                  bpp.basket_product_package_id,
                  bpp.product_id,
                  p.product_name,
                  p.id_api,
                  bpp.form_id,
                  bpp.date_use,
                  bpp.time,
                  bpp.day,
                  bpp.package_product_id,
                  fp.name AS form_name
                FROM basket_product_package bpp
                LEFT JOIN products p ON bpp.product_id = p.products_id
                LEFT JOIN form_product fp ON bpp.form_id = fp.form_product_id
                WHERE bpp.basket_product_id = ?
              `;
            
              try {
                if (!item.basket_product_id) {
                  return { productId: item.basket_product_id, stock: false, items: [] };
                }
            
                const [basketItemsPackage] = await pool.query(basketQueryPackage, [item.basket_product_id]);
                if (basketItemsPackage && basketItemsPackage.length > 0) {
                  const packageResults = await Promise.allSettled(
                    basketItemsPackage.map(async (packageItem) => {
                      try {
                        if (packageItem.form_name === 'jtr') {
                          const response = await fetch(`https://api.japanallpass.com/api/products/jtr_price_date`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              product_no: packageItem.id_api,
                              date: packageItem.date_use
                            })
                          });

                          if (!response.ok) {
                            throw new Error('API request failed');
                          }

                          const apiResult = await response.json();
                          if (apiResult.available) {
                            return { productId: packageItem.basket_product_package_id, stock: true };
                          } else {
                            await deleteBasketProduct(item.basket_product_id);
                            return { productId: packageItem.basket_product_package_id, stock: false };
                          }
                        }
                         else if (packageItem.form_name === 'linktivity' || item.form_id === 4) {
                           const availability = await checkLinktivityAvailability(packageItem, []);
                           
                           if (availability.available) {
                             return { productId: packageItem.basket_product_package_id, stock: true };
                           } else {
                      
                             await deleteBasketProduct(item.basket_product_id);
                             return { productId: packageItem.basket_product_package_id, stock: false };
                           }
                         }
                         else if (packageItem.form_name === 'customize') {
                          const date = new Date(packageItem.date_use);
                          const dateNow = new Date();
                          dateNow.setHours(date.getHours() + 7);
                          date.setHours(date.getHours() + 7);
                          const formatted = date.toISOString().split('T')[0];
                          const formattedNow = dateNow.toISOString().split('T')[0];

                          if (formattedNow <= formatted) {
                            return { productId: packageItem.basket_product_package_id, stock: true };
                          } else {
               
                            await deleteBasketProduct(item.basket_product_id);
                            return { productId: packageItem.basket_product_package_id, stock: false };
                          }
                        } else {
                          return { productId: packageItem.basket_product_package_id, stock: null };
                        }
                      } catch (error) {
                        console.error("Error processing package item:", packageItem.basket_product_package_id, error);
                        return { productId: packageItem.basket_product_package_id, stock: null };
                      }
                    })
                  );

                  const packageFinalResults = packageResults.map((result) =>
                    result.status === "fulfilled" ? result.value : { error: result.reason }
                  );

                  return {
                    productId: item.basket_product_id,
                    stock: packageFinalResults.every(result => result.stock === true),
                    items: basketItemsPackage,
                    // packageResults: packageFinalResults
                  };
                }
                // Remove debug logging in production
                // console.log('basketItemsPackage:', basketItemsPackage);
            
      
              } catch (err) {
                console.error('Database query error:', err);
                return { productId: item.basket_product_id, stock: false, items: [] };
              }
            }
            else {
              return { productId: item.basket_product_id, stock: null };
            }
          } catch (error) {
            console.error("Error processing item:", item.basket_product_id, error);
            return { productId: item.basket_product_id, stock: null };
          }
        })
      );

      // Finalize results
      const finalResults = results.map((result) =>
        result.status === "fulfilled" ? result.value : { error: result.reason }
      );


      res.json({ status: "completed", results: finalResults });
    } catch (error) {
      console.error("Internal server error:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  BasketGetID: async (req, res) => {
    try {
      const body = req.body;
      let data = [];
      let daysSet = new Set();
      let sql2 = `
        SELECT 
            basket_product.basket_product_id,
            basket_product.user_id,
            basket_product.product_id,
            products.product_params,
            products.product_name,
            products.id_api,
            products.source,
            products.status_vat,
            products.status_confirm,
            products.status,
            products.status_combo,
            basket_product.from_id,
            basket_product.date_use,
            basket_product.time,
            basket_product.day,
            basket_product.hotel_check_in,
            basket_product.hotel_check_out,
            form_product.name AS form_name,
            form_product.type1,
            form_product.type2,
            form_product.type3,
            form_product.type4,
            form_product.type5,
            form_product.type6,
            form_product.type7,
            form_product.type8,
            basket_product.status_check_can_be_booking,
            basket_product.package_product_id,
            basket_product.trip_planner_id,
            basket_product.created_at,
            basket_product.updated_at,
            basket_product.guest_number,
            (
                SELECT 
                    COALESCE(
                        MAX(CASE WHEN pp.promotion_type = 'buy1get1' THEN 'buy1get1' END),
                        MIN(NULLIF(pp.promotion_type, 'none')),
                        NULLIF(basket_product.promotion_type, 'none'),
                        'none'
                    )
                FROM basket_product_type pp
                WHERE pp.basket_product_id = basket_product.basket_product_id
            ) AS final_promotion,
            (
                SELECT 
                    CASE
                        WHEN COUNT(*) > 0 AND SUM(pp.promotion_type != 'none') > 0 THEN 'plan'
                        WHEN basket_product.promotion_type != 'none' THEN 'product'
                        ELSE 'none'
                    END
                FROM basket_product_type pp
                WHERE pp.basket_product_id = basket_product.basket_product_id
            ) AS promotion_source
        FROM basket_product
        LEFT JOIN products ON basket_product.product_id = products.products_id 
        LEFT JOIN form_product ON basket_product.from_id = form_product.form_product_id
        WHERE basket_product.basket_product_id = ?;
    `;
    let isChanged  = false ; 

      for (const item of body) {

        const [row3] = await pool.query(sql2, [item.basket_product_id]);

        if(row3 && row3.length > 0 ){
         if (row3 && row3[0].package_product_id) {
          // package_product
          const [package_detail] = await pool.query(`SELECT package_product_id,
           name,package_product_params,final_discount  FROM package_product WHERE package_product_id = ? 
              AND status = 1 AND status_confirm = 1`, [row3[0].package_product_id])
              let sql_products_package = `
              SELECT 
              basket_product_package.basket_product_package_id,
              basket_product_package.product_id,
              products.product_params,
              products.product_name,
              products.id_api,
              products.source ,
              products.status_vat,
              products.status_confirm ,
              products.status ,
              basket_product_package.form_id ,
              basket_product_package.date_use,
              basket_product_package.time,
              basket_product_package.day,
              basket_product_package.package_product_id,
              basket_product_package.created_at,
              basket_product_package.updated_at
          FROM basket_product_package
          INNER JOIN products ON basket_product_package.product_id = products.products_id
          INNER JOIN form_product ON basket_product_package.form_id = form_product.form_product_id
          WHERE basket_product_package.basket_product_id = ?;
              `

          const [row_products_package] = await pool.query(sql_products_package, [row3[0].basket_product_id])
          if( package_detail.length === 0){
            await  deleteBasketForPackage(row3[0].basket_product_id)
            isChanged = true
            continue
            }
            if(row_products_package&&row_products_package.length > 0){
                  for (const basket_product_package of row_products_package) {
                  const [searchForm] = await pool.query(`SELECT  
                    form_product_id,
                    form_product.name as form_name,
                    form_product.type1,
                    form_product.type2,
                    form_product.type3,
                    form_product.type4,
                    form_product.type5,
                    form_product.type6,
                    form_product. type7,
                    form_product.type8 FROM form_product WHERE  form_product_id = ? `, [basket_product_package.form_id])
                  const [basket_product_type_package] = await pool.query(`
                    SELECT 
                    basket_product_type_package.basket_product_type_package_id,
                    basket_product_type_package.type_product_id,
                    type_product.name,
                    products_plans.name AS sub_type_name,
                    basket_product_type_package.product_plan_id,
                    products_plans.day,
                    basket_product_type_package.count,
                    basket_product_type_package.day_use,
                    basket_product_type_package.time_use,
                    basket_product_type_package.created_at,
                    basket_product_type_package.updated_at,
                    products.promotion_start_date,
                    products.promotion_end_date,
                    products.promotion_start_time,
                    products.promotion_end_time,
                    products.status_confirm ,
                    products.status ,
                    products_plans.initial_price,
                    products_plans.price,
                    products_plans.flash_sale_price,
                    sub_type_product_summary.max_age,
                    sub_type_product_summary.min_age,
                    vc_packages.name AS vacay_name
                  FROM basket_product_type_package
                  LEFT JOIN type_product ON basket_product_type_package.type_product_id = type_product.type_product_id
                  LEFT JOIN (
                  SELECT type_product_id, MAX(max_age) AS max_age, MIN(min_age) AS min_age
                  FROM sub_type_product
                  GROUP BY type_product_id
                  ) sub_type_product_summary ON basket_product_type_package.type_product_id = sub_type_product_summary.type_product_id
                  LEFT JOIN products_plans ON basket_product_type_package.product_plan_id = products_plans.products_plans_id
                  LEFT JOIN products ON products_plans.products_id = products.products_id 
                  LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                  WHERE basket_product_type_package.basket_product_package_id = ?;
                `, [basket_product_package.basket_product_package_id]);
                if(basket_product_type_package && basket_product_type_package.length> 0){ 
                  let planData = await Promise.all(
                    basket_product_type_package.map(async (plan) => {
                      const [list_products_to_package] = await pool.query(`SELECT * FROM package_product_list 
                    WHERE package_product_id = ? AND 
                      products_id = ? AND products_plans_id = ?`, [
                        row3[0].package_product_id, basket_product_package.product_id, plan.product_plan_id
                      ])

                      // daysSet.add(plan.day);
                      daysSet.add(`${plan.product_id}_${plan.day}`);
                      if(list_products_to_package&&list_products_to_package.length > 0){
                      return {
                        basket_product_type_package_id: plan.basket_product_type_package_id,
                        type_product_id: plan.type_product_id,
                        name: plan.name,
                        vacay_name: plan.vacay_name,
                        sub_type_name: plan.sub_type_name,
                        max_age:plan.max_age || 0,
                        min_age:plan.min_age || 0,
                        product_plan_id: plan.product_plan_id,
                        day: plan.day,
                        count: plan.count,
                        price: list_products_to_package[0].initial_price,
                        discount: list_products_to_package[0].discount > 0 ? list_products_to_package[0].discount :
                          list_products_to_package[0].discount_baht,
                        day_use: plan.day_use,
                        form_id: row3[0].form_id,
                        form_name: row3[0].form_name,
                        status_vat: row3[0].status_vat,
                        created_at: plan.created_at,
                        updated_at: plan.updated_at,
                      };
                      } else {
                        await  deleteBasketForPackage(row3[0].basket_product_id)
                        isChanged = true
                    }
                
                    })
                  );
                  if (basket_product_package.source === 'airalo') {
                    const [result] = await pool.query("SELECT * FROM arl_operators   WHERE id = ?", [basket_product_package.id_api]);

                    if (result.length > 0) {

                      basket_product_package.url_img = result[0].image;
                    } else {
                      basket_product_package.url_img = null
                    }
                  } else {
                    const [result] = await pool.query("SELECT * FROM product_cover_img   WHERE products_id = ? AND status_home = 1", [basket_product_package.product_id]);


                    if (result.length > 0) {
                      basket_product_package.url_img = result[0].url_img;
                    } else {
                      basket_product_package.url_img = null
                    }
                  }
                  basket_product_package.basket_product_type_package = planData;
                  basket_product_package.form_name = searchForm[0].form_name;
                  basket_product_package.form_product_id = searchForm[0].form_product_id;
                  basket_product_package.productForm = searchForm[0];
                }else{
                  await  deleteBasketForPackage(row3[0].basket_product_id)
                  isChanged = true
                  continue
                }  
 
                }
            }else{
              await  deleteBasketForPackage(row3[0].basket_product_id)
              isChanged = true
              continue
            }
        
          data.push({
            basket_product_id: row3[0].basket_product_id,
            user_id: row3[0].user_id,
            product_id: row3[0].product_id,
            product_params: row3[0].product_params,
            product_name: row3[0].product_name,
            id_api: row3[0].id_api,
            vacay_name: row3[0].vacay_name,
            from_id: row3[0].from_id,
            form_name: row3[0].form_name,
            day: row3[0].day,
            date_use: row3[0].date_use,
            time: row3[0].time,
            status_check_can_be_booking: row3[0].status_check_can_be_booking,
            package_product_id: row3[0].package_product_id,
            // trip_planner_id: row3[0].trip_planner_id,
            package_detail: package_detail,
            created_at: row3[0].created_at,
            updated_at: row3[0].updated_at,
            url_img: row3[0].url_img,
            source: row3[0].source,
            status_vat: row3[0].status_vat,
            status_confirm: row3[0].status_confirm,
            status: row3[0].status,
            final_promotion: row3[0].final_promotion,
            promotion_source: row3[0].promotion_source,
            basket_product_package: row_products_package,
          });

          // res.status(200).json({massage:"success",value:row_products_package })
        } else {
          let sql3 = ``   
          let  sqlForComboList = `SELECT * FROM products_group_combo_list WHERE  products_id = ? ` 
          const [searchForCombolist] = await pool.query(sqlForComboList,[row3[0].product_id])
          if(searchForCombolist&& searchForCombolist.length > 0) {
            
              const sqlForCombo = `SELECT products_id,status_confirm,status FROM products WHERE products_id = ? `
              
              const [searchForCombo] = await pool.query(sqlForCombo,[searchForCombolist[0].list_products_id])
              if(searchForCombo&&searchForCombo.length>0){
                if(searchForCombo[0].status === 1 && searchForCombo[0].status_confirm === 1){
        
                  if(row3[0].source ==="customize"){
                    sql3 = `
                    SELECT 
                      basket_product_type.basket_product_type_id,
                      basket_product_type.type_product_id,
                      products_plans.name AS sub_type_name,
                      basket_product_type.product_plan_id,
                      products_plans.day,
                      basket_product_type.list_package_product_id,
                      basket_product_type.count,
                      basket_product_type.day_use,
                      basket_product_type.time_use,
                      basket_product_type.created_at,
                      basket_product_type.updated_at,
                      basket_product_type.payment_status,
                      products.promotion_start_date,
                      products.promotion_end_date,
                      products.promotion_start_time,
                      products.status_confirm ,
                      products.status ,
                      products.promotion_end_time,
                      products_plans.initial_price,
                      products_plans.price,
                      products_plans.flash_sale_price,
                      vc_packages.name AS vacay_name
                    FROM basket_product_type
                    INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                    INNER JOIN products ON products_plans.products_id = products.products_id 
                    LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                    WHERE basket_product_type.basket_product_id = ?;
                  `;
                  } 
                  else if(row3[0].source === 'hotel_hokuto'){
                    sql3 = `
                    SELECT 
                      basket_product_type.basket_product_type_id,
                      basket_product_type.type_product_id,
                      products_plans.name AS sub_type_name,
                      basket_product_type.product_plan_id,
                      products_plans.day,
                      basket_product_type.list_package_product_id,
                      basket_product_type.count,
                      basket_product_type.day_use,
                      basket_product_type.time_use,
                      basket_product_type.created_at,
                      basket_product_type.updated_at,
                      basket_product_type.payment_status,
                      products.promotion_start_date,
                      products.promotion_end_date,
                      products.promotion_start_time,
                      products.status_confirm ,
                      products.status ,
                      products.promotion_end_time,
                      products_plans.initial_price,
                      products_plans.price,
                      products_plans.flash_sale_price,
                      hotel_plans.number_guests,
                      vc_packages.name AS vacay_name
                    FROM basket_product_type
                    INNER JOIN hotel_plans ON products_plans.hotels_plans_id = hotel_plans.id
                    INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                    INNER JOIN products ON products_plans.products_id = products.products_id 
                    LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                    WHERE basket_product_type.basket_product_id = ?;
                    `;
                  } 
                  else { 
                     sql3 = `
                    SELECT 
                      basket_product_type.basket_product_type_id,
                      basket_product_type.type_product_id,
                      type_product.name,
                      products_plans.name AS sub_type_name,
                      basket_product_type.product_plan_id,
                      products_plans.day,
                      basket_product_type.list_package_product_id,
                      basket_product_type.count,
                      basket_product_type.day_use,
                      basket_product_type.time_use,
                      basket_product_type.created_at,
                      basket_product_type.updated_at,
                      products.promotion_start_date,
                      products.promotion_end_date,
                      products.promotion_start_time,
                      basket_product_type.payment_status,
                      products.status_confirm ,
                      products.status ,
                      products.promotion_end_time,
                      products_plans.initial_price,
                      products_plans.price,
                      products_plans.flash_sale_price,
                      sub_type_product_summary.max_age,
                      sub_type_product_summary.min_age,
                      vc_packages.name AS vacay_name
                    FROM basket_product_type
                    INNER JOIN type_product ON basket_product_type.type_product_id = type_product.type_product_id
                    INNER JOIN sub_type_product ON basket_product_type.type_product_id = sub_type_product.type_product_id
                    INNER JOIN (
                    SELECT type_product_id, MAX(max_age) AS max_age, MIN(min_age) AS min_age
                    FROM sub_type_product
                    GROUP BY type_product_id
                    ) sub_type_product_summary ON basket_product_type.type_product_id = sub_type_product_summary.type_product_id
                    INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                    INNER JOIN products ON products_plans.products_id = products.products_id 
                    LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                    WHERE basket_product_type.basket_product_id = ?;
                  `;
                  }
                  const [row4] = await pool.query(sql3, [row3[0].basket_product_id]);
     
                  let dataItem = await Promise.all(
                    row4.map(async (plan) => {
                      const promotionStartDate = moment(plan.promotion_start_date).format(
                        "YYYY-MM-DD"
                      );
                      const promotionStartTime = plan.promotion_start_time;
        
                      const promotionEndDate = moment(plan.promotion_end_date).format(
                        "YYYY-MM-DD"
                      );
                      const promotionEndTime = plan.promotion_end_time;
        
                      if (promotionStartDate && promotionStartTime) {
                        const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                        plan.promotion_start_datetime = moment(
                          startDateTime,
                          moment.ISO_8601
                        ).format("YYYY-MM-DDTHH:mm:ss");
                      } else {
                        plan.promotion_start_datetime = null;
                      }
        
                      if (promotionEndDate && promotionEndTime) {
                        const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                        plan.promotion_end_datetime = moment(
                          endDateTime,
                          moment.ISO_8601
                        ).format("YYYY-MM-DDTHH:mm:ss");
                      } else {
                        plan.promotion_end_datetime = null;
                      }
        
                      const now = moment();
                      let diffDay = moment(new Date()).diff(
                        moment(plan.updated_at),
                        "days"
                      );
                      let isPromotionPeriod =
                        plan.promotion_start_datetime &&
                        plan.promotion_end_datetime &&
                        now.isBetween(
                          plan.promotion_start_datetime,
                          plan.promotion_end_datetime
                        );
        
                      if (isPromotionPeriod && plan.flash_sale_price > 0) {
                        if(plan.payment_status === 'full'){
                          plan.product_price = plan.flash_sale_price;
                          plan.original_price = plan.flash_sale_price;
                        }else if(plan.payment_status === 'deposit'){
                          // plan.product_price = plan.flash_sale_price*0.5;
                          plan.product_price = 1000;
                          plan.original_price = plan.flash_sale_price;
                        }
                      } else {
                        if (plan.price === "0.00" || plan.price === "0" || diffDay > 7) {
                          if(plan.payment_status === 'full'){
                            plan.product_price = plan.initial_price;
                            plan.original_price = plan.initial_price;
                          }else if(plan.payment_status === 'deposit'){
                            // plan.product_price = plan.initial_price*0.5;
                            plan.product_price = 1000;
                            plan.original_price = plan.initial_price;
                          }
                        } else {
                          if(item.source === 'attraction'){
                            plan.product_price = plan.price;
                            plan.original_price = plan.initial_price;
                          }else{
                          if(plan.payment_status === 'full'){
                            plan.product_price = plan.price;
                            plan.original_price = plan.price;
                          }else if(plan.payment_status === 'deposit'){
                            // plan.product_price = plan.price*0.5;  
                            plan.product_price = 1000;
                              plan.original_price = plan.price;
                            }
                          }
                        }
                      }
        
                      // daysSet.add(plan.day);
        
        
                      return {
                        basket_product_type_id: plan.basket_product_type_id,
                        type_product_id: plan.type_product_id,
                        name: plan.name,
                        sub_type_name: plan.sub_type_name,
                        max_age:plan.max_age || 0,
                        min_age:plan.min_age || 0,
                        product_plan_id: plan.product_plan_id,
                        day: plan.day,
                        list_package_product_id: plan.list_package_product_id,
                        count: plan.count,
                        price: parseFloat(plan.product_price).toFixed(2),
                        original_price: parseFloat(plan.original_price).toFixed(2),
                        product_id: plan.product_id,
                        user_id: plan.user_id,
                        // day_use: plan.day_use,
                        // time_use: plan.time_use,
                        from_id: plan.from_id,
                        form_name: plan.form_name,
                        payment_status: plan.payment_status,
                        promotion_type: plan.promotion_type,
                        status_vat: plan.status_vat,
                        created_at: plan.created_at,
                        updated_at: plan.updated_at,
                      };
                    })
                  );
                  if (row3[0].source === 'airalo') {
                    const [result] = await pool.query("SELECT * FROM arl_operators   WHERE id = ?", [row3[0].id_api]);
                    if (result.length > 0) {
                      body.url_img = result[0].image;
                    } else {
                      body.url_img = null
                    }
                  } else {
                    const [result] = await pool.query("SELECT * FROM product_cover_img   WHERE products_id = ? AND status_home = 1", [row3[0].product_id]);
                    if (result.length > 0) {
                      body.url_img = result[0].url_img;
                    } else {
                      const [result_none_status_home] = await pool.query("SELECT * FROM product_cover_img WHERE products_id = ?", [row3[0].product_id]);
                      if (result_none_status_home && result_none_status_home.length > 0) {
                        body.url_img = result_none_status_home[0].url_img;
                      } else {
                        body.url_img = null
                      }
                    }
        
                  }
                  data.push({
                    basket_product_id: item.basket_product_id,
                    user_id: row3[0].user_id,
                    product_id: row3[0].product_id,
                    product_params: row3[0].product_params,
                    product_name: row3[0].product_name,
                    day_use: row3[0].date_use,
                    time_use: row3[0].time,
                    day: row3[0].day,
                    id_api: row3[0].id_api,
                    from_id: row3[0].from_id,
                    form_name: row3[0].form_name,
                    productForm: { type1: row3[0].type1, type2: row3[0].type2, type3: row3[0].type3, type4: row3[0].type4, type5: row3[0].type5, type6: row3[0].type6, type7: row3[0].type7, type8: row3[0].type8 },
                    status_check_can_be_booking: row3[0].status_check_can_be_booking,
                    package_product_id: row3[0].package_product_id,
                    trip_planner_id: row3[0].trip_planner_id,
                    created_at: row3[0].created_at,
                    updated_at: row3[0].updated_at,
                    url_img: body.url_img,
                    status_vat: row3[0].status_vat,
                    status_confirm: row3[0].status_confirm,
                    status: row3[0].status,
                    source: row3[0].source,
                    hotel_check_in: row3[0].hotel_check_in,
                    hotel_check_out: row3[0].hotel_check_out,
                    guest_number: row3[0].guest_number,
                    final_promotion: row3[0].final_promotion,
                    promotion_source: row3[0].promotion_source,
                    basket_product_type: dataItem,
                  });
      
                }else{
                  await deleteBasketProduct(item.basket_product_id);
                  isChanged = true ;
                  continue ;
                }  
              }
              else{
                await deleteBasketProduct(item.basket_product_id);
                isChanged = true ;
                continue ;
              }  

    
          } else{
            if(row3[0].status === 1 && row3[0].status_confirm === 1){ 
              if(row3[0].source ==="customize" || row3[0].source ==="attraction"){
                sql3 = `
                SELECT 
                  basket_product_type.basket_product_type_id,
                  basket_product_type.type_product_id,
                  products_plans.name AS sub_type_name,
                  basket_product_type.product_plan_id,
                  products_plans.day,
                  basket_product_type.list_package_product_id,
                  basket_product_type.count,
                  basket_product_type.day_use,
                  basket_product_type.time_use,
                  basket_product_type.created_at,
                  basket_product_type.updated_at,
                  basket_product_type.payment_status,
                  products.promotion_start_date,
                  products.promotion_end_date,
                  products.promotion_start_time,
                  products.status_confirm ,
                  products.status ,
                  products.promotion_end_time,
                  products_plans.initial_price,
                  products_plans.price,
                  products_plans.flash_sale_price,
                  products_plans.promotion_type,
                  vc_packages.name AS vacay_name
                FROM basket_product_type
                INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                INNER JOIN products ON products_plans.products_id = products.products_id 
                LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                WHERE basket_product_type.basket_product_id = ?;
              `;
              }
              else if(row3[0].source === 'hotel_hokuto'){
                sql3 = `
                SELECT 
                  basket_product_type.basket_product_type_id,
                  basket_product_type.type_product_id,
                  products_plans.name AS sub_type_name,
                  basket_product_type.product_plan_id,
                  products_plans.day,
                  basket_product_type.list_package_product_id,
                  basket_product_type.count,
                  basket_product_type.day_use,
                  basket_product_type.time_use,
                  basket_product_type.created_at,
                  basket_product_type.updated_at,
                  basket_product_type.payment_status,
                  products_plans.promotion_type,
                  products.promotion_start_date,
                  products.promotion_end_date,
                  products.promotion_start_time,
                  products.status_confirm ,
                  products.status ,
                  products.promotion_end_time,
                  products_plans.initial_price,
                  products_plans.price,
                  products_plans.flash_sale_price,
                  hotel_plans.number_guests,
                  vc_packages.name AS vacay_name
                FROM basket_product_type
                INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                INNER JOIN products ON products_plans.products_id = products.products_id 
                INNER JOIN hotel_plans ON products_plans.hotels_plans_id = hotel_plans.id
                LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                WHERE basket_product_type.basket_product_id = ?;
              `;
              }
              else { 
                 sql3 = `
                SELECT 
                  basket_product_type.basket_product_type_id,
                  basket_product_type.type_product_id,
                  type_product.name,
                  products_plans.name AS sub_type_name,
                  basket_product_type.product_plan_id,
                  products_plans.day,
                  basket_product_type.list_package_product_id,
                  basket_product_type.count,
                  basket_product_type.day_use,
                  basket_product_type.time_use,
                  basket_product_type.created_at,
                  basket_product_type.updated_at,
                  basket_product_type.payment_status,
                  products_plans.promotion_type,
                  products.promotion_start_date,
                  products.promotion_end_date,
                  products.promotion_start_time,
                  products.status_confirm ,
                  products.status ,
                  products.promotion_end_time,
                  products_plans.initial_price,
                  products_plans.price,
                  products_plans.flash_sale_price,
                  vc_packages.name AS vacay_name
                FROM basket_product_type
                INNER JOIN type_product ON basket_product_type.type_product_id = type_product.type_product_id
                INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                INNER JOIN products ON products_plans.products_id = products.products_id 
                LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                WHERE basket_product_type.basket_product_id = ?;
              `;
              }

              const [row4] = await pool.query(sql3, [row3[0].basket_product_id]);
              let dataItem = await Promise.all(
                row4.map(async (plan) => {
                  const sqlForAttraction = `SELECT * FROM attraction_list WHERE products_plans_id = ?`;
                  const [searchForAttraction] = await pool.query(sqlForAttraction,[plan.product_plan_id]);
                  if(searchForAttraction&&searchForAttraction.length>0){
                    plan.attraction_list = searchForAttraction;
                  }
                  const promotionStartDate = moment(plan.promotion_start_date).format(
                    "YYYY-MM-DD"
                  );
                  const promotionStartTime = plan.promotion_start_time;
    
                  const promotionEndDate = moment(plan.promotion_end_date).format(
                    "YYYY-MM-DD"
                  );
                  const promotionEndTime = plan.promotion_end_time;
    
                  if (promotionStartDate && promotionStartTime) {
                    const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                    plan.promotion_start_datetime = moment(
                      startDateTime,
                      moment.ISO_8601
                    ).format("YYYY-MM-DDTHH:mm:ss");
                  } else {
                    plan.promotion_start_datetime = null;
                  }
    
                  if (promotionEndDate && promotionEndTime) {
                    const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                    plan.promotion_end_datetime = moment(
                      endDateTime,
                      moment.ISO_8601
                    ).format("YYYY-MM-DDTHH:mm:ss");
                  } else {
                    plan.promotion_end_datetime = null;
                  }
    
                  const now = moment();
                  let diffDay = moment(new Date()).diff(
                    moment(plan.updated_at),
                    "days"
                  );
                  let isPromotionPeriod =
                    plan.promotion_start_datetime &&
                    plan.promotion_end_datetime &&
                    now.isBetween(
                      plan.promotion_start_datetime,
                      plan.promotion_end_datetime
                    );
    
                  if (isPromotionPeriod && plan.flash_sale_price > 0) {
                    if(plan.payment_status === 'full'){
                      plan.product_price = plan.flash_sale_price;
                      plan.original_price = plan.flash_sale_price;
                    }else if(plan.payment_status === 'deposit'){  
                      // plan.product_price = plan.flash_sale_price*0.5;
                      plan.product_price = 1000;
                      plan.original_price = plan.flash_sale_price;
                    }
                  } else {
                    if (plan.price === "0.00" || plan.price === "0" || diffDay > 7) {
                      if(plan.payment_status === 'full'){
                        plan.product_price = plan.initial_price;
                        plan.original_price = plan.initial_price;
                      }else if(plan.payment_status === 'deposit'){
                        // plan.product_price = plan.initial_price*0.5;
                        plan.product_price = 1000;
                        plan.original_price = plan.initial_price;
                      }
                    } else {
                      if(row3[0].source === 'attraction'){
                        plan.product_price = plan.price;
                        plan.original_price = plan.initial_price;
                      }else{
                      if(plan.payment_status === 'full'){
                        plan.product_price = plan.price;
                        plan.original_price = plan.price;
                      }else if(plan.payment_status === 'deposit'){
                        // plan.product_price = plan.price*0.5;
                        plan.product_price =1000;
                          plan.original_price = plan.price;
                        }
                      }
                    }
                  }
    
                  // daysSet.add(plan.day);
     
         
                  return {
                    basket_product_type_id: plan.basket_product_type_id,
                    type_product_id: plan.type_product_id,
                    name: plan.name,
                    sub_type_name: plan.sub_type_name,
                    product_plan_id: plan.product_plan_id,
                    day: plan.day,
                    list_package_product_id: plan.list_package_product_id,
                    count: plan.count,
                    price: parseFloat(plan.product_price).toFixed(2),
                    original_price: parseFloat(plan.original_price).toFixed(2),
                    product_id: plan.product_id,
                    user_id: plan.user_id,
                    basket_attraction_list: plan.attraction_list,
                    // day_use: plan.day_use,
                    // time_use: plan.time_use,
                    from_id: plan.from_id,
                    form_name: plan.form_name,
                    payment_status: plan.payment_status,
                    promotion_type: plan.promotion_type,
                    status_vat: plan.status_vat,
                    number_guests: plan.number_guests,
                    created_at: plan.created_at,
                    updated_at: plan.updated_at,
      
                  };
     
                })
              ); 
              if (row3[0].source === 'airalo') {
                const [result] = await pool.query("SELECT * FROM arl_operators   WHERE id = ?", [row3[0].id_api]);
                if (result.length > 0) {
                  body.url_img = result[0].image;
                } else {
                  body.url_img = null
                }
              } else {
                const [result] = await pool.query("SELECT * FROM product_cover_img   WHERE products_id = ? AND status_home = 1", [row3[0].product_id]);
                if (result.length > 0) {
                  body.url_img = result[0].url_img;
                } else {
                  const [result_none_status_home] = await pool.query("SELECT * FROM product_cover_img WHERE products_id = ?", [row3[0].product_id]);
                  if (result_none_status_home && result_none_status_home.length > 0) {
                    body.url_img = result_none_status_home[0].url_img;
                  } else {
                    body.url_img = null
                  }
                }
  
              }
              data.push({
                basket_product_id: item.basket_product_id,
                user_id: row3[0].user_id,
                product_id: row3[0].product_id,
                product_params: row3[0].product_params,
                product_name: row3[0].product_name,
                day_use: row3[0].date_use,
                time_use: row3[0].time,
                day: row3[0].day,
                id_api: row3[0].id_api,
                from_id: row3[0].from_id,
                form_name: row3[0].form_name,
                productForm: { type1: row3[0].type1, type2: row3[0].type2, type3: row3[0].type3, type4: row3[0].type4, type5: row3[0].type5, type6: row3[0].type6, type7: row3[0].type7, type8: row3[0].type8  },
                status_check_can_be_booking: row3[0].status_check_can_be_booking,
                package_product_id: row3[0].package_product_id,
                trip_planner_id: row3[0].trip_planner_id,
                created_at: row3[0].created_at,
                updated_at: row3[0].updated_at,
                url_img: body.url_img,
                status_vat: row3[0].status_vat,
                status_confirm: row3[0].status_confirm,
                status: row3[0].status,
                source: row3[0].source,
                hotel_check_in: row3[0].hotel_check_in,
                hotel_check_out: row3[0].hotel_check_out,
                guest_number: row3[0].guest_number,
                final_promotion: row3[0].final_promotion,
                promotion_source: row3[0].promotion_source,
                  basket_product_type: dataItem,
              });
   
            }else {
              await deleteBasketProduct(item.basket_product_id);
              isChanged = true ;
              continue ;
            }
          }   


   
        }
        daysSet.add(`${row3[0].basket_product_id}`);  
        }else{
          data = row3 
        }
      }
      let uniqueDays = Array.from(daysSet); // เอา day ที่ไม่ซ้ำกัน
      if (data.length === 0) {
        res.status(200).json({ message: "No data found", success: false,isChanged});
      } else {
        res.status(200).json({
          success: true,
          message: "successfully",
          data: data,
          total: data.length, 
          isChanged
        }); 
      }
    } catch (error) { 
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  BasketUpdate: async (req, res) => {
    try {
      const body = req.body;
      let sql = `
            UPDATE basket_product_type
            SET count = ?
            WHERE basket_product_type_id = ?`;
      let sqlForGuestNumber = `
            UPDATE basket_product
            SET guest_number = ?
            WHERE basket_product_id = ?`;
 
      if(body[0].guest_number){
        const [data] = await pool.query(sqlForGuestNumber, [
          body[0].guest_number,
          body[0].basket_product_id,
        ]);
      }
 if( body[0].basket_product_type && body[0].basket_product_type.length > 0){
      for (const item of body[0].basket_product_type) {
        if (item.count >= 0) {
          const [data] = await pool.query(sql, [
            item.count,
            item.basket_product_type_id,
          ]);
        }
      }
      // ตรวจสอบว่ามี basket_product_type ที่เหลืออยู่หรือไม่
      const [data2] = await pool.query(
        `
                SELECT basket_product_type_id
                FROM basket_product_type
                WHERE basket_product_id = ?
            `,
        [body[0].basket_product_id]
      );

      if (data2.length == 0) {
        // ลบ basket_product ถ้าไม่มี basket_product_type ที่เหลืออยู่
        const [data] = await pool.query(
          `
                    DELETE FROM basket_product 
                    WHERE basket_product_id = ?
                `,
          [body[0].basket_product_id]
        );

        if (data.affectedRows == 0) {
          return res.status(404).json({ error: "No Delete data" });
        }
        return res
          .status(200)
          .json({ success: true, message: "Delete Successfully" });
      }
    }
      // ส่ง response เมื่ออัปเดตสำเร็จ
      res.status(200).json({ success: true, message: "Update Successfully" });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  BasketSubType: async (req, res) => {
    try {
      const body = req.body;
      let sql = `
            SELECT
                type_product.type_product_id,
                type_product.name,
                sub_type_product.name as type
            FROM sub_type_product
            INNER JOIN type_product ON sub_type_product.type_product_id = type_product.type_product_id
            WHERE sub_type_product.name = ? `;

      const [data] = await pool.query(sql, [body.name]);
      if (data.length === 0) {
        res.status(404).json({ error: "No data found" });
      } else {
        res.status(200).json({ data: data });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  BasketProduct: async (req, res) => { 
    try {
      const body = req.body;
      const date = body.date ? new Date(body.date) : null;
      const formattedDate = date ? date.toISOString().split("T")[0] : null; // Format to YYYY-MM-DD if date exists
      const formattedCheckInDate = body.hotel_check_in
        ? moment(body.hotel_check_in).format("YYYY-MM-DD")
        : null;
      const formattedCheckOutDate = body.hotel_check_out
        ? moment(body.hotel_check_out).format("YYYY-MM-DD")
        : null;
      const status_payment = body.payment_status || 'full';
      // Validation for required fields
      if (
        !body.user_id ||
        !body.product_id ||
        !body.product_type ||
        body.product_type.length === 0
      ) {
        return res.status(400).json({
          error: "Invalid data: Missing user_id, product_id, or product_type",
        });
      } 
 
      // Check basket product limit for the user
      const [existingBasket] = await pool.query(
        `SELECT COUNT(*) AS basketCount FROM basket_product WHERE user_id = ?`,
        [body.user_id]
      );

      if (existingBasket[0].basketCount >= 30) {
        return res.status(400).json({ error: "Basket product limit reached" });
      }

      // Dynamic SQL query for product existence check
      // let checkProductQuery = `SELECT basket_product_id, from_id FROM basket_product WHERE user_id = ? AND day = ?`;
      // let params = [body.user_id, body.day];

      let checkProductQuery = `SELECT basket_product_id,product_id, from_id,day FROM basket_product WHERE user_id = ? AND product_id = ? AND day = ? AND payment_status = ?`;
     
      let params = [body.user_id, body.product_id, body.day, status_payment];

      // Adding conditions for date and time if they are provided
      if (formattedDate) {
        checkProductQuery += ` AND date_use = ?`;
        params.push(formattedDate);
      } else {
        checkProductQuery += ` AND date_use IS NULL`;
      }
      if (formattedCheckInDate) {
        checkProductQuery += ` AND hotel_check_in = ?`;
        params.push(formattedCheckInDate);
      } else {
        checkProductQuery += ` AND hotel_check_in IS NULL`;
      } 
      if (formattedCheckOutDate) {
        checkProductQuery += ` AND hotel_check_out = ?`;
        params.push(formattedCheckOutDate);
      } else {
        checkProductQuery += ` AND hotel_check_out IS NULL`;
      }
      if (body.time) {
        checkProductQuery += ` AND time = ?`;
        params.push(body.time);
      } else {
        checkProductQuery += ` AND time IS NULL`;
      }
 
      // Execute the query
      const [existingProduct] = await pool.query(checkProductQuery, params);
      const [rowCheckProductSource] = await pool.query(
        `SELECT source FROM products WHERE products_id = ? AND source = 'hotel_hokuto'`,
        [body.product_id]
      );
      if(rowCheckProductSource && rowCheckProductSource.length > 0){

        if(rowCheckProductSource[0].source === 'hotel_hokuto'){
          const [rowCheckHotelRoom] = await pool.query(
            `SELECT basket_product_id FROM basket_product WHERE user_id = ? AND day = ? AND product_id = ?`,
            [body.user_id, body.day, body.product_id]
          ); 
          if(rowCheckHotelRoom.length > 0){
            return res.status(404).json({ error: "Stock not enough" ,status:"DuplicateRoom" });
          } 
         
        }
      }
      if (existingProduct.length > 0) {
        const basketProductId = existingProduct[0].basket_product_id;
   
        for (const item of body.product_type) {
          const { product_plan_id, type_product_id, count, payment_status, promotion_type } = item;
          const [rows_Hotel_id] = await pool.query(
            `SELECT pp.hotels_plans_id,p.source FROM products_plans pp
            JOIN products p ON pp.products_id = p.products_id
            WHERE products_plans_id = ? AND p.source = 'hotel_hokuto' `,
            [product_plan_id]
          ); 
          let rowCheckStock = []
          if(rows_Hotel_id && rows_Hotel_id.length > 0 && rows_Hotel_id[0].source === 'hotel_hokuto'){
          const [rowCheckStockInif] = await pool.query(
            `SELECT MAX(stock) as max_stock FROM hotel_stock WHERE stock > 0 AND hotel_plans_id  = ? AND date >= ? AND date <= ?`,
            [rows_Hotel_id[0].hotels_plans_id, formattedCheckInDate, formattedCheckOutDate]
          );
        
          rowCheckStock = rowCheckStockInif
          }

          const [productType] = await pool.query(
            `SELECT count FROM basket_product_type WHERE basket_product_id = ? AND product_plan_id = ?`,
            [basketProductId, product_plan_id]
          );
          if (productType.length > 0) {
            if(rows_Hotel_id && rows_Hotel_id.length > 0 && rows_Hotel_id[0].source === 'hotel_hokuto'){
                if(rowCheckStock.length > 0 && productType[0].count >= rowCheckStock[0].max_stock ){
                  return res.status(404).json({ error: "Stock not enough" ,status:" " });
              }
            }
            const newCount = productType[0].count + count;

            await pool.query(
              `UPDATE basket_product_type SET count = ?, payment_status = ? , promotion_type = ? , updated_at = NOW() WHERE basket_product_id = ? AND product_plan_id = ?`,
              [newCount, payment_status || 'full', promotion_type || 'none', basketProductId, product_plan_id]
            );  

          } else {
            await pool.query(
              `INSERT INTO basket_product_type (basket_product_id, type_product_id, product_plan_id, count, payment_status, promotion_type, created_at, updated_at)
                         VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
              [basketProductId, type_product_id, product_plan_id, count, payment_status || 'full', promotion_type || 'none' ]
            );
          }
        }
        return res.status(200).json({
          success: true,
          message: "Product already in basket; count updated",
        }); 
      } else { 
        const insertBasketQuery = `
          INSERT INTO basket_product (
            user_id, 
            product_id, 
            from_id, 
            status_check_can_be_booking, 
            package_product_id, 
            trip_planner_id, 
            created_at, 
            updated_at, 
            day, 
            date_use, 
            time, 
            hotel_check_in, 
            hotel_check_out, 
            guest_number,
            promotion_type
          ) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW(), ?, ?, ?, ?, ?, ?, ?) 
        `;
        const [newBasket] = await pool.query(insertBasketQuery, [
          body.user_id,
          body.product_id,
          body.from_id,
          body.status_check_can_be_booking,
          body.package_product_id,
          body.trip_planner_id,
          body.day,
          formattedDate,
          body.time,
          body.hotel_check_in,
          body.hotel_check_out,
          body.guest_number,
          body.promotion_source || 'none'
        ]);
  
        for (const item of body.product_type) {
          const [databasket_product_type ] =   await pool.query(
            `INSERT INTO basket_product_type (basket_product_id, type_product_id, product_plan_id, count, payment_status, promotion_type, created_at, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
            [
              newBasket.insertId,
              item.type_product_id,
              item.product_plan_id,
              item.count,
              item.payment_status || 'full',
              item.promotion_type || 'none'
            ]
          ); 
          if(item.attraction_list && item.attraction_list.length > 0){
            for(const itemAttraction of item.attraction_list){
        const [data_attraction_list] = await pool.query(
                `INSERT INTO basket_attraction_list (
                  basket_product_type_id,
                  attraction_id,
                  attraction_list_id,
                  basket_attraction_list_name,
                  basket_attraction_list_img,
                  basket_attraction_list_price,
                  basket_attraction_list_quantity,
                  basket_attraction_list_detail,
                  user_attraction_id,
                  created_at,
                  updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
                [
                  databasket_product_type.insertId,    
                  itemAttraction.attraction_id,
                  itemAttraction.attraction_list_id,
                  itemAttraction.attraction_list_name,
                  itemAttraction.attraction_list_img,
                  itemAttraction.attraction_list_price,
                  itemAttraction.attraction_list_quantity,
                  itemAttraction.attraction_list_detail,
                  itemAttraction.user_attraction_id,
                ]
              );
            }

          }
        }

        return res.status(200).json({
          success: true,
          message: "Data inserted successfully",
        });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  BasketProductsPackage: async (req, res) => {
    try {
      const body = req.body;
      const date = body.date_use ? new Date(body.date_use) : null;
      const formattedDate = date ? date.toISOString().split("T")[0] : null;

      if (
        !body.user_id ||
        !body.package_product_id
      ) {
        return res.status(400).json({
          error: "Invalid data: Missing user_id, package_product_id", status: true,
        }); 
      }
      // Check basket product limit for the user
      const [existingBasket] = await pool.query(
        `SELECT COUNT(*) AS basketCount FROM basket_product WHERE user_id = ?`,
        [body.user_id]
      );

      if (existingBasket[0].basketCount >= 30) {
        return res.status(400).json({ error: "Basket product limit reached" });
      }
      // Execute the query
      //Find trip detail and products
      let exitingTrip = []
      let existingTripProducts = []
      const [existingProduct] = await pool.query(`SELECT package_product_id FROM package_product 
      WHERE package_product_id = ?`, body.package_product_id);
      let checkProductQuery = `SELECT basket_product_id, package_product_id FROM basket_product WHERE user_id = ? AND package_product_id = ?  `;
      const [rowCheckinCart] = await pool.query(checkProductQuery, [body.user_id, body.package_product_id])
      // 
      // check in Cart / package_product_id
      // if(rowCheckinCart && rowCheckinCart.length > 0 ){
      //   // Check in Package in System
      //     if (existingProduct && existingProduct.length > 0){
      //       const [rowCheckProducts] = await pool.query(`SELECT * FROM basket_product_package 
      //         WHERE basket_product_id = ? `,[rowCheckinCart[0].basket_product_id])
      //         let datacheck = []

      //       //check for require productlist in cart
      //       if(rowCheckProducts && rowCheckProducts.length > 0 ){
      //         for(const item of body.productsList){

      //           // ตรวจสอบวันที่
      //           const dateinfor =item.date_use ?  new Date(item.date_use) : null;
      //           const formattedDateinFor = dateinfor ? dateinfor.toISOString().split("T")[0] : null;

      //           // ตรวจสอบสินค้าในตะกร้า
      //           let checkProductQuery = `SELECT basket_product_package_id FROM basket_product_package
      //                                    WHERE basket_product_id = ? AND product_id = ? AND day = ?`;
      //           let params = [rowCheckinCart[0].basket_product_id ,
      //             item.products_id,
      //             item.day];

      //           if (formattedDateinFor) {
      //             checkProductQuery += ` AND date_use = ?`;
      //             params.push(formattedDateinFor);
      //           } else {
      //             checkProductQuery += ` AND date_use IS NULL`;
      //           }

      //           if (item.time) {
      //             checkProductQuery += ` AND time = ?`;
      //             params.push(item.time + ":00");
      //           } else {
      //             checkProductQuery += ` AND time IS NULL`;
      //           }

      //         const [findProductsID] = await pool.query(checkProductQuery,params)
      //         // console.log(params,'params')
      //         // console.log(findProductsID,'findProductsID')
      //           if(findProductsID.length > 0){
      //               await pool.query(`UPDATE basket_product_package 
      //                       SET day = ?, updated_at = NOW()
      //                       WHERE basket_product_package_id = ?`,[item.day,findProductsID[0].basket_product_package_id] )
      //               for(const itemPlan of item.plan_products){
      //                 // ตรงนี้ ๆ
      //                 const [rowGetId] = await pool.query(`SELECT * FROM basket_product_type_package 
      //                   WHERE 	 product_plan_id = ? AND basket_product_package_id = ?`
      //                   ,[itemPlan.products_plans_id,findProductsID[0].basket_product_package_id])

      //               //  check สำหรับแผลนว่าเป็นแผลนเดิมไหม
      //                   if(rowGetId.length > 0){

      //                     const newCount = itemPlan.count + rowGetId[0].count;

      //                     await pool.query(
      //                       `UPDATE basket_product_type_package SET count = ?, updated_at = NOW()
      //                      WHERE basket_product_type_package_id = ?`,
      //                       [newCount,rowGetId[0].basket_product_type_package_id]
      //                     );



      //                   }else{

      //                     await pool.query(
      //                       `INSERT INTO basket_product_type_package (product_plan_id, type_product_id,
      //                       count, created_at, updated_at,basket_product_package_id,day_use)
      //                               VALUES (?, ?, ?,  NOW(), NOW(),  ?, ?)`,
      //                       [
      //                         itemPlan.products_plans_id, 
      //                         itemPlan.type_product_id,
      //                         itemPlan.count,
      //                         findProductsID[0].basket_product_package_id,
      //                           formattedDateinFor
      //                             ]
      //                           );

      //                   }
      //                 // await pool.query(`UPDATE basket_product_type_package   SET 
      //                 //   product_plan_id = ? ,	package_product_list_id = ?,type_product_id = ?,count = ? 
      //                 //   WHERE basket_product_type_package_id  = ? `,
      //                 //   rowGetId[0].basket_product_type_package_id)
      //               } 
      //           }else{
      //               const dateinfor =item.date_use ? 
      //               new Date(item.date_use) : null;
      //               const formattedDateinFor = dateinfor ? dateinfor.toISOString().split("T")[0] : null; // Format to YYYY-MM-DD if date exists
      //               const [newProducts] =  await pool.query(
      //                 `INSERT INTO basket_product_package (basket_product_id,package_product_id,
      //                 product_id,form_id, created_at, updated_at,price,day,date_use,time)
      //                         VALUES (?, ?, ?, ?, NOW(), NOW(), ?, ?, ?, ?)`,
      //                 [
      //                  rowCheckinCart[0].basket_product_id,
      //                  item.package_product_id,
      //                  item.products_id,
      //                  item.form_id,
      //                  item.price,
      //                  item.day,
      //                 formattedDateinFor,
      //                  item.time,
      //                ]
      //                   );
      //               for (const itemplan of item.plan_products) {
      //               await pool.query(
      //               `INSERT INTO basket_product_type_package (product_plan_id, type_product_id,
      //               count, created_at, updated_at,basket_product_package_id,day_use)
      //                       VALUES (?, ?, ?,  NOW(), NOW(),  ?, ?)`,
      //               [
      //                   itemplan.products_plans_id,
      //                   itemplan.type_product_id,
      //                   itemplan.count,
      //                   newProducts.insertId,
      //                   formattedDateinFor
      //                     ]
      //                   );
      //                 }

      //           }

      //         }
      //         res.status(200).json({message:"success for add cart in package",status:true})
      //       }
      //       else{
      //         res.status(404).json({message:"products not found in cart and in package",status:false})
      //       }
      //     }
      //     else{
      //       res.status(404).json({message:"package not found",status:false})
      //     }


      // } else {
      const insertBasketQuery = `
          INSERT INTO basket_product
          (user_id, product_id, from_id, status_check_can_be_booking, package_product_id, trip_planner_id, created_at, updated_at, day, date_use, time)
          VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW(), ?, ?, ?)`;
      const [newBasket] = await pool.query(insertBasketQuery, [
        body.user_id,
        body.product_id,
        body.form,
        body.status_check_can_be_booking,
        body.package_product_id,
        body.trip_planner_id,
        body.day,
        body.date_use,
        body.time,
      ]);
      if (newBasket.affectedRows > 0) {
        for (const itemproducts of body.productsList) {
          const dateinfor = itemproducts.date_use ? new Date(itemproducts.date_use) : null;
          const formattedDateinFor = dateinfor ? dateinfor.toISOString().split("T")[0] : null; // Format to YYYY-MM-DD if date exists
          const [newProducts] = await pool.query(
            `INSERT INTO basket_product_package (basket_product_id,package_product_id,
                  product_id,form_id, created_at, updated_at,price,day,date_use,time)
                          VALUES (?, ?, ?, ?, NOW(), NOW(), ?, ?, ?, ?)`,
            [
              newBasket.insertId,
              itemproducts.package_product_id,
              itemproducts.products_id,
              itemproducts.form_id,
              itemproducts.price,
              itemproducts.day,
              formattedDateinFor,
              itemproducts.time,
            ]
          );
          for (const item of itemproducts.plan_products) {
            await pool.query(
              `INSERT INTO basket_product_type_package (product_plan_id, type_product_id,
                count, created_at, updated_at,basket_product_package_id,	package_product_list_id,day_use)
                        VALUES (?, ?, ?, NOW(), NOW(), ?, ?, ?)`,
              [
                item.products_plans_id,
                item.type_product_id,
                item.count,
                newProducts.insertId,
                item.package_product_list_id,
                formattedDateinFor
              ]
            );
          }
        }


        res.status(200).json({ massage: "success to Insert", status: true })
      }


      // }

    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  BasketProductTripplanner: async (req, res) => {
    try {
      const { user_id, trip_planner_id } = req.body;

      // Validation for required fields
      if (
        !user_id ||
        !trip_planner_id
      ) {
        return res.status(400).json({
          error: "Invalid data: Missing user_id, trip_planner_id",
        });
      }

      // Check basket product limit for the user
      const [existingBasket] = await pool.query(
        `SELECT COUNT(*) AS basketCount FROM basket_product WHERE user_id = ?`,
        [user_id]
      );

      if (existingBasket[0].basketCount >= 30) {
        return res.status(400).json({ error: "Basket product limit reached" });
      }

      //Find trip detail and products
      let exitingTrip
      let existingTripProducts
      [exitingTrip] = await pool.query(`
        SELECT * FROM trip_planner WHERE trip_planner_id = ?
      `, [trip_planner_id]);

      if (exitingTrip.length > 0) {
        const [trip_popular_products] = await pool.query(`
            SELECT products_id, products_plans_id FROM trip_planner_popular_product WHERE trip_planner_id = ?
          `, [trip_planner_id]);

        const [trip_products] = await pool.query(`
            SELECT products_id, products_plans_id FROM trip_planner_product WHERE trip_planner_id = ?
          `, [trip_planner_id]);

        const [trip_other_products] = await pool.query(`
            SELECT products_id, products_plans_id FROM trip_planner_product_other WHERE trip_planner_id = ?
          `, [trip_planner_id]);

        existingTripProducts = [...trip_popular_products, ...trip_products, ...trip_other_products];
      }

      if (exitingTrip && exitingTrip.length > 0 && existingTripProducts && existingTripProducts.length > 0) {
        const [result] = await pool.query(`
        INSERT INTO basket_product (user_id, trip_planner_id, created_at, updated_at)
        VALUES (?, ?, NOW(), NOW())
      `, [user_id, trip_planner_id])

        //if result got inserted
        if (result.affectedRows > 0) {
          const basket_product_id = result.insertId;
          const uniqueTripProducts = {};
          for (const item of existingTripProducts) {
            const [product] = await pool.query(`
                SELECT type_form_linktivity, source FROM products WHERE products_id = ?
              `, [item.products_id]);
            item.type_form_linktivity = product[0].type_form_linktivity;
            item.source = product[0].source

            if (item.source !== "jtr" && item.source !== "vacay" && item.source !== "airalo") {
              const [product_plans] = await pool.query(`
                SELECT products_plans.products_plans_id, sub_type_product.type_product_id, products_plans.day
                FROM products_plans 
                JOIN sub_type_product ON sub_type_product.name = products_plans.name 
                WHERE products_plans.products_id = ?
              `, [item.products_id]);
              item.selected_plan = product_plans.filter((e) => parseInt(e.products_plans_id) === parseInt(item.products_plans_id))[0];
              item.all_plans = product_plans.filter((e) => e.day === item.selected_plan.day).map((e) => (
                { ...e, count: parseInt(e.products_plans_id) === parseInt(item.products_plans_id) ? exitingTrip[0].number_count : 0 }
              ));
            }
            else {
              const [product_plans] = await pool.query(`
                  SELECT products_plans.products_plans_id, sub_type_product.type_product_id, products_plans.day
                  FROM products_plans 
                  JOIN sub_type_product ON sub_type_product.name = products_plans.name 
                  WHERE products_plans.products_plans_id = ?
                `, [item.products_plans_id]);

              item.selected_plan = product_plans.filter((e) => parseInt(e.products_plans_id) === parseInt(item.products_plans_id))[0] || null;
              item.all_plans = product_plans.filter((e) => e.day === item.selected_plan.day).map((e) => (
                { ...e, count: parseInt(e.products_plans_id) === parseInt(item.products_plans_id) ? exitingTrip[0].number_count : 0 }
              ));
            }

            // Group by `products_id` and `selected_plan.day`
            const uniqueKey = `${item.products_id}-${item.selected_plan?.day}`;
            if (!uniqueTripProducts[uniqueKey]) {
              uniqueTripProducts[uniqueKey] = item;
            } else {
              const existing = uniqueTripProducts[uniqueKey];
              // Consolidate counts in `all_plans`
              item.all_plans.forEach((plan) => {
                const existingPlan = existing.all_plans.find(
                  (p) => p.products_plans_id === plan.products_plans_id
                );
                if (existingPlan) {
                  existingPlan.count += plan.count;
                } else {
                  existing.all_plans.push(plan);
                }
              });
            }
          }
          const consolidatedTripProducts = Object.values(uniqueTripProducts);


          for (const item of consolidatedTripProducts) {
            if (item.source !== "jtr") {
              //INSERT basket_product_tripplanner if not jtr
              const [result_basket_product_tripplanner] = await pool.query(`
                      INSERT INTO basket_product_tripplanner (basket_product_id, product_id, from_id, day)
                      VALUES (?, ?, ?, ?)
                    `,
                [basket_product_id, item.products_id, item.type_form_linktivity, item.selected_plan.day]
              );

              if (result_basket_product_tripplanner.affectedRows > 0) {
                const basket_product_tripplanner_id = result_basket_product_tripplanner.insertId;
                for (const sub_item of item.all_plans) {
                  //INSERT basket_product_tripplanner
                  const [result_basket_product_tripplanner] = await pool.query(`
                           INSERT INTO basket_product_type_tripplanner (basket_product_tripplanner_id, type_product_id, product_plan_id, count)
                           VALUES (?, ?, ?, ?)
                          `,
                    [basket_product_tripplanner_id, sub_item.type_product_id, sub_item.products_plans_id, sub_item.count]
                  );
                }
              }

            } else {
              //INSERT basket_product_tripplanner if not jtr
              const [result_basket_product_tripplanner] = await pool.query(`
                        INSERT INTO basket_product_tripplanner (basket_product_id, product_id, from_id, day)
                        VALUES (?, ?, ?, ?)
                      `,
                [basket_product_id, item.products_id, item.type_form_linktivity, null]
              );

              if (result_basket_product_tripplanner.affectedRows > 0) {
                const basket_product_tripplanner_id = result_basket_product_tripplanner.insertId;
                //INSERT basket_product_tripplanner
                const [result_basket_product_tripplanner_jtr] = await pool.query(`
                                INSERT INTO basket_product_type_tripplanner (basket_product_tripplanner_id, type_product_id, product_plan_id, count)
                                VALUES (?, ?, ?, ?)
                                `,
                  [basket_product_tripplanner_id, 6, null, exitingTrip[0].number_count]
                );
              }

            }
          }

        }

      }

      res.status(200).json({ message: "Basket product added successfully" });

    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  updateProductTripplannerJTR: async (req, res) => {
    try {
      const { basket_product_tripplanner_id, products_plans_id } = req.body;

      // Find `day` for the given `products_plans_id`
      const [rows] = await pool.query(
        `SELECT day FROM products_plans WHERE products_plans_id = ?`,
        [products_plans_id]
      );

      if (rows.length === 0) {
        return res.status(404).json({
          message: "Invalid product plan ID. No matching day found.",
        });
      }

      const day = rows[0].day;

      // Check if `basket_product_tripplanner` exists
      const [existingBasketProductTripplanner] = await pool.query(
        `SELECT * FROM basket_product_tripplanner WHERE basket_product_tripplanner_id = ?`,
        [basket_product_tripplanner_id]
      );

      const [existingBasketProductTypeTripplanner] = await pool.query(
        `SELECT * FROM basket_product_type_tripplanner WHERE basket_product_tripplanner_id = ?`,
        [basket_product_tripplanner_id]
      );

      if (
        existingBasketProductTripplanner.length === 0 ||
        existingBasketProductTypeTripplanner.length === 0
      ) {
        return res.status(404).json({
          message: "Tripplanner product not found. Please try again.",
        });
      }


      //Select date value from products_plans
      const [get_date_value] = await pool.query(`
        SELECT day FROM products_plans WHERE products_plans_id = ?
      `, [products_plans_id])
      const date_value = get_date_value[0].day;

      // Update `basket_product_tripplanner` with the new `day`
      const [result_update_basket_product_tripplanner] = await pool.query(
        `UPDATE basket_product_tripplanner SET day = ?, date_use = ? WHERE basket_product_tripplanner_id = ?`,
        [day, date_value, basket_product_tripplanner_id]
      );

      if (result_update_basket_product_tripplanner.affectedRows === 0) {
        return res.status(400).json({
          message: "Failed to update basket_product_tripplanner.",
        });
      }

      // Update `basket_product_type_tripplanner` with the new `product_plan_id`
      const [result_update_basket_product_type_tripplanner] = await pool.query(
        `UPDATE basket_product_type_tripplanner SET product_plan_id = ? WHERE basket_product_tripplanner_id = ?`,
        [products_plans_id, basket_product_tripplanner_id]
      );

      if (result_update_basket_product_type_tripplanner.affectedRows === 0) {
        return res.status(400).json({
          message: "Failed to update basket_product_type_tripplanner.",
        });
      }
      // Respond with success
      res.json({
        message: "Tripplanner's JTR plan updated successfully.",
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({
        error: "Internal server error",
      });
    }
  },
  updateProductTripplannerLinktivityDateAndTimeUse: async (req, res) => {
    try {
      const { basket_product_tripplanner_id, date_use, time } = req.body;

      // Validate input
      // if (!basket_product_tripplanner_id || !date_use || !time) {
      //   return res.status(400).json({
      //     message: "Missing required fields: basket_product_tripplanner_id, date_use, or time.",
      //   });
      // }

      // Check if the basket product exists
      const [rows] = await pool.query(
        `SELECT * FROM basket_product_tripplanner WHERE basket_product_tripplanner_id = ?`,
        [basket_product_tripplanner_id]
      );

      if (rows.length === 0) {
        return res.status(404).json({
          message: "Basket product tripplanner ID not found.",
        });
      }

      // Update date_use and time
      const [result] = await pool.query(
        `UPDATE basket_product_tripplanner SET date_use = ?, time = ? WHERE basket_product_tripplanner_id = ?`,
        [date_use, time, basket_product_tripplanner_id]
      );

      if (result.affectedRows === 0) {
        return res.status(400).json({
          message: "Update failed. No rows were affected.",
        });
      }

      // Success response
      res.json({
        message: "Successfully updated basket product tripplanner.",
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({
        error: "Internal server error. Please try again later.",
      });
    }
  },
  manageCountProductTripplanner: async (req, res) => {
    try {
      const { status, basket_product_type_tripplanner_id } = req.body;

      //Check count in the db
      const [rows] = await pool.query(`SELECT * FROM basket_product_type_tripplanner WHERE basket_product_type_tripplanner_id = ?`, [basket_product_type_tripplanner_id]);

      if (rows.length === 0) {
        return res.status(404).json({ message: "Not found your basket_product_type_tripplanner_id" });
      }

      const count = rows[0].count;

      // 0 === ลบ
      if (status === 0) {
        if (count === 0) {
          return res.status(400).json({ message: "Your count number is 0 already, the system can not decrease the number" });
        }
        await pool.query(`
             UPDATE basket_product_type_tripplanner SET count = ? WHERE basket_product_type_tripplanner_id = ? 
          `, [count - 1, basket_product_type_tripplanner_id]);
      }

      // 1 === บวก
      if (status === 1) {
        if (count === 20) {
          return res.status(400).json({ message: "Your count number is 20 already, the system can not increase the number" });
        }
        await pool.query(`
            UPDATE basket_product_type_tripplanner SET count = ? WHERE basket_product_type_tripplanner_id = ? 
         `, [count + 1, basket_product_type_tripplanner_id]);
      }

      res.json({ message: "success" })

    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({
        error: "Internal server error",
      });
    }
  },
  manageCountProductPackage: async (req, res) => {
    try {
      const { status, basket_product_type_package_id } = req.body;
      //Check count in the db
      const [rows] = await pool.query(`SELECT * FROM basket_product_type_package WHERE basket_product_type_package_id = ?`, [basket_product_type_package_id]);

      if (rows.length === 0) {
        return res.status(404).json({ message: "Not found your basket_product_type_package_id" });
      }

      const count = rows[0].count;

      // 0 === ลบ
      if (status === 0) {
        if (count === 0) {
          return res.status(400).json({ message: "Your count number is 0 already, the system can not decrease the number" });
        }
        await pool.query(`
               UPDATE basket_product_type_package SET count = ? WHERE basket_product_type_package_id = ? 
            `, [count - 1, basket_product_type_package_id]);
      }

      // 1 === บวก
      if (status === 1) {
        if (count === 20) {
          return res.status(400).json({ message: "Your count number is 20 already, the system can not increase the number" });
        }
        await pool.query(`
              UPDATE basket_product_type_package SET count = ? WHERE basket_product_type_package_id = ? 
           `, [count + 1, basket_product_type_package_id]);
      }

      res.json({ message: "success" })
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({
        error: "Internal server error",
      });
    }
  },
  BasketProductDelete: async (req, res) => {
    try {
      const body = req.body;
      let deletedItems = []; // เพื่อเก็บรายการที่ถูกลบสำเร็จ
      let notDeletedItems = []; // เพื่อเก็บรายการที่ลบไม่สำเร็จ
      let basket_product = [];

      for (const item of body) {
        if (item.basket_product_id) {
          const [data] = await pool.query(
            `SELECT basket_product_type_id FROM basket_product_type WHERE basket_product_id = ?`,
            [item.basket_product_id]
          );
          // Delete basket_product
          const [rows] = await pool.query(
            `DELETE FROM basket_product WHERE basket_product_id = ?`,
            [item.basket_product_id]
          );

          //Check if this product is tripplanner
          const [check_tripplanner] = await pool.query(`
             SELECT trip_planner_id FROM basket_product WHERE basket_product_id = ?
          `, [item.basket_product_id]);
          if (check_tripplanner && check_tripplanner.length > 0 && check_tripplanner[0].trip_planner_id) {
            // Delete basket_product_tripplanner AND basket_product_type_tripplanner
            const [data_product_tripplanner] = await pool.query(
              `SELECT basket_product_tripplanner_id FROM basket_product_tripplanner WHERE basket_product_id = ?`,
              [item.basket_product_id]
            );
            // Delete basket_product_tripplanner
            await pool.query(
              `DELETE FROM basket_product_tripplanner WHERE basket_product_id = ?`,
              [item.basket_product_id]
            );
            // Delete basket_product_type_tripplanner
            if (data_product_tripplanner && data_product_tripplanner.length > 0) {
              for (const item1 of data_product_tripplanner) {
                await pool.query(
                  `DELETE FROM basket_product_type_tripplanner WHERE basket_product_tripplanner_id = ?`,
                  [item1.basket_product_tripplanner_id]
                );
              }
            }
          }
          const [check_package] = await pool.query(`
            SELECT package_product_id FROM basket_product WHERE basket_product_id = ?
         `, [item.basket_product_id]);
          if (check_package && check_package.length > 0 && check_package[0].package_product_id) {
            // Delete basket_product_package AND basket_product_type_package
            const [data_product_package] = await pool.query(
              `SELECT basket_product_package_id  FROM basket_product_package WHERE basket_product_id = ?`,
              [item.basket_product_id]
            );
            // Delete basket_product_tripplanner
            await pool.query(
              `DELETE FROM basket_product_package WHERE basket_product_id = ?`,
              [item.basket_product_id]
            );
            // Delete basket_product_type_tripplanner
            if (data_product_package && data_product_package.length > 0) {
              for (const item1 of data_product_package) {
                await pool.query(
                  `DELETE FROM basket_product_type_package WHERE basket_product_package_id = ?`,
                  [item1.basket_product_package_id]
                );
              }
            }
          }
          //   const [rowsOrder] = await pool.query(
          //     `DELETE FROM basket_order WHERE basket_product_id = ?`,
          //     [item.basket_product_id]
          //   );
          // Delete basket_product_type and associated travelers
          if (data.length > 0) {
            for (const item2 of data) {
              await pool.query(
                `DELETE FROM basket_product_type WHERE basket_product_type_id = ?`,
                [item2.basket_product_type_id]
              );
              await pool.query(
                `DELETE FROM basket_order_traveler WHERE basket_product_type_id = ?`,
                [item2.basket_product_type_id]
              );
            }
          }
          if (rows.affectedRows > 0 || rowsOrder.affectedRows > 0) {
            deletedItems.push(`basket product ID: ${item.basket_product_id}`);
          } else {
            notDeletedItems.push(
              `basket product ID: ${item.basket_product_id}`
            );
          }
        } else if (item.basket_product_type_id) {
          const [basketProduct] = await pool.query(
            `SELECT basket_product_id FROM basket_product_type WHERE basket_product_type_id = ?`,
            [item.basket_product_type_id]
          );
          // Delete basket_product_type
          const [rows] = await pool.query(
            `
                        DELETE FROM basket_product_type WHERE basket_product_type_id = ?
                    `,
            [item.basket_product_type_id]
          );

          const [OrderTraveler] = await pool.query(
            `
                        DELETE FROM basket_order_traveler WHERE basket_product_type_id = ?
                    `,
            [item.basket_product_type_id]
          );

          if (basketProduct.length > 0) {
            for (const list of basketProduct) {
              basket_product.push(list.basket_product_id);
            }
          }
          if (rows.affectedRows > 0 || OrderTraveler.affectedRows > 0) {
            deletedItems.push(
              `basket product type ID: ${item.basket_product_type_id}`
            );
          } else {
            notDeletedItems.push(
              `basket product type ID: ${item.basket_product_type_id}`
            );
          }
        }
        if (basket_product.length > 0) {
          for (const BasketID of basket_product) {
            const [data] = await pool.query(
              `SELECT basket_product_id FROM basket_product_type WHERE basket_product_id = ?`,
              [BasketID]
            );
            if (data.length == 0) {
              const [rows] = await pool.query(
                `DELETE FROM basket_product WHERE basket_product_id = ?`,
                [BasketID]
              );
            }
          }
        }
      }
      // ส่ง response หลังจากที่ลูปทั้งหมดเสร็จสิ้น
      if (deletedItems.length > 0) {
        res.status(200).json({
          success: true,
          message: "Deleted successfully",
          data: deletedItems,
          failed: notDeletedItems.length > 0 ? notDeletedItems : null,
        });
      } else {
        res.status(404).json({
          success: false,
          message: "No rows deleted",
          failed: notDeletedItems,
        });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error", details: error });
    }
  },
  BasketOrderGet: async (req, res) => {
    try {
      const { basket_product_id } = req.query;
      const [data] = await pool.query(
        `SELECT * FROM basket_order WHERE basket_product_id = ?`,
        [basket_product_id]
      );
      if (data.length === 0) {
        res.status(404).json({ success: false, error: "No data found" });
      } else {
        res.status(200).json({ success: true, data: data, total: data.length });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  BasketOrderAdd: async (req, res) => {
    try {
      const body = req.body;
      const [data] = await pool.query(
        `
                INSERT INTO basket_order 
                (basket_product_id, prefix, firstname, lastname, phone_number, email, address, district_id, amphur_id, province_id, country_id, postal_code, tracking, price, vat_price, sum_price, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
            `,
        [
          body.basket_product_id,
          body.prefix,
          body.firstname,
          body.lastname,
          body.phone_number,
          body.email,
          body.address,
          body.district_id,
          body.amphur_id,
          body.province_id,
          body.country_id,
          body.postal_code,
          body.tracking,
          body.price,
          body.vat_price,
          body.sum_price,
        ]
      );
      if (data.affectedRows === 0) {
        res
          .status(404)
          .json({ success: false, message: "No Data Add successfully" });
      } else {
        res
          .status(200)
          .json({ success: true, message: "Data Add successfully" });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  BasketOrderUpdate: async (req, res) => {
    try {
      const body = req.body;
      const [data] = await pool.query(
        `
            UPDATE basket_order 
                SET 
                prefix = ?, 
                firstname = ?, 
                lastname = ?, 
                phone_number = ?, 
                email = ?, 
                address = ?, 
                district_id = ?, 
                amphur_id = ?, 
                province_id = ?, 
                country_id = ?, 
                postal_code = ?, 
                tracking = ?, 
                price = ?, 
                vat_price = ?, 
                sum_price = ?, 
                updated_at = NOW()
            WHERE basket_order_id = ?
            `,
        [
          body.prefix,
          body.firstname,
          body.lastname,
          body.phone_number,
          body.email,
          body.address,
          body.district_id,
          body.amphur_id,
          body.province_id,
          body.country_id,
          body.postal_code,
          body.tracking,
          body.price,
          body.vat_price,
          body.sum_price,
          body.basket_order_id,
        ]
      );
      if (data.affectedRows === 0) {
        res
          .status(404)
          .json({ success: false, message: "No Update Data Successfully" });
      } else {
        res
          .status(200)
          .json({ success: true, message: "Update Data Successfully" });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  BasketOrderTravelerGet: async (req, res) => {
    try {
      const { basket_product_type_id } = req.query;
      const [data] = await pool.query(
        `SELECT * FROM basket_order_traveler WHERE basket_product_type_id = ?`,
        [basket_product_type_id]
      );
      if (data.length === 0) {
        res.status(404).json({ success: false, error: "No data found" });
      } else {
        res.status(200).json({ success: true, data: data, total: data.length });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  BasketOrderTravelerAdd: async (req, res) => {
    try {
      const body = req.body;
      const [data] = await pool.query(
        `
                INSERT INTO basket_order_traveler 
                (basket_product_type_id, type, prefix, firstname, lastname, gender, birthday, day_use, time_use, day_departure, passport, address, district_id, amphur_id, province_id,country_id,postal_code,nationality_of_passport_holder, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, NOW())
            `,
        [
          body.basket_product_type_id,
          body.type,
          body.prefix,
          body.firstname,
          body.lastname,
          body.gender,
          body.birthday,
          body.day_use,
          body.time_use,
          body.day_departure,
          body.passport,
          body.address,
          body.district_id,
          body.amphur_id,
          body.province_id,
          body.country_id,
          body.postal_code,
          body.nationality_of_passport_holder,
        ]
      );
      if (data.affectedRows === 0) {
        res
          .status(404)
          .json({ success: false, message: "No Data Add Successfully" });
      } else {
        res
          .status(200)
          .json({ success: true, message: "Data Add Successfully" });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  BasketOrderTravelerUpdate: async (req, res) => {
    try {
      const body = req.body;
      const [data] = await pool.query(
        `
            UPDATE basket_order_traveler 
                SET
                type = ?,
                prefix = ?,
                firstname = ?,
                lastname = ?,
                gender = ?,
                birthday = ?,
                day_use = ?,
                time_use = ?,
                day_departure = ?,
                passport = ?,
                address = ?,
                district_id = ?,
                amphur_id = ?,
                province_id = ?,
                country_id = ?,
                postal_code = ?,
                nationality_of_passport_holder = ?,
                updated_at = NOW()
            WHERE
                basket_order_traveler_id = ?
            `,
        [
          body.type,
          body.prefix,
          body.firstname,
          body.lastname,
          body.gender,
          body.birthday,
          body.day_use,
          body.time_use,
          body.day_departure,
          body.passport,
          body.address,
          body.district_id,
          body.amphur_id,
          body.province_id,
          body.country_id,
          body.postal_code,
          body.nationality_of_passport_holder,
          body.basket_order_traveler_id,
        ]
      );
      if (data.affectedRows === 0) {
        res
          .status(404)
          .json({ success: false, message: "No Update Data Successfully" });
      } else {
        res
          .status(200)
          .json({ success: true, message: "Update Data Successfully" });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  BasketaddtripplannerStep1: async (req, res) => {
    try {
      const {
        name,
        user_id,
        highlights,
        detail,
        number_count,
        budget,
        number_child,
        number_adult,
        destinations,
      } = req.body;

      const [rows] = await pool.query(
        `SELECT * FROM basket_trip_planner WHERE user_id = ?`,
        [user_id]
      );

      if (rows.length === 0) {
        const [result] = await pool.query(
          `INSERT INTO basket_trip_planner (name, user_id, highlights, detail, number_count, budget, number_child, number_adult, created_at, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [
            name,
            user_id,
            highlights,
            detail,
            number_count,
            budget,
            number_child,
            number_adult,
          ]
        );
        const basket_trip_planner_id = result.insertId;

        for (const destination of destinations) {
          const [destinationResult] = await pool.query(
            `INSERT INTO basket_trip_planner_list (basket_trip_planner_id, day, province_trip_id, start_date, end_date, created_at, updated_at)
                         VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
            [
              basket_trip_planner_id,
              destination.day,
              destination.province,
              destination.dateRange[0],
              destination.dateRange[1],
            ]
          );
        }

        res.json({
          basket_trip_planner_id: basket_trip_planner_id,
          name: name,
          user_id: user_id,
          highlights: highlights,
          detail: detail,
          number_count: number_count,
          budget: budget,
          number_child: number_child,
          number_adult: number_adult,
          destinations: destinations,
        });
      } else {
        res
          .status(400)
          .json({ message: "User already has a trip planner in the basket." });
      }
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },

  Addbaskettripplannerstep1destinations: async (req, res) => {
    try {
      const { basket_trip_planner_id, destinations } = req.body;

      if (!destinations || destinations.length === 0) {
        return res.status(400).json({ message: "No destinations provided." });
      }

      const insertedDestinations = [];

      for (const destination of destinations) {
        const [destinationResult] = await pool.query(
          `INSERT INTO basket_trip_planner_list (basket_trip_planner_id, day, province_trip_id, start_date, end_date, created_at, updated_at)
                     VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
          [
            basket_trip_planner_id,
            destination.day,
            destination.province,
            destination.dateRange[0],
            destination.dateRange[1],
          ]
        );
        insertedDestinations.push({
          basket_trip_planner_list_id: destinationResult.insertId,
          ...destination,
        });
      }

      res.json({
        message: "Destinations added successfully.",
        basket_trip_planner_id: basket_trip_planner_id,
        destinations: insertedDestinations,
      });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },

  Updatebaskettripplannerstep1destinations: async (req, res) => {
    try {
      const {
        basket_trip_planner_list_id,
        day,
        province_trip_id,
        start_date,
        end_date,
      } = req.body;

      if (
        !basket_trip_planner_list_id ||
        !day ||
        !province_trip_id ||
        !start_date ||
        !end_date
      ) {
        return res.status(400).json({ message: "All fields are required." });
      }

      // Update the destination in the basket_trip_planner_list table
      const [result] = await pool.query(
        `UPDATE basket_trip_planner_list
                 SET day = ?, province_trip_id = ?, start_date = ?, end_date = ?, updated_at = NOW()
                 WHERE basket_trip_planner_list_id = ?`,
        [
          day,
          province_trip_id,
          start_date,
          end_date,
          basket_trip_planner_list_id,
        ]
      );

      if (result.affectedRows > 0) {
        res.json({ message: "Destination updated successfully." });
      } else {
        res.status(404).json({ message: "Destination not found." });
      }
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },

  Deletebaskettripplannerstep1destinations: async (req, res) => {
    try {
      const { basket_trip_planner_id, basket_trip_planner_list_id } = req.body;

      const [result] = await pool.query(
        `DELETE FROM basket_trip_planner_list WHERE basket_trip_planner_id = ? AND basket_trip_planner_list_id = ?`,
        [basket_trip_planner_id, basket_trip_planner_list_id]
      );

      if (result.affectedRows > 0) {
        res.json({
          message: "Destination deleted successfully.",
          basket_trip_planner_id: basket_trip_planner_id,
          basket_trip_planner_list_id: basket_trip_planner_list_id,
        });
      } else {
        res.status(404).json({ message: "Destination not found." });
      }
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  Deletebaskettripplanner: async (req, res) => {
    try {
      const { user_id } = req.body;

      // First, fetch the basket_trip_planner_id (which is actually 'id') for the given user_id
      const [selectResult] = await pool.query(
        `SELECT basket_trip_planner_id FROM basket_trip_planner WHERE user_id = ?`,
        [user_id]
      );

      if (selectResult.length === 0) {
        return res
          .status(404)
          .json({ message: "No trip planner found for this user." });
      }

      const basket_trip_planner_id = selectResult[0].basket_trip_planner_id; // Corrected this line

      // Delete associated records from related tables
      await pool.query(
        `DELETE FROM basket_trip_planner_list WHERE basket_trip_planner_id = ?`,
        [basket_trip_planner_id]
      );

      await pool.query(
        `DELETE FROM basket_trip_planner_list_detail WHERE basket_trip_planner_id = ?`,
        [basket_trip_planner_id]
      );

      await pool.query(
        `DELETE FROM basket_trip_planner_product WHERE basket_trip_planner_id = ?`,
        [basket_trip_planner_id]
      );

      // Finally, delete the trip planner
      const [deleteResult] = await pool.query(
        `DELETE FROM basket_trip_planner WHERE user_id = ?`,
        [user_id]
      );

      if (deleteResult.affectedRows > 0) {
        res.json({
          message: "Trip planner and associated data deleted successfully.",
          basket_trip_planner_id,
        });
      } else {
        res.status(404).json({ message: "Trip planner not found." });
      }
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  InsertbasketOrderTraveler: async (req, res) => {
    try {
      const { user_id } = req.params;

      const { booker, travelers } = req.body;

      // Check for existing basket orders
      const [existing] = await pool.query(
        `SELECT * FROM basket_order WHERE user_id = ?`,
        [user_id]
      );

      if (existing.length > 0) {
        // Delete existing basket orders
        await pool.query("DELETE FROM basket_order WHERE user_id = ?", [
          user_id,
        ]);

        // Loop through existing orders to delete associated travelers
        for (const item of existing) {
          await pool.query(
            "DELETE FROM basket_order_traveler WHERE basket_order_id = ?",
            [item.basket_order_id]
          );
        }
      }

      // Insert the booker into the basket_order table
      const result = await pool.query(
        `INSERT INTO basket_order (user_id, traveler_id, created_at, updated_at) 
                    VALUES (?, ?, NOW(), NOW())`,
        [user_id, booker.traveler_id]
      );

      if (result[0].insertId) {
        // Loop through each traveler group and insert them into the basket_order_traveler table
        for (const item of travelers) {
          if (item.basket_product_type_id) {
            await pool.query(
              `INSERT INTO basket_order_traveler (basket_product_type_id, basket_order_id, traveler_id, created_at, updated_at) 
                            VALUES (?, ?, ?, NOW(), NOW())`,
              [item.basket_product_type_id, result[0].insertId, item.traveler_id]
            );
          } else if (item.basket_product_type_tripplanner_id) {
            await pool.query(
              `INSERT INTO basket_order_traveler (basket_product_type_tripplanner_id, basket_order_id, traveler_id, created_at, updated_at) 
                            VALUES (?, ?, ?, NOW(), NOW())`,
              [item.basket_product_type_tripplanner_id, result[0].insertId, item.traveler_id]
            );
          } else if (item.basket_product_type_package_id) {
            await pool.query(
              `INSERT INTO basket_order_traveler (basket_product_type_package_id, basket_order_id, traveler_id, created_at, updated_at) 
                            VALUES (?, ?, ?, NOW(), NOW())`,
              [item.basket_product_type_package_id, result[0].insertId, item.traveler_id]
            );
          } else {
            return res.status(400).json({ message: "Sent Data is invalid, please try again" })
          }
        }
      } else {
        return res.status(400).json("The system cannot update booker");
      }

      res.status(200).json("Travelers inserted successfully");
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  checkPaymentPermission: async (req, res) => {
    try {
      const { user_id } = req.params;
      const { product_type_array } = req.body;

      const [booker] = await pool.query(
        "SELECT * FROM basket_order WHERE user_id = ?",
        [user_id]
      );

      if (booker.length === 0) {
        return res.status(404).json("traveler not found");
      }

      let pass = true;
      for (const item of product_type_array) {
        // product_type_array.product_type_id
        if (item.basket_product_type_id) {
          const [is_traveler_normal_existing] = await pool.query(
            `
          SELECT * FROM basket_order_traveler 
          WHERE basket_order_id = ? AND basket_product_type_id = ?
          `,
            [booker[0].basket_order_id, item.basket_product_type_id]
          );
          // check if here is the traveler
          if (is_traveler_normal_existing.length === 0) {
            // console.log("basket_product_type_id :", item.basket_product_type_id);
            pass = false;
          }
        } else if (item.basket_product_type_tripplanner_id) {
          const [is_traveler_tripplanner_existing] = await pool.query(
            `
            SELECT * FROM basket_order_traveler 
            WHERE basket_order_id = ? AND basket_product_type_tripplanner_id = ?
            `,
            [booker[0].basket_order_id, item.basket_product_type_tripplanner_id]
          );
          // check if here is the traveler
          if (is_traveler_tripplanner_existing.length === 0) {
            // console.log("basket_product_type_tripplanner_id : ", item.basket_product_type_tripplanner_id);
            pass = false;
          }
        } else if (item.basket_product_type_package_id) {
          const [is_traveler_package_existing] = await pool.query(
            `
            SELECT * FROM basket_order_traveler 
            WHERE basket_order_id = ? AND basket_product_type_package_id = ?
            `,
            [booker[0].basket_order_id, item.basket_product_type_package_id]
          );
          // check if here is the traveler
          if (is_traveler_package_existing.length === 0) {
            // console.log("basket_product_type_package_id : ", item.basket_product_type_package_id);
            pass = false;
          }
        } else {
          pass = false;
        }
      }

      if (pass) {
        res.json({ status: "success" });
      } else {
        res.json({ status: "fail" });
      }
    } catch (error) {
      console.error("Error:", error);
      res.status(500).json({ error: "Internal Server Error" });
    }
  },
  saveOrder: async (req, res) => {
    try {
      const {
        user_id,
        channel_code,
        sum_price,
        coupon_id,
        coupons_price,
        coupons_price_vat,
      } = req.body;

      const [basket_order] = await pool.query(
        `SELECT 
                    basket_order.*, 
                    basket_order.traveler_id AS order_traveler_id,
                    users_applications_travelers.*, 
                    users_applications_travellers_address.*, 
                    users_applications_travelers_contact.*, 
                    users_applications_travelers_authentication.*
                FROM basket_order
                LEFt JOIN users_applications_travelers 
                    ON basket_order.traveler_id = users_applications_travelers.traveler_id
                LEFt JOIN users_applications_travellers_address 
                    ON basket_order.traveler_id = users_applications_travellers_address.traveler_id
                LEFt JOIN users_applications_travelers_contact 
                    ON basket_order.traveler_id = users_applications_travelers_contact.traveler_id
                LEFt JOIN users_applications_travelers_authentication 
                    ON basket_order.traveler_id = users_applications_travelers_authentication.traveler_id
                WHERE basket_order.user_id = ?`,
        [user_id]
      );
      // console.log("saveOrder body: ",basket_order);
    // Check if the basket order exists
      if (basket_order.length === 0) {
        return res
          .status(404)
          .json({ message: "There is no basket_order now" });
      } 
 
      const order = {
        traveler_id: basket_order[0].order_traveler_id,
        firstname: basket_order[0].firstname,
        lastname: basket_order[0].lastname, 
        email: basket_order[0].email,
        phone_number: basket_order[0].tel,
        prefix: basket_order[0].prefix_id,
        address: basket_order[0].address,
        gender: basket_order[0].gender_id,
        province_id: basket_order[0].province_id,
        amphur_id: basket_order[0].amphur_id,
        district_id: basket_order[0].district_id,
        postal_code: basket_order[0].postal_code,
        Installment_payment: 0 ,
        channel_code: channel_code,
        sum_price: sum_price,
        coupon_id: coupon_id,
        price: null,
      };

      const [basket_product] = await pool.query(
        `SELECT 
                    basket_product.basket_product_id,
                    basket_product.trip_planner_id,
                    products.product_name
                FROM basket_product
                LEFT JOIN products ON
                    basket_product.product_id = products.products_id
                WHERE basket_product.user_id = ?`,
        [user_id]
      );

      for (const product of basket_product) {
        //Select basket_product_type0
        if (!product.trip_planner_id) {
          const [basket_product_types] = await pool.query(
            `SELECT * FROM basket_product_type 
                  LEFT JOIN products_plans ON
                      basket_product_type.product_plan_id = products_plans.products_plans_id
                  LEFT JOIN sub_type_product
                      ON products_plans.name = sub_type_product.name
                  LEFT JOIN type_product
                      ON sub_type_product.type_product_id  = type_product.type_product_id 
                  WHERE basket_product_type.basket_product_id = ? AND basket_product_type.count > 0`,
            [product.basket_product_id]
          );
          product.basket_product_types = basket_product_types;
        }
      }
  
      // //ทำถึงตรงนี้ เดี๊ยวทำต่อตอนนี้คิดไม่ออก -__-
      // //Travelers ของคนที่ไม่ใช่ Tripplanner
      let basket_travelers
      const [basket_travelers_normal] = await pool.query(
        `SELECT 
                    basket_order_traveler.*,
                    users_applications_travelers.*, 
                    users_applications_travellers_address.*, 
                    users_applications_travelers_contact.*, 
                    users_applications_travelers_authentication.*,
                    genders.*,
                    products_plans.*,
                    basket_product_type.*,
                    basket_product.basket_product_id,
                    basket_product.user_id,
                    basket_product.product_id,
                    basket_product.from_id,
                    basket_product.status_check_can_be_booking,
                    basket_product.package_product_id,
                    basket_product.trip_planner_id,
                    basket_product.day,
                    basket_product.date_use,
                    basket_product.time,
                    basket_product.time_start_flight,
                    basket_product.time_end_flight,
                    basket_product.outbound_flight,
                    basket_product.hotel_check_in,
                    basket_product.hotel_check_out,
                    basket_product.guest_number,
                    type_product.name AS type,
                    form_product.*,
                    basket_order_traveler.day_use AS day_use,
                    basket_order_traveler.time_use AS time_use,
                    products.id_api as id_api,
                    products_plans.hotels_plans_id as hotel_plans_id,
                    products.promotion_start_date,
                    products.promotion_start_time,
                    products.promotion_end_date,
                    products.promotion_end_time,
                    products.source,
                    sub_type_product.sub_type_product_id,
                    sub_type_product.name AS type_en,
                    (SELECT 
                    COALESCE(
                      MAX(CASE WHEN pp.promotion_type = 'buy1get1' THEN 'buy1get1' END),
                      MIN(NULLIF(pp.promotion_type, 'none')),
                      NULLIF(basket_product.promotion_type, 'none'),
                      'none'
                    )
                    FROM basket_product_type pp
                    WHERE pp.basket_product_id = basket_product.basket_product_id
                      ) AS final_promotion,
                      (
                        SELECT 
                          CASE
                            WHEN COUNT(*) > 0 AND SUM(CASE WHEN pp.promotion_type != 'none' THEN 1 ELSE 0 END) > 0 THEN 'plan'
                            WHEN basket_product.promotion_type != 'none' THEN 'product'
                            ELSE 'none'
                          END
                        FROM basket_product_type pp
                        WHERE pp.basket_product_id = basket_product.basket_product_id
                      ) AS promotion_source
                FROM basket_order_traveler
                    LEFT JOIN users_applications_travelers 
                        ON basket_order_traveler.traveler_id = users_applications_travelers.traveler_id
                    LEFT JOIN users_applications_travellers_address 
                        ON basket_order_traveler.traveler_id = users_applications_travellers_address.traveler_id
                    LEFT JOIN users_applications_travelers_contact 
                        ON basket_order_traveler.traveler_id = users_applications_travelers_contact.traveler_id
                    LEFT JOIN users_applications_travelers_authentication 
                        ON basket_order_traveler.traveler_id = users_applications_travelers_authentication.traveler_id
                    LEFT JOIN genders 
                        ON users_applications_travelers.gender_id = genders.genders_id
                    LEFT JOIN basket_product_type
                        ON basket_order_traveler.basket_product_type_id = basket_product_type.basket_product_type_id
                    LEFT JOIN products_plans
                        ON basket_product_type.product_plan_id = products_plans.products_plans_id
                    LEFT JOIN products
                        ON products.products_id = products_plans.products_id
                    LEFT JOIN sub_type_product
                        ON products_plans.name = sub_type_product.name
                    LEFT JOIN type_product
                        ON sub_type_product.type_product_id  = type_product.type_product_id 
                    LEFT JOIN basket_product
                        ON basket_product_type.basket_product_id = basket_product.basket_product_id
                    LEFT JOIN form_product
                        ON basket_product.from_id = form_product.form_product_id 
                WHERE basket_order_traveler.basket_order_id = ?
                AND basket_product_type.basket_product_type_id IS NOT NULL
                AND basket_product.trip_planner_id IS NULL
                `,
        [basket_order[0].basket_order_id]
      );

      //ของ Tripplanner
      const [basket_travelers_tripplanner] = await pool.query(
        `SELECT 
                    basket_order_traveler.*,
                    users_applications_travelers.*, 
                    users_applications_travellers_address.*, 
                    users_applications_travelers_contact.*, 
                    users_applications_travelers_authentication.*,
                    genders.*,
                    products_plans.*,
                    basket_product_type_tripplanner.*,
                    basket_product_tripplanner.*,
                    basket_product.trip_planner_id,
                    type_product.name AS type,
                    form_product.*,
                    basket_order_traveler.day_use AS day_use,
                    basket_order_traveler.time_use AS time_use,
                    products.promotion_start_date,
                    products.promotion_start_time,
                    products.promotion_end_date,
                    products.promotion_end_time,
                    products.source,
                    sub_type_product.sub_type_product_id,
                    sub_type_product.name AS type_en
                FROM basket_order_traveler
                    LEFT JOIN users_applications_travelers 
                        ON basket_order_traveler.traveler_id = users_applications_travelers.traveler_id
                    LEFT JOIN users_applications_travellers_address 
                        ON basket_order_traveler.traveler_id = users_applications_travellers_address.traveler_id
                    LEFT JOIN users_applications_travelers_contact 
                        ON basket_order_traveler.traveler_id = users_applications_travelers_contact.traveler_id
                    LEFT JOIN users_applications_travelers_authentication 
                        ON basket_order_traveler.traveler_id = users_applications_travelers_authentication.traveler_id
                    LEFT JOIN genders 
                        ON users_applications_travelers.gender_id = genders.genders_id
                    LEFT JOIN basket_product_type_tripplanner
                        ON basket_order_traveler.basket_product_type_tripplanner_id = basket_product_type_tripplanner.basket_product_type_tripplanner_id
                    LEFT JOIN products_plans
                        ON basket_product_type_tripplanner.product_plan_id = products_plans.products_plans_id
                    LEFT JOIN products
                        ON products.products_id = products_plans.products_id
                    LEFT JOIN sub_type_product
                        ON products_plans.name = sub_type_product.name
                    LEFT JOIN type_product
                        ON sub_type_product.type_product_id  = type_product.type_product_id 
                    LEFT JOIN basket_product_tripplanner
                        ON basket_product_tripplanner.basket_product_tripplanner_id = basket_product_type_tripplanner.basket_product_tripplanner_id
                    LEFT JOIN basket_product
                        ON basket_product.basket_product_id = basket_product_tripplanner.basket_product_id
                    LEFT JOIN form_product
                        ON basket_product.from_id = form_product.form_product_id 
                WHERE basket_order_traveler.basket_order_id = ?
                AND basket_product_type_tripplanner.basket_product_type_tripplanner_id IS NOT NULL
                AND basket_product.trip_planner_id IS NOT NULL
                `,
        [basket_order[0].basket_order_id]
      );

      //ของ Package
      const [basket_travelers_package] = await pool.query(
        `SELECT 
                    basket_order_traveler.*,
                    users_applications_travelers.*, 
                    users_applications_travellers_address.*, 
                    users_applications_travelers_contact.*, 
                    users_applications_travelers_authentication.*,
                    genders.*,
                    products_plans.*,
                    basket_product_type_package.*,
                    basket_product_package.*,
                    basket_product.package_product_id,
                    type_product.name AS type,
                    form_product.*,
                    basket_order_traveler.day_use AS day_use,
                    basket_order_traveler.time_use AS time_use,
                    products.promotion_start_date,
                    products.promotion_start_time,
                    products.promotion_end_date,
                    products.promotion_end_time,
                    products.source,
                    products.id_api as id_api,
                    products_plans.hotels_plans_id as hotel_plans_id,
                    sub_type_product.sub_type_product_id,
                    sub_type_product.name AS type_en
                FROM basket_order_traveler
                    LEFT JOIN users_applications_travelers 
                        ON basket_order_traveler.traveler_id = users_applications_travelers.traveler_id
                    LEFT JOIN users_applications_travellers_address 
                        ON basket_order_traveler.traveler_id = users_applications_travellers_address.traveler_id
                    LEFT JOIN users_applications_travelers_contact 
                        ON basket_order_traveler.traveler_id = users_applications_travelers_contact.traveler_id
                    LEFT JOIN users_applications_travelers_authentication 
                        ON basket_order_traveler.traveler_id = users_applications_travelers_authentication.traveler_id
                    LEFT JOIN genders 
                        ON users_applications_travelers.gender_id = genders.genders_id
                    LEFT JOIN basket_product_type_package
                        ON basket_order_traveler.basket_product_type_package_id = basket_product_type_package.basket_product_type_package_id
                    LEFT JOIN products_plans
                        ON basket_product_type_package.product_plan_id = products_plans.products_plans_id
                    LEFT JOIN products
                        ON products.products_id = products_plans.products_id
                    LEFT JOIN sub_type_product
                        ON products_plans.name = sub_type_product.name
                    LEFT JOIN type_product
                        ON sub_type_product.type_product_id  = type_product.type_product_id 
                    LEFT JOIN basket_product_package
                        ON basket_product_package.basket_product_package_id = basket_product_type_package.basket_product_package_id
                    LEFT JOIN basket_product
                        ON basket_product.basket_product_id = basket_product_package.basket_product_id
                    LEFT JOIN form_product
                        ON basket_product.from_id = form_product.form_product_id 
                WHERE basket_order_traveler.basket_order_id = ?
                AND basket_product_type_package.basket_product_type_package_id IS NOT NULL
                AND basket_product.package_product_id IS NOT NULL
                `,
        [basket_order[0].basket_order_id]
      );

      basket_travelers = [...basket_travelers_normal, ...basket_travelers_tripplanner, ...basket_travelers_package];

      const adjustedTravelers = basket_travelers.map((traveler) => {
        const flashSalePrice = check_flashsale(traveler)
          ? traveler.flash_sale_price
          : "0.00";

        // Determine the final price with parseFloat for comparison
        const price =
          parseFloat(flashSalePrice) > 0
            ? flashSalePrice
            : parseFloat(traveler.price) > 0
              ? traveler.price
              : traveler.initial_price;

        // Return the updated traveler object with the adjusted price and flash sale status
        return {
          ...traveler,
          flash_sale_price: flashSalePrice, // Update flash sale price based on promotion period
          // ใช้ moment ในการคำนวณจำนวนคืนระหว่าง check-in และ check-out
          product_price: traveler.source === "hotel_hokuto"
            ? price * (
                (() => {
                  const moment = require("moment");
                  const checkIn = traveler.hotel_check_in ? moment(traveler.hotel_check_in, "YYYY-MM-DD") : null;
                  const checkOut = traveler.hotel_check_out ? moment(traveler.hotel_check_out, "YYYY-MM-DD") : null;
                  if (checkIn && checkOut && checkOut.isAfter(checkIn)) {
                    let nights = checkOut.diff(checkIn, "days");
                    // ถ้าจำนวนคืน < 1 ให้เป็น 1 คืน
                    if (nights < 1) nights = 1;
                    return nights;
                  }
                  return 1;
                })()
              )
            : price,
        };
      });
//  น่าจะมาแก้ตรงนี้ครับ 
      order.price = adjustedTravelers
        .map((e) => parseFloat(e.product_price))
        .reduce((a, b) => a + b, 0);
      const order_traveler = await Promise.all(adjustedTravelers.map(async (traveler) => {
        let result = {};
        // Type1 ระบุ เพศ-ชื่อ-นามสกุล (ภาษาอังกฤษ ตามหน้า passport)
        result.prefix = traveler.type1 === 1 ? traveler.prefix_id : null;
        result.firstname =
          traveler.type1 === 1 ? traveler.firstname_passport : null;
        result.lastname =
          traveler.type1 === 1 ? traveler.lastname_passport : null;
        result.gender = traveler.type1 === 1 ? traveler.name_th : null;
        // Type2 ระบุ วันเดือนปีเกิด
        result.birthday = traveler.type2 === 1 ? traveler.birthday : null;
        // Type3 ระบุ ระบุวันใช้งานจริง
        result.day_use = traveler.type3 === 1 ? traveler.date_use : null;
        // Tpye4 ระบุ วันเดินทางออกจากไทย
        result.day_departure =
          traveler.type4 === 1 ?  (traveler.source === 'customize' ? traveler.date_use : (traveler.day_departure? traveler.day_departure : null)) : null ;
        // Tpye5 ระบุ หมายเลขpassport
        result.passport = traveler.type5 === 1 ? traveler.passport : null;
        // Tpye6 ระบุ ประเทศ
        result.country =
          traveler.type6 === 1 ? traveler.country_passport_id : null;
        // Type7 ระบุ ที่อยู่
        result.province_id = traveler.type7 === 1 ? traveler.province_id : null;
        result.address = traveler.type7 === 1 ? traveler.address : null;
        result.amphur_id = traveler.type7 === 1 ? traveler.district_id : null;
        result.district_id =
          traveler.type7 === 1 ? traveler.sub_district_id : null;
        result.postal_code = traveler.type7 === 1 ? traveler.postal_code : null;
        // Type8 ระบุ ช่วงเวลา
        result.time_use = traveler.type8 === 1 ? turnToThaitime(traveler.time, traveler.date_use) : null;
        //อื่นๆที่จำเป็น
        result.basket_product_id = traveler.basket_product_id;
        // ถ้าเป็น Package จะทำการดึงราคาของ Package มาใช้แทน
        // ✅ Handle Package Product Price Correctly
        if (traveler.package_product_id) {
          const [package_list_data] = await pool.query(
            `SELECT package_product_list.*, package_product.final_discount 
        FROM package_product_list 
        JOIN package_product 
        ON package_product.package_product_id = package_product_list.package_product_id 
        WHERE package_product_list.package_product_id = ?`,
            [traveler.package_product_id]
          );

          if (package_list_data && package_list_data.length > 0) {
            const matchingPackage = package_list_data.find((value) => (
              value.products_id === traveler.products_id &&
              value.products_plans_id === traveler.product_plan_id
            ));

            result.price = matchingPackage
              ? parseFloat(traveler.product_price) - parseFloat(matchingPackage.discount_baht)
              : traveler.product_price;
          } else {
            result.price = traveler.product_price;
          }
        } else {
          result.price = traveler.product_price;
        }
        if(traveler.source === 'attraction'){
        // ดึงข้อมูล basket_attraction_list สำหรับ traveler นี้
        // โดยใช้ basket_product_type_id ที่เกี่ยวข้อง
        if (traveler.basket_product_type_id) {
          const [attractionList] = await pool.query(
            `SELECT 
                basket_attraction_list.* 
             FROM basket_attraction_list 
             WHERE basket_product_type_id = ?`,
            [traveler.basket_product_type_id]
          );
          result.basket_attraction_list = attractionList;
        } else {
          result.basket_attraction_list = [];
        }
        }
        result.promotion_type = traveler.promotion_source === 'plan'&& traveler.final_promotion === "buy1get1" &&
        traveler.promotion_type === "buy1get1" ? "buy1get1"  :  traveler.promotion_source === "product" && traveler.final_promotion === "buy1get1"
         ? "buy1get1" : "none";
        result.Installment_payment = traveler.payment_status === 'deposit' ? 1 : 0;
        result.hotel_id = traveler.source === 'hotel_hokuto' ? traveler.id_api : null;
        result.attraction_id = traveler.source === 'attraction' ? traveler.id_api : null;
        result.hotel_plans_id = traveler.hotel_plans_id;
        result.check_In = traveler.hotel_check_in;
        result.check_out = traveler.hotel_check_out;
        result.number_guests = traveler.guest_number;
        result.products_id = traveler.products_id;
        result.products_plans_id = traveler.product_plan_id;
        result.type = traveler.type;
        result.type_en = traveler.type_en;
        result.day = traveler.day;
        result.trip_planner_id = traveler.trip_planner_id ? traveler.trip_planner_id : null;
        result.package_product_id = traveler.package_product_id ? traveler.package_product_id : null;
        result.sub_type_product_id = traveler.sub_type_product_id;
        result.time_start_flight = traveler.time_start_flight? traveler.time_start_flight : null;
        result.time_end_flight = traveler.time_end_flight? traveler.time_end_flight : null;
        result.outbound_flight = traveler.outbound_flight? traveler.outbound_flight : null;

        return result;
      }));
      order.Installment_payment = order_traveler.some(e => e.Installment_payment === 1) ? 1 : 0;
      // order_id, products_id, products_plans_id, trip_planner_id, adult_count, child_count, status_download
      let [basket_product_for_order_product] = await pool.query(
        `
                SELECT basket_product.*, products.source FROM basket_product
                LEFT JOIN products ON
                    products.products_id  = basket_product.product_id
                WHERE user_id = ?
                `,
        [user_id]
      );

      // Check filter to get only the products that got selected from cart
      const uniqueBasketProductId = [
        ...new Set(order_traveler.map((e) => e.basket_product_id)),
      ];

      const filteredBasketProductIds = basket_product_for_order_product.filter((e) => {
        return uniqueBasketProductId.includes(e.basket_product_id)
      });

      basket_product_for_order_product = filteredBasketProductIds;
      //เพิ่ม Count
      for (const item of basket_product_for_order_product) {
        //ถ้าไม่ใช่ Tripplanner
        if (!item.trip_planner_id && !item.package_product_id) {
          let name_and_count = [];
          if (item.source === "jtr") {
            [name_and_count] = await pool.query(
              `
                  SELECT basket_product_type.basket_product_type_id, basket_product_type.count, type_product.name, products_plans.day FROM basket_product_type 
                  LEFT JOIN basket_product ON 
                      basket_product.basket_product_id = basket_product_type.basket_product_id
                  LEFT JOIN products_plans ON
                      products_plans.products_plans_id = basket_product_type.product_plan_id
                  LEFT JOIN basket_order_traveler ON
                      basket_order_traveler.basket_product_type_id = basket_product_type.basket_product_type_id
                  LEFT JOIN sub_type_product ON
                      sub_type_product.name = products_plans.name
                  LEFT JOIN type_product ON 
                      type_product.type_product_id  = sub_type_product.type_product_id
                  WHERE basket_product.basket_product_id = ? 
                  `,
              [item.basket_product_id]
            );

            item.day = name_and_count[0].day;
          } else {
            [name_and_count] = await pool.query(
              `
                    SELECT basket_product_type.basket_product_type_id, basket_product_type.count, type_product.name, products_plans.day FROM basket_product_type 
                    LEFT JOIN basket_product ON 
                        basket_product.basket_product_id = basket_product_type.basket_product_id
                    LEFT JOIN products_plans ON
                        products_plans.products_plans_id = basket_product_type.product_plan_id
                    LEFT JOIN basket_order_traveler ON
                        basket_order_traveler.basket_product_type_id = basket_product_type.basket_product_type_id
                    LEFT JOIN sub_type_product ON
                        sub_type_product.name = products_plans.name
                    LEFT JOIN type_product ON 
                        type_product.type_product_id  = sub_type_product.type_product_id
                    WHERE basket_product.basket_product_id = ? 
                    `,
              [item.basket_product_id]
            );
          }
          // เช็ค Plan สินค้า Customize
          let products_plan_id
          if(item.source === "customize"){
            [products_plan_id] = await pool.query(
              "SELECT products_plans_id FROM products_plans WHERE products_id = ? AND json_data = ?",
              [item.product_id,`${item.day}`]
              );
          }else{
            [products_plan_id] = await pool.query(
            "SELECT products_plans_id FROM products_plans WHERE products_id = ? AND day = ?",
            [item.product_id, item.day]
            );
          }
          item.products_plans_id = products_plan_id[0]?.products_plans_id;

          let adult_count = 0;
          let child_count = 0;

          // Step 1: Filter distinct `basket_product_type_id`
          const distinctItems = name_and_count.filter((item, index, self) => {
            return (
              index ===
              self.findIndex(
                (t) => t.basket_product_type_id === item.basket_product_type_id
              )
            );
          });

          distinctItems.map((item) => {
            if (
              item.name === "เด็ก" ||
              item.name === "เด็ก (6 - 11 ปี)" ||
              item.name === "เด็ก (6 - 12 ปี)" ||
              item.name === "เด็ก (4-12 ปี)"
            ) {
              child_count += item.count;
            } else {
              adult_count += item.count;
            }
          });

          item.name_and_count = [
            { adult_count: adult_count },
            { child_count: child_count },
          ];

        } else if (item.trip_planner_id) {
          item.name_and_count = [
            { adult_count: 1 },
            { child_count: 0 },
          ];
        } else if (item.package_product_id) {
          item.name_and_count = [
            { adult_count: 1 },
            { child_count: 0 },
          ];
        }
      }

      basket_product_for_order_product = basket_product_for_order_product.filter((e) => (
        e.name_and_count[0].adult_count > 0 || e.name_and_count[1].child_count > 0
      ));
 
      const order_product = basket_product_for_order_product.map((item) => {
        return {
          basket_product_id: item.basket_product_id,
          products_id: item.product_id,
          products_plans_id: item.products_plans_id,
          day: item.day,
          trip_planner_id: item.trip_planner_id,
          package_product_id: item.package_product_id,
          adult_count: item.name_and_count[0].adult_count,
          child_count: item.name_and_count[1].child_count,
          status_download: 0,
        };
      });

      const order_number = await generateOrderNumber();
      const number_order_vat = await generateOrderNumberVat();
      const number_order_no_vat = await generateOrderNumberNoVat();
      const code_user = padWithZeroes(user_id, 7);

      //Check if that there is vat products for normal product
      const order_product_check_vat = order_product
      for (const item of order_product_check_vat) {
        const [result] = await pool.query(`SELECT status_vat FROM products WHERE products_id = ?`, [item.products_id]);
        if (result && result.length > 0) {
          item.status_vat = result[0].status_vat;
        } else {
          item.status_vat = 0;
        }
      }

      // Real process - inserting order
      // This is where i should comment
      let save_order
      // In case : there is only no vat in the order
      if (order_product_check_vat.filter(e => e.status_vat === 1).length === 0) {
        [save_order] = await pool.query(
          `
                  INSERT INTO \`order\` (
                  users_applications_id, 
                  number_order, 
                  number_order_no_vat,
                  code_user, 
                  prefix,
                  firstname,
                  lastname,
                  phone_number,
                  email,
                  address,
                  district_id,
                  amphur_id,
                  province_id,
                  country_id,
                  postal_code,
                  channel_code,
                  price,
                  sum_price,
                  coupons_id,
                  coupons_price,
                  coupons_price_vat,
                  Installment_payment,
                  created_at,
                  updated_at
                  ) VALUES
                  (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), now())
                  `,
          [
            user_id,
            order_number,
            number_order_no_vat,
            `${code_user}-${order.traveler_id}`,
            order.prefix,
            order.firstname,
            order.lastname,
            order.phone_number,
            order.email,
            order.address,
            order.district_id,
            order.amphur_id,
            order.province_id,
            order.country_id,
            order.postal_code,
            order.channel_code,
            order.price,
            order.sum_price,
            order.coupon_id,
            coupons_price,
            coupons_price_vat,
            order.Installment_payment,
          ]
        );
      }
      else {
        //In case : There is vat in the order
        // In case : there is only vat in the order
        if (order_product_check_vat.filter(e => e.status_vat === 1).length === order_product_check_vat.length) {
          [save_order] = await pool.query(
            `
                  INSERT INTO \`order\` (
                  users_applications_id, 
                  number_order, 
                  number_order_vat,
                  code_user, 
                  prefix,
                  firstname,
                  lastname,
                  phone_number,
                  email,
                  address,
                  district_id,
                  amphur_id,
                  province_id,
                  country_id,
                  postal_code,
                  channel_code,
                  price,
                  sum_price,
                  coupons_id,
                  coupons_price,
                  coupons_price_vat,
                  Installment_payment,
                  created_at,
                  updated_at
                  ) VALUES
                  (?, ?, ?, ?, ?,
                   ?, ?, ?, ?, ?, 
                   ?, ?, ?, ?, ?,
                    ?, ?, ?, ?, ?, 
                    ?, ?, now(), now())
                  `,
            [
              user_id,
              order_number,
              number_order_vat,
              `${code_user}-${order.traveler_id}`,
              order.prefix,
              order.firstname,
              order.lastname,
              order.phone_number,
              order.email,
              order.address,
              order.district_id,
              order.amphur_id,
              order.province_id,
              order.country_id,
              order.postal_code,
              order.channel_code,
              order.price,
              order.sum_price,
              order.coupon_id,
              coupons_price,
              coupons_price_vat,
              order.Installment_payment,
            ]
          );
        } else {
          // In case : there is no vat and vat in the order
          [save_order] = await pool.query(
            `
                INSERT INTO \`order\` (
                users_applications_id, 
                number_order, 
                number_order_vat,
                number_order_no_vat,
                code_user, 
                prefix,
                firstname,
                lastname,
                phone_number,
                email,
                address,
                district_id,
                amphur_id,
                province_id,
                country_id,
                postal_code,
                channel_code,
                price,
                sum_price,
                coupons_id,
                coupons_price,
                coupons_price_vat,
                Installment_payment,
                created_at,
                updated_at
                ) VALUES
                (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), now())
                `,
            [
              user_id,
              order_number,
              number_order_vat,
              number_order_no_vat,
              `${code_user}-${order.traveler_id}`,
              order.prefix,
              order.firstname,
              order.lastname,
              order.phone_number,
              order.email,
              order.address,
              order.district_id,
              order.amphur_id,
              order.province_id,
              order.country_id,
              order.postal_code,
              order.channel_code,
              order.price,
              order.sum_price,
              order.coupon_id,
              coupons_price,
              coupons_price_vat,
              order.Installment_payment,
            ]
          );
        }
      }

      // Check if the order was successfully saved
      if (save_order.affectedRows > 0) {


        //Insert Order Travelers And Order Product
        //Insert Order Product
        for (const item of order_product) {
          const [save_order_product] = await pool.query(
            `
                        INSERT INTO order_product (
                        order_id,
                        products_id,
                        products_plans_id,
                        trip_planner_id,
                        package_product_id,
                        adult_count,
                        child_count,
                        status_download,
                        created_at,
                        updated_at
                        ) VALUES 
                        (?, ?, ?, ?, ?, ?, ?, ?, now(), now())
                    `,
            [
              save_order.insertId,
              item.products_id,
              item.products_plans_id,
              item.trip_planner_id,
              item.package_product_id,
              item.adult_count,
              item.child_count,
              item.status_download,
            ]
          );

          if (save_order_product.affectedRows > 0) {

            //Traveler ที่วไป
            const order_traveler_filter = order_traveler.filter(
              (e) => (e.products_id === item.products_id && e.day === item.day && !item.trip_planner_id && !item.package_product_id) ||
                (e.basket_product_id === item.basket_product_id && (item.trip_planner_id || item.package_product_id))
            );

            let inserted_order_trip_planner;
            let inserted_order_package_product;
            if (item.trip_planner_id) {
              [inserted_order_trip_planner] = await pool.query(`
                INSERT INTO order_trip_planner (
                order_id, 
                trip_planner_id, 
                created_at, 	
                updated_at
                ) VALUES (?, ?, NOW(), NOW())
              `, [save_order.insertId, item.trip_planner_id]);
            }

            if (item.package_product_id) {
              [inserted_order_package_product] = await pool.query(`
                INSERT INTO order_package_product (
                order_id, 
                package_product_id, 
                created_at, 	
                updated_at
                ) VALUES (?, ?, NOW(), NOW())
              `, [save_order.insertId, item.package_product_id]);
            }

            //Insert Order Travelers
            for (const item2 of order_traveler_filter) {
              if (item2.type_product_id === 6) {
                await pool.query(
                  `
                              INSERT INTO order_traveler (
                                  order_id,
                                  order_trip_planner_id,
                                  order_package_product_id,
                                  order_product_id,
                                  products_id,
                                  products_plans_id,
                                  sub_type_product_id,
                                  type,
                                  type_en,
                                  prefix,
                                  firstname,
                                  lastname,
                                  gender,
                                  birthday,
                                  day_use,
                                  time_use,
                                  day_departure,
                                  passport,
                                  address,
                                  district_id,
                                  amphur_id,
                                  province_id,
                                  country_id,
                                  postal_code,
                                  price,
                                  time_start_flight,
                                  time_end_flight,
                                  outbound_flight,
                                  check_In,
                                  check_out,
                                  number_guests,
                                  hotel_id,
                                  hotel_plans_id,
                                  created_at,
                                  updated_at
                              ) VALUES 
                                (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 
                                ?, ?, ?, ?, ?, ?, NOW(), NOW())
                              `,
                  [
                    save_order.insertId,
                    inserted_order_trip_planner?.insertId,
                    inserted_order_package_product?.insertId,
                    save_order_product.insertId,
                    item2.products_id,
                    item2.products_plans_id,
                    item2.sub_type_product_id,
                    item2.type,
                    item2.type_en,
                    item2.prefix,
                    item2.firstname,
                    item2.lastname,
                    item2.gender,
                    item2.birthday,
                    item2.day_use || item2.day,
                    item2.time_use,
                    item2.day_departure,
                    item2.passport,
                    item2.address,
                    item2.district_id,
                    item2.amphur_id,
                    item2.province_id,
                    item2.country_id,
                    item2.postal_code,
                    item2.price,
                    item2.time_start_flight,
                    item2.time_end_flight,
                    item2.outbound_flight,
                    item2.check_In,
                    item2.check_out,
                    item2.number_guests,
                    item2.hotel_id,
                    item2.hotel_plans_id,
                  ]
                );
              } else {
              const [result_order_traveler] = await pool.query(
                  `
                            INSERT INTO order_traveler (
                                order_id,
                                order_trip_planner_id,
                                order_package_product_id,
                                order_product_id,
                                products_id,

                                products_plans_id,
                                sub_type_product_id,
                                type,
                                type_en,
                                prefix,

                                firstname,
                                lastname,
                                gender,
                                birthday,
                                day_use,

                                time_use,
                                day_departure,
                                passport,
                                address,
                                district_id,

                                amphur_id,
                                province_id,
                                country_id,
                                postal_code,
                                price,

                                time_start_flight,
                                time_end_flight,
                                outbound_flight,
                                check_in,
                                check_out,

                                number_guests,
                                hotel_id,
                                hotel_plans_id,
                                Installment_payment,
                                promotion_type,

                                attraction_id,
                                created_at,
                                updated_at
                            ) VALUES 
                              (?, ?, ?, ?, ?,
                               ?, ?, ?, ?, ?,
                                ?, ?, ?, ?, ?, 
                                ?, ?, ?, ?, ?,
                                 ?, ?, ?, ?, ?,
                                  ?, ?, ?, ?, ?, 
                                  ?, ?, ?, ?, ?,
                                   ?, NOW(), NOW())
                            `,
                  [
                    save_order.insertId,
                    inserted_order_trip_planner?.insertId,
                    inserted_order_package_product?.insertId,
                    save_order_product.insertId,
                    item2.products_id,
                    item2.products_plans_id,
                    item2.sub_type_product_id,
                    item2.type,
                    item2.type_en,
                    item2.prefix,
                    item2.firstname,
                    item2.lastname,
                    item2.gender,
                    item2.birthday,
                    item2.day_use,
                    item2.time_use,
                    item2.day_departure,
                    item2.passport,
                    item2.address,
                    item2.district_id,
                    item2.amphur_id,
                    item2.province_id,
                    item2.country_id,
                    item2.postal_code,
                    item2.price,
                    item2.time_start_flight,
                    item2.time_end_flight,
                    item2.outbound_flight,
                    item2.check_In,
                    item2.check_out,
                    item2.number_guests,
                    item2.hotel_id,
                    item2.hotel_plans_id,
                    item2.Installment_payment,
                    item2.promotion_type,
                    item2.attraction_id,
                  ]
                );
                if (item2.basket_attraction_list && item2.basket_attraction_list.length > 0) {
                  for (const item3 of item2.basket_attraction_list) {
                    await pool.query(
                      `INSERT INTO order_attraction_list (
                        order_id,
                        order_traveler_id,
                        attraction_id,
                        attraction_list_id,
                        user_attraction_id,
                        status ,
                        created_at,
                        updated_at
                      ) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
                      [
                        save_order.insertId,
                        result_order_traveler.insertId,
                        item3.attraction_id,
                        item3.attraction_list_id,
                        item3.user_attraction_id || null,
                        1
                      ]
                    );
                  }
                }
              }
            }
          }
        }
      } else {
        res.status(500).json({ error: "Failed to insert order." });
      }
 
      //Delete the data the has bought already in the cart
      for (const item of adjustedTravelers) {
        //จะทำการลบ basket_order_traveler และ basket_order
        //ลบ basket_order_traveler
        await pool.query(
          `DELETE FROM basket_order_traveler WHERE basket_order_traveler_id = ?`,
          [item.basket_order_traveler_id]
        );
        await pool.query(`DELETE FROM basket_order WHERE basket_order_id = ?`, [
          item.basket_order_id,
        ]);

        //จะทำการ Select ไปหา table basket_product_type เพื่อหา basket_product_type_id และ basket_product_id
        const [basket_product_type] = await pool.query(
          `
                SELECT basket_product_type_id, basket_product_id 
                FROM basket_product_type 
                WHERE basket_product_type_id = ?
              `,
          [item.basket_product_type_id]
        );
        //จะทำการ Select ไปหา table basket_product_type_tripplanner_id 
        const [basket_product_type_tripplanner] = await pool.query(`
          SELECT bp.basket_product_id, bptp.basket_product_tripplanner_id, bpttp.basket_product_type_tripplanner_id
          FROM basket_product_type_tripplanner AS bpttp
          LEFT JOIN basket_product_tripplanner AS bptp
            ON bptp.basket_product_tripplanner_id = bpttp.basket_product_tripplanner_id
          LEFT JOIN basket_product AS bp
            ON bp.basket_product_id = bptp.basket_product_id
          WHERE bpttp.basket_product_type_tripplanner_id = ?
        `,
          [item.basket_product_type_tripplanner_id]
        )

        //จะทำการ Select ไปหา table basket_product_type_package_id 
        const [basket_product_type_package] = await pool.query(`
              SELECT bp.basket_product_id, bptp.basket_product_package_id, bpttp.basket_product_type_package_id
              FROM basket_product_type_package AS bpttp
              LEFT JOIN basket_product_package AS bptp
                ON bptp.basket_product_package_id = bpttp.basket_product_package_id
              LEFT JOIN basket_product AS bp
                ON bp.basket_product_id = bptp.basket_product_id
              WHERE bpttp.basket_product_type_package_id = ?
            `,
          [item.basket_product_type_package_id]
        )

        if (basket_product_type.length > 0) {
          for (const item2 of basket_product_type) {
            //ลบ basket_product_type โดย where จาก basket_product_type_id
            await pool.query(
              `DELETE FROM basket_product_type WHERE basket_product_type_id = ?`,
              [item2.basket_product_type_id]
            );
            await pool.query(
              `DELETE FROM basket_product_type WHERE basket_product_id = ?`,
              [item2.basket_product_id]
            );
            //ลบ basket_product โดย where จาก basket_product_id ที่ได้มา
            await pool.query(
              `DELETE FROM basket_product WHERE basket_product_id = ?`,
              [item2.basket_product_id]
            );
          }
        }

        if (basket_product_type_tripplanner.length > 0) {
          const basketProductIds = basket_product_type_tripplanner.map(item => item.basket_product_id);
          const basketProductTripplannerIds = basket_product_type_tripplanner.map(item => item.basket_product_tripplanner_id);
          const basketProductTypeTripplannerIds = basket_product_type_tripplanner.map(item => item.basket_product_type_tripplanner_id);

          // Delete from basket_product_type_tripplanner
          await pool.query(
            `DELETE FROM basket_product_type_tripplanner WHERE basket_product_type_tripplanner_id IN (?)`,
            [basketProductTypeTripplannerIds]
          );

          // Delete from basket_product_tripplanner
          await pool.query(
            `DELETE FROM basket_product_tripplanner WHERE basket_product_tripplanner_id IN (?)`,
            [basketProductTripplannerIds]
          );

          // Delete from basket_product
          await pool.query(
            `DELETE FROM basket_product WHERE basket_product_id IN (?)`,
            [basketProductIds]
          );
        }

        if (basket_product_type_package.length > 0) {
          const basketProductIds = basket_product_type_package.map(item => item.basket_product_id);
          const basketProductPackageIds = basket_product_type_package.map(item => item.basket_product_package_id);
          const basketProductTypePackageIds = basket_product_type_package.map(item => item.basket_product_type_package_id);

          // Delete from basket_product_type_package
          await pool.query(
            `DELETE FROM basket_product_type_package WHERE basket_product_type_package_id IN (?)`,
            [basketProductTypePackageIds]
          );

          // Delete from basket_product_package
          await pool.query(
            `DELETE FROM basket_product_package WHERE basket_product_package_id IN (?)`,
            [basketProductPackageIds]
          );

          // Delete from basket_product
          await pool.query(
            `DELETE FROM basket_product WHERE basket_product_id IN (?)`,
            [basketProductIds]
          );
        }
      }

      //Payment Process
      const [order_result] = await pool.query(
        `
              SELECT * FROM \`order\` WHERE order_id = ?
            `,
        [save_order.insertId]
      );

      if (order_result.length === 0) {
        return res
          .status(404)
          .json({ error: "error creating order, please try again" });
      }


      //Cutting coupon process
      if (coupon_id) {
        const order_result_coupon = order_result[0].coupons_id;
        const order_users_applications_id =
          order_result[0].users_applications_id;

        //check how many coupon left
        const [coupon_get] = await pool.query(
          `SELECT * FROM users_applications_coupons WHERE users_applications_id = ? AND coupons_id = ?`,
          [order_users_applications_id, order_result_coupon]
        );
        if (coupon_get.length === 0) {

          return res.status(404).json({ error: "Coupon not found." });
        }

        // Update the coupon usage count and set used_at timestamp
        const update_coupon_usage = coupon_get[0].usage + 1;
        const [coupon_cutting_result] = await pool.query(
          `
               UPDATE users_applications_coupons SET \`usage\` = ?, used_at = NOW() WHERE users_applications_id = ? AND coupons_id = ?
            `,
          [
            update_coupon_usage,
            order_users_applications_id,
            order_result_coupon,
          ]
        );

        // if coupon_cutting_result not update response errror
        if (coupon_cutting_result.affectedRows === 0) {

          return res
            .status(500)
            .json({ error: "Failed to update coupon usage." });
        }
      }

      //Check if there are any voucher products in the order, if yes, update status_voucher to 1
      const [rows_check_voucher] = await pool.query(`
        SELECT products.type_form_linktivity, order_traveler.products_id 
        FROM order_traveler 
        JOIN products ON products.products_id = order_traveler.products_id
        WHERE order_traveler.order_id = ?
      `, [order_result[0].order_id]);

      //type_form_linktivity = 10 is the products that are voucher type
      const voucher_products_get = rows_check_voucher.filter((e) => e.type_form_linktivity === 10);

      if (voucher_products_get.length > 0) {
        // Update status_voucher to 1
        await pool.query(`
          UPDATE \`order\` SET status_voucher = 1 WHERE order_id = ?
        `, [order_result[0].order_id]);
      }

      //If all every order got created completely
      const invoiceNo = order_result[0].number_order;
      const description = "JAP payment gateway";
      const amount = order_result[0].sum_price;
      let payload1;

      if (channel_code === "utrip") {
        payload1 = {
          merchantID: "764764000014153",
          invoiceNo: invoiceNo,
          description: description,
          amount: amount,
          currencyCode: "THB",
          paymentChannel: ["CC"],
          userDefined1: "550130",
          userDefined2: "55013000",
          frontendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2ptest`,
          backendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2p`,
        };
      } else {
        payload1 = {
          merchantID: "764764000014153",
          invoiceNo: invoiceNo,
          description: description,
          amount: amount,
          currencyCode: "THB",
          paymentChannel: [channel_code],
          frontendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2ptest`,
          backendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2p`,
        };
      }

      const secretKey = process.env.SECRETKEY2C2P;
      // const secretKey = process.env.SECRETKEY2C2P;
      const token = jwt.sign(payload1, secretKey, { expiresIn: "24h" });
      const data1 = {
        payload: token,
      };

      const options = {
        method: "POST",
        url: process.env.API2C2P,
        // url: "https://sandbox-pgw.2c2p.com/payment/4.3/paymenttoken",
        headers: {
          "Content-Type": "application/json",
        },
        data: data1,
      };
      axios(options)
        .then(async function (response) {
          const payload = response.data.payload;

          if (!payload) {
            throw new Error("No payload returned from 2C2P");
          }

          const decoded = jwt.verify(payload, secretKey);
          await pool.query(
            `UPDATE \`order\` SET payment_url = ? WHERE number_order = ?`,
            [decoded.webPaymentUrl, invoiceNo]
          );
          res.send({ webPaymentUrl: decoded.webPaymentUrl });
        })
        .catch(function (error) {
          console.error(error); // Display an error if there's an issue with the request
        });

      // res.json("check")
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  updatePrevSubtypeIdToOrderTraveler: async (req, res) => {
    try {
      const [get_all_travelers] = await pool.query(`
          SELECT order_traveler.order_traveler_id, sub_type_product.sub_type_product_id, sub_type_product.name FROM order_traveler 
          JOIN products_plans ON
            products_plans.products_plans_id = order_traveler.products_plans_id
          JOIN sub_type_product ON
            sub_type_product.name = products_plans.name
        `)

      for (const item of get_all_travelers) {
        const [updated_subtype_products] = await pool.query(
          `UPDATE order_traveler SET sub_type_product_id = ?, type_en = ? WHERE order_traveler_id = ?`
          , [item.sub_type_product_id, item.name, item.order_traveler_id]
        )
        if (updated_subtype_products.affectedRows > 0) {
          // console.log(`id : ${item.order_traveler_id} - อัพเดตสำเร็จ`)
        } else {
          console.error(`id : ${item.order_traveler_id} - อัพเดตไม่สำเร็จ`)
        }
      }

      res.json({ status: "อัพเดตข้อมูลสำเร็จ" })
    }
    catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  }

};

module.exports = basketController;
