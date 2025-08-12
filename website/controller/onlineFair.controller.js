const pool = require("../../database/index");
const moment = require('moment');
const CryptoJS = require("crypto-js");
const jwt = require("jsonwebtoken");
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient()

const getTripDetail = async (trip_planner_id) => {
    try{
            let [trip] = await pool.query(`
                 SELECT 
                  trip_planner.trip_planner_id,
                  trip_planner.name,
                  trip_planner.banner_image,
                  trip_planner.detail,
                  trip_planner.highlights,
                  trip_planner.sold
                FROM trip_planner
                WHERE trip_planner_id = ?
            `,[trip_planner_id])

            if (trip.length === 0) {
                return res.json({ rows: [] });
              }

              for (const item of trip) {
                const payload = {
                    token: item.trip_planner_id
                }
                const tokenJWTencode = jwt.sign(payload, process.env.SECRETKEY);
                item.token= tokenJWTencode;
            }
        
              //ดึง Banner ตามจังหวัดที่เลือก
              for (const item of trip) {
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
                    `SELECT * FROM country WHERE country_id = ?`,
                    [destinations[0].country_id]
                  );
                  item.banner_image = japan_banner_image[0].country_image;
                }
              }
        
              //ดึงราคาทั้งหมดของแต่ละทริป
              trip = await Promise.all(
                trip.map(async (item) => {
                  let [trip_planner_jr_popular] = await pool.query(
                    `
                        SELECT * FROM trip_planner_popular_product 
                        JOIN products ON
                                products.products_id = trip_planner_popular_product.products_id
                        WHERE trip_planner_id = ?
                        `,
                    [item.trip_planner_id]
                  );
                  trip_planner_jr_popular = await getProductDetailDataMoreForTrip(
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
                  trip_planner_product = await getProductDetailDataMoreForTrip(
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
                  trip_planner_product_other = await getProductDetailDataMoreForTrip(
                    trip_planner_product_other
                  );
        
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
                  };
                })
              );

              return trip
        
    }
    catch (error) {
        console.error('Error:', error);
    }
}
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
const getProductDetailDataMoreForTrip = async (value) => {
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
const getProductDetailDataMore = async (value) => {
    const rows = value;
    for (const row of rows) {
        let rows6;
        if (row.source === "comboJTR") {
            const [first_product_in_combo_JTR] = await pool.query(`SELECT products_id FROM products_group_combo_list WHERE list_products_id = ?`, [row.products_id]);
            if (first_product_in_combo_JTR[0]) {
                [rows6] = await pool.query("SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC", [first_product_in_combo_JTR[0].products_id]);
            } else {
                [rows6] = await pool.query("SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC", [row.products_id]);
            }
        } else {
            [rows6] = await pool.query("SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC", [row.products_id]);
        }

        row.product_params = row.product_params;
        // Safely check if `rows6` has results before accessing fields
        if (rows6.length > 0) {
            let diffDay = moment(new Date()).diff(moment(rows6[0].updated_at), 'days');
            row.initial_price = rows6[0].initial_price;
            const proPriceExiting = rows6.filter((item) => parseFloat(item.price) > 0);
            if (proPriceExiting && proPriceExiting.length > 0) {
                row.product_price = proPriceExiting[0].price;
            }
            else if (rows6[0].price === "0.00" || rows6[0].price === "0" || diffDay > 7) {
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
            [row.products_id]);
        if (rows7.length > 0) {
            //Order needed to be status === 4 which is finished buying process completely
            const filteredSoldProducts = rows7.filter((value) => (value.status === 4 && value.status_mail === 1));
            // row.sold_product_count = filteredSoldProducts.length;  //This is for product_traveler line

            //This is for order_product count
            const allCount = filteredSoldProducts.map((element) => {
                if (element.adult_count > 0 && element.child_count > 0) {
                    return element.adult_count + element.child_count
                }
                else if (element.adult_count > 0) {
                    return element.adult_count
                }
                else if (element.child_count > 0) {
                    return element.child_count
                }
                else {
                    return 0
                }
            })
            if (allCount.length > 0) {
                const sum = allCount.reduce((accumulator, value) => accumulator + value, 0);
                row.sold_product_count = sum;
            } else {
                row.sold_product_count = 0;
            }
        } else {
            row.sold_product_count = 0;
        }

        //Filter flashsale
        //กรองว่าเป็นสินค้าลดราคาที่อยู่ในช่วงโปรโมชั่นรึป่าว
        if (row.promotion_start_date && row.promotion_start_time && row.promotion_end_date && row.promotion_end_time) {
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
                const [startHours, startMinutes, startSeconds] = startTime.split(':').map(Number);
                const [endHours, endMinutes, endSeconds] = endTime.split(':').map(Number);

                //เซ็ตเวลาที่เริ่ม และเวลาที่หมด ลงไปรวมกับวัน
                startDate.setHours(startHours, startMinutes, startSeconds);
                endDate.setHours(endHours, endMinutes, endSeconds);
                //console.log(startDate)
                //console.log(endDate)
                //console.log(currentDate)

                return (currentDate >= startDate && currentDate <= endDate)
            })

            if (productInFlashsale.length > 0) {
                for (const rowFlashsale of productInFlashsale) {
                    const [rowFlashsalePlans] = await pool.query("SELECT * FROM products_plans WHERE products_id = ?", [rowFlashsale.products_id]);

                    row.flash_sale_price = [];
                    if (rowFlashsalePlans.length > 1) {
                        rowFlashsalePlans.map((rowForRows6, index) => {
                            row.flash_sale_price[index] = rowForRows6.flash_sale_price;
                        })

                        let prices = row.flash_sale_price.map(price => parseFloat(price)); // Convert strings to numbers
                        prices = prices.filter(price => price !== 0);
                        if (prices.length > 0) {
                            let minPrice = Math.min(...prices);
                            row.flash_sale_min_price = minPrice;

                            const flash_sale_min_price_product_plan = rowFlashsalePlans.filter((product) => {
                                return parseFloat(product.flash_sale_price) === parseFloat(row.flash_sale_min_price)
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
                                const thaiOptions = { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', year: 'numeric' };
                                return new Intl.DateTimeFormat('th-TH', thaiOptions).format(date);
                            }

                            // Convert dates to Thai timezone and format
                            const thaiTimezoneStart = formatToThaiDDMMYYYY(promotionStartDate);
                            const thaiTimezoneEnd = formatToThaiDDMMYYYY(promotionEndDate);
                            row.formattedStartdate = thaiTimezoneStart;
                            row.formattedEnddate = thaiTimezoneEnd;

                            const originalStarttime = product.promotion_start_time;
                            const starttimeParts = originalStarttime.split(':');
                            const formattedStarttime = `${starttimeParts[0]}:${starttimeParts[1]}`;
                            row.formattedStarttime = formattedStarttime;

                            const originalEndtime = product.promotion_end_time;
                            const endtimeParts = originalEndtime.split(':');
                            const formattedEndtime = `${endtimeParts[0]}:${endtimeParts[1]}`;
                            row.formattedEndtime = formattedEndtime;


                        })


                    } else {
                        row.flash_sale_price[0] = rowFlashsalePlans[0].flash_sale_price;
                        row.flash_sale_min_price = rowFlashsalePlans[0].flash_sale_price;
                    }

                }
            }

        }

        //Check Product Popular
        //ตรวจสอบว่าสินค้าเป็นสินค้ายอดนิยมรึป่าว
        const [rowsCheckPopular] = await pool.query("SELECT * FROM popular_products WHERE products_id = ?", [row.products_id]);
        if (rowsCheckPopular[0]) {
            row.status_popular = 1;
        }

        //ตรวจสอบว่าสินค้าได้กี่คะแนน
        const scores = await getProductScores(row.products_id)
        if (scores) {
            row.scores = scores;
        }

    }

    return rows
}
const decryptAES = (encryptedData) => {
    try {
        const bytes = CryptoJS.AES.decrypt(encryptedData, process.env.SECRETKEY); // ถอดรหัสข้อมูล
        const decryptedData = bytes.toString(CryptoJS.enc.Utf8); // แปลงข้อมูลกลับเป็นสตริง

        if (!decryptedData) {
            throw new Error("Decryption failed");
        }
        // return JSON.parse(decryptedData); // แปลงสตริงกลับเป็น JSON
        return decryptedData;
    } catch (error) {
        console.error("Decryption error:", error);
        window.location.href = "/not-found"; // หรือค่าอื่นที่คุณต้องการในกรณีที่ถอดรหัสล้มเหลว
    }
};

const onlineFairController = {
    index: async (req, res) => {
        try {
            const { slug } = req.params;
            const user_id = req.query.user_id || 0;
            const [rows] = await pool.query(`
                SELECT * FROM online_fair_page WHERE slug = ? AND status = ?
            `, [slug, 1]);

            for (const item of rows) {
                let [online_fair_recommended_japanallpass_header] = await pool.query(`
                    SELECT * FROM online_fair_recommended_japanallpass_header
                    WHERE online_fair_page_id = ?
                `, [item.online_fair_page_id]);
                online_fair_recommended_japanallpass_header = await Promise.all(
                    online_fair_recommended_japanallpass_header.map(async (prev) => {
                        const tripData = await getTripDetail(prev.trip_planner_id);
                        return {
                            ...prev,
                            tripPlanner: tripData
                        };
                    })
                );
                item.online_fair_recommended_japanallpass_header = online_fair_recommended_japanallpass_header;

                let [online_fair_coupons] = await pool.query(`
                  SELECT * FROM online_fair_coupons WHERE online_fair_page_id = ?
                `, [item.online_fair_page_id]);
                if(online_fair_coupons[0]?.coupon_ids){
                  online_fair_coupons = await JSON.parse(online_fair_coupons[0].coupon_ids); // ensure plain objects
                  const couponsMapped = await Promise.all(online_fair_coupons.map(async (item) => {
                    if (user_id == 0) {
                      const sql = `
                        SELECT *
                        FROM coupons
                        INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                        WHERE
                          CONCAT(coupon_start_date, ' ', coupon_start_time) < NOW()
                          AND CONCAT(coupon_end_date, ' ', coupon_end_time) > NOW()
                          AND special_coupon = 1 
                          AND status = 1
                          AND coupons_id = ?
                      `;
                      const [coupon] = await pool.query(sql, [parseInt(item)]);
                      if(coupon[0]){
                        return coupon[0]
                      }else{
                        return false;
                      }
                  
                    } else {
                      const coponUser = await prisma.users_applications_coupons.findMany({
                        where: {
                          users_applications_id: parseInt(user_id)
                        }
                      });
                  
                      const sql = `
                        SELECT 
                          coupons.*,
                          coupon_type.id,
                          coupon_type.name,
                          coupon_end_time 
                        FROM coupons
                        INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                        WHERE
                          CONCAT(coupon_start_date, ' ', coupon_start_time) < NOW()
                          AND CONCAT(coupon_end_date, ' ', coupon_end_time) > NOW()
                          AND special_coupon = 1 
                          AND status = 1
                          AND coupons_id = ?
                      `;
                      const [coupon] = await pool.query(sql, [parseInt(item)]);
                      const coponUserIds = new Set(coponUser.map(c => c.coupons_id));
                  
                      const matchingCoupons = coupon.filter(c => coponUserIds.has(c.coupons_id));
                      const mismatchingCoupons = coupon.filter(c => !coponUserIds.has(c.coupons_id));

                      const formatCoupon = (item, statusUse) => ({
                        coupons_id: item.coupons_id,
                        coupon_name: item.coupon_name,
                        discount_type: item.discount_type,
                        discount_type_name: item.name,
                        discount_amount: item.discount_amount,
                        coupon_start_date: item.coupon_start_date,
                        coupon_start_time: item.coupon_start_time,
                        coupon_end_date: item.coupon_end_date,
                        coupon_end_time: item.coupon_end_time,
                        limit_per_coupon: item.limit_per_coupon,
                        limit_per_person: item.limit_per_person,
                        limit_product: item.limit_product,
                        remaining_coupons: item.remaining_coupons,
                        maximum_order: item.maximum_order,
                        minimum_order: item.minimum_order,
                        detail: item.detail,
                        status_checkbox: item.status_checkbox,
                        special_coupon: item.special_coupon,
                        status: item.status,
                        statusUse: statusUse,
                        created_at: item.created_at,
                        updated_at: item.updated_at
                    });
                      
                      if( [
                            ...matchingCoupons.map(c => formatCoupon(c, 1)),
                            ...mismatchingCoupons.map(c => formatCoupon(c, 0))
                          ][0]
                      ){
                        return [
                          ...matchingCoupons.map(c => formatCoupon(c, 1)),
                          ...mismatchingCoupons.map(c => formatCoupon(c, 0))
                        ][0];
                      }else{
                        return false;
                      }
                    }       
                  }));
                  item.online_fair_coupons = couponsMapped.flat().filter(e=>e);
                }else{
                  item.online_fair_coupons = [];
                }

                let [online_fair_popular_cities] = await pool.query(`
                    SELECT online_fair_popular_cities.*, province_trip.province_trip_name FROM online_fair_popular_cities
                    JOIN province_trip ON
                        province_trip.province_trip_id = online_fair_popular_cities.province_trip_id
                    WHERE online_fair_page_id = ?
                `, [item.online_fair_page_id]);
                online_fair_popular_cities = await Promise.all(
                    online_fair_popular_cities.map(async (prev) => {
                        const parsedArray = JSON.parse(prev.trip_planner_id).flat(); // Ensure a flat array
                        let finalArray = await Promise.all(
                            parsedArray.map(async (trip_id) => {
                                return await getTripDetail(Number(trip_id))
                            })
                        )
                        return {
                            ...prev,
                            tripPlanner: finalArray.flat() // Contains actual trip details instead of Promises
                        };
                    })
                );
                item.online_fair_popular_cities = online_fair_popular_cities;

                let [online_fair_recommended_japanallpass] = await pool.query(`
                    SELECT online_fair_recommended_japanallpass.*, province_trip.province_trip_name FROM online_fair_recommended_japanallpass 
                    JOIN province_trip ON
                        province_trip.province_trip_id = online_fair_recommended_japanallpass.province_trip_id
                    WHERE online_fair_page_id = ?
                `, [item.online_fair_page_id]);
                online_fair_recommended_japanallpass = await Promise.all(
                    online_fair_recommended_japanallpass.map(async (prev) => {
                        const parsedArray = JSON.parse(prev.trip_planner_id).flat();
                        let finalArray = await Promise.all(
                            parsedArray.map(async (trip_id) => {
                                return await getTripDetail(Number(trip_id))
                            })
                        )
                        return {
                            ...prev,
                            tripPlanner: finalArray.flat()
                        };
                    })
                );
                item.online_fair_recommended_japanallpass = online_fair_recommended_japanallpass;

                let [online_fair_recommended_products] = await pool.query(`
                    SELECT * FROM online_fair_recommended_products
                    WHERE online_fair_page_id = ?
                `, [item.online_fair_page_id]);
                online_fair_recommended_products = await Promise.all(
                    online_fair_recommended_products.map(async (prev) => {
                        const parsedArray = JSON.parse(prev.products).flat();
                        let finalArray = await Promise.all(
                            parsedArray.map(async (products_id) => {
                                const [products] = await pool.query(
                                    `SELECT * FROM products WHERE products_id = ?`,
                                    [products_id]
                                );
                                for (const item of products) {
                                    const [existing_selected_image] = await pool.query("SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1", [item.products_id]);
                                    if (existing_selected_image.length > 0) {
                                        item.product_cover_img_id = existing_selected_image[0].product_cover_img_id;
                                        item.url_img = existing_selected_image[0].url_img;
                                    } else {
                                        const [result] = await pool.query("SELECT * FROM product_cover_img WHERE products_id = ?", [item.products_id]);
                                        item.product_cover_img_id = result[0].product_cover_img_id;
                                        item.url_img = result[0].url_img;
                                    }
                                }
                                return getProductDetailDataMore(products); // Await the final processed data
                            })
                        );
                        return {
                            ...prev,
                            products: finalArray.flat(), // Now contains fully resolved product details
                        };
                    })
                );
                item.online_fair_recommended_products = online_fair_recommended_products;
            }

            res.json({ data: rows })
        }
        catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    preview: async (req, res) => {
        try {
            const { slug_encode } = req.params;
            const user_id = req.query.user_id || 0;
            if (!slug_encode) return res.status(400).json({ error: "Encrypted password is required" });

            const slug_decode = decryptAES(slug_encode);
            const [rows] = await pool.query(`
                SELECT * FROM online_fair_page WHERE slug = ?
            `, [slug_decode]);


            for (const item of rows) {
                let [online_fair_recommended_japanallpass_header] = await pool.query(`
                    SELECT * FROM online_fair_recommended_japanallpass_header
                    WHERE online_fair_page_id = ?
                `, [item.online_fair_page_id]);
                online_fair_recommended_japanallpass_header = await Promise.all(
                    online_fair_recommended_japanallpass_header.map(async (prev) => {
                        const tripData = await getTripDetail(prev.trip_planner_id);
                        return {
                            ...prev,
                            tripPlanner: tripData
                        };
                    })
                );
                item.online_fair_recommended_japanallpass_header = online_fair_recommended_japanallpass_header;

                let [online_fair_coupons] = await pool.query(`
                  SELECT * FROM online_fair_coupons WHERE online_fair_page_id = ?
                `, [item.online_fair_page_id]);
                if(online_fair_coupons[0]?.coupon_ids){
                  online_fair_coupons = await JSON.parse(online_fair_coupons[0].coupon_ids); // ensure plain objects
                  const couponsMapped = await Promise.all(online_fair_coupons.map(async (item) => {
                    if (user_id == 0) {
                      const sql = `
                        SELECT *
                        FROM coupons
                        INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                        WHERE
                          CONCAT(coupon_start_date, ' ', coupon_start_time) < NOW()
                          AND CONCAT(coupon_end_date, ' ', coupon_end_time) > NOW()
                          AND special_coupon = 1 
                          AND status = 1
                          AND coupons_id = ?
                      `;
                      const [coupon] = await pool.query(sql, [parseInt(item)]);
                      if(coupon[0]){
                        return coupon[0]
                      }else{
                        return false;
                      }
                  
                    } else {
                      const coponUser = await prisma.users_applications_coupons.findMany({
                        where: {
                          users_applications_id: parseInt(user_id)
                        }
                      });
                  
                      const sql = `
                        SELECT 
                          coupons.*,
                          coupon_type.id,
                          coupon_type.name,
                          coupon_end_time 
                        FROM coupons
                        INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                        WHERE
                          CONCAT(coupon_start_date, ' ', coupon_start_time) < NOW()
                          AND CONCAT(coupon_end_date, ' ', coupon_end_time) > NOW()
                          AND special_coupon = 1 
                          AND status = 1
                          AND coupons_id = ?
                      `;
                      const [coupon] = await pool.query(sql, [parseInt(item)]);
                      const coponUserIds = new Set(coponUser.map(c => c.coupons_id));
                  
                      const matchingCoupons = coupon.filter(c => coponUserIds.has(c.coupons_id));
                      const mismatchingCoupons = coupon.filter(c => !coponUserIds.has(c.coupons_id));

                      const formatCoupon = (item, statusUse) => ({
                        coupons_id: item.coupons_id,
                        coupon_name: item.coupon_name,
                        discount_type: item.discount_type,
                        discount_type_name: item.name,
                        discount_amount: item.discount_amount,
                        coupon_start_date: item.coupon_start_date,
                        coupon_start_time: item.coupon_start_time,
                        coupon_end_date: item.coupon_end_date,
                        coupon_end_time: item.coupon_end_time,
                        limit_per_coupon: item.limit_per_coupon,
                        limit_per_person: item.limit_per_person,
                        limit_product: item.limit_product,
                        remaining_coupons: item.remaining_coupons,
                        maximum_order: item.maximum_order,
                        minimum_order: item.minimum_order,
                        detail: item.detail,
                        status_checkbox: item.status_checkbox,
                        special_coupon: item.special_coupon,
                        status: item.status,
                        statusUse: statusUse,
                        created_at: item.created_at,
                        updated_at: item.updated_at
                    });
                      
                      if( [
                            ...matchingCoupons.map(c => formatCoupon(c, 1)),
                            ...mismatchingCoupons.map(c => formatCoupon(c, 0))
                          ][0]
                      ){
                        return [
                          ...matchingCoupons.map(c => formatCoupon(c, 1)),
                          ...mismatchingCoupons.map(c => formatCoupon(c, 0))
                        ][0];
                      }else{
                        return false;
                      }
                    }       
                  }));
                  item.online_fair_coupons = couponsMapped.flat().filter(e=>e);
                } else {
                  item.online_fair_coupons = [];
                }
                
                let [online_fair_popular_cities] = await pool.query(`
                    SELECT online_fair_popular_cities.*, province_trip.province_trip_name FROM online_fair_popular_cities
                    JOIN province_trip ON
                        province_trip.province_trip_id = online_fair_popular_cities.province_trip_id
                    WHERE online_fair_page_id = ?
                `, [item.online_fair_page_id]);
                online_fair_popular_cities = await Promise.all(
                    online_fair_popular_cities.map(async (prev) => {
                        const parsedArray = JSON.parse(prev.trip_planner_id).flat(); // Ensure a flat array
                        let finalArray = await Promise.all(
                            parsedArray.map(async (trip_id) => {
                                return await getTripDetail(Number(trip_id))
                            })
                        )
                        return {
                            ...prev,
                            tripPlanner: finalArray.flat() // Contains actual trip details instead of Promises
                        };
                    })
                );
                item.online_fair_popular_cities = online_fair_popular_cities;

                let [online_fair_recommended_japanallpass] = await pool.query(`
                    SELECT online_fair_recommended_japanallpass.*, province_trip.province_trip_name FROM online_fair_recommended_japanallpass 
                    JOIN province_trip ON
                        province_trip.province_trip_id = online_fair_recommended_japanallpass.province_trip_id
                    WHERE online_fair_page_id = ?
                `, [item.online_fair_page_id]);
                online_fair_recommended_japanallpass = await Promise.all(
                    online_fair_recommended_japanallpass.map(async (prev) => {
                        const parsedArray = JSON.parse(prev.trip_planner_id).flat();
                        let finalArray = await Promise.all(
                            parsedArray.map(async (trip_id) => {
                                return await getTripDetail(Number(trip_id))
                            })
                        )
                        return {
                            ...prev,
                            tripPlanner: finalArray.flat()
                        };
                    })
                );
                item.online_fair_recommended_japanallpass = online_fair_recommended_japanallpass;

                let [online_fair_recommended_products] = await pool.query(`
                    SELECT * FROM online_fair_recommended_products
                    WHERE online_fair_page_id = ?
                `, [item.online_fair_page_id]);
                online_fair_recommended_products = await Promise.all(
                    online_fair_recommended_products.map(async (prev) => {
                        const parsedArray = JSON.parse(prev.products).flat();
                        let finalArray = await Promise.all(
                            parsedArray.map(async (products_id) => {
                                const [products] = await pool.query(
                                    `SELECT * FROM products WHERE products_id = ?`,
                                    [products_id]
                                );
                                for (const item of products) {
                                    const [existing_selected_image] = await pool.query("SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1", [item.products_id]);
                                    if (existing_selected_image.length > 0) {
                                        item.product_cover_img_id = existing_selected_image[0].product_cover_img_id;
                                        item.url_img = existing_selected_image[0].url_img;
                                    } else {
                                        const [result] = await pool.query("SELECT * FROM product_cover_img WHERE products_id = ?", [item.products_id]);
                                        item.product_cover_img_id = result[0].product_cover_img_id;
                                        item.url_img = result[0].url_img;
                                    }
                                }
                                return getProductDetailDataMore(products); // Await the final processed data
                            })
                        );
                        return {
                            ...prev,
                            products: finalArray.flat(), // Now contains fully resolved product details
                        };
                    })
                );
                item.online_fair_recommended_products = online_fair_recommended_products;
            }

            res.json({ data: rows })


        } catch (error) {
            console.error("❌ Decryption Error:", error.message);
            res.status(500).json({ success: false, error: error.message });
        }
    }
}


module.exports = onlineFairController;