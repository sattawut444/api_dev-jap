const pool = require("../../database/index");
const { default: axios } = require("axios");
const moment = require("moment");
const path = require("path");
const fs = require("fs");
const puppeteer = require("puppeteer");
const jwt = require("jsonwebtoken");
const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;

const findDateRange = (trips) => {
  if (!trips.length) return "No Trips Available";

  // Get the earliest start_date and latest end_date
  const minStartDate = new Date(
    Math.min(...trips.map((trip) => new Date(trip.start_date)))
  );
  const maxEndDate = new Date(
    Math.max(...trips.map((trip) => new Date(trip.end_date)))
  );

  // Format the dates
  const startDay = minStartDate.getDate();
  const startMonth = minStartDate.toLocaleString("en-GB", { month: "long" });
  const startYear = minStartDate.getFullYear();

  const endDay = maxEndDate.getDate();
  const endMonth = maxEndDate.toLocaleString("en-GB", { month: "long" });
  const endYear = maxEndDate.getFullYear();

  // ✅ กรณีเดียวกันเป๊ะ
  if (startDay === endDay && startMonth === endMonth && startYear === endYear) {
    return `${startDay} ${startMonth} ${startYear}`;
  }
  // ✅ กรณีเดือนและปีเดียวกัน
  if (startYear === endYear && startMonth === endMonth) {
    return `${startDay} - ${endDay} ${startMonth} ${startYear}`;
  }
  // ✅ กรณีปีเดียวกัน
  if (startYear === endYear) {
    return `${startDay} ${startMonth} - ${endDay} ${endMonth} ${startYear}`;
  }
  // ✅ กรณีข้ามปี
  return `${startDay} ${startMonth} ${startYear} - ${endDay} ${endMonth} ${endYear}`;
};

function modDri(numId) {
  const sub1 = numId % 16;
  const sub1Hex = sub1.toString(16).padStart(2, "0").toUpperCase();
  const sub2 = numId % 4096;
  const sub2Hex = sub2.toString(16).padStart(3, "0").toUpperCase();
  const sub3Hex = numId.toString(16).padStart(6, "0").toUpperCase();

  return `${sub1Hex}/${sub2Hex}/${sub3Hex}`;
}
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

const toBangkokTime = (dateString) => {
  const date = new Date(dateString);
  const bangkokTimeOffset = 7 * 60; // Bangkok is UTC+7
  const localTimeOffset = date.getTimezoneOffset(); // Local time offset in minutes
  const adjustedTime = new Date(
    date.getTime() + (bangkokTimeOffset - localTimeOffset) * 60000
  );
  return adjustedTime;
};

function calculateDays(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);

  // Calculate the difference in time (in milliseconds)
  const differenceInTime = end.getTime() - start.getTime();

  // Convert the time difference into days and add 1 to include both the start and end date
  const differenceInDays = differenceInTime / (1000 * 3600 * 24) + 1;

  return differenceInDays;
}

const groupDataByDay = (data) => {
  const groupedData = Object.values(
    data.reduce((acc, curr) => {
      // If day group doesn't exist, create an empty array for that day
      if (!acc[curr.day]) {
        acc[curr.day] = [];
      }

      // Add the current item to the appropriate day group
      acc[curr.day].push(curr);

      return acc;
    }, {})
  );

  return groupedData;
};

const tripplannerController = {
  // ดึงข้อมูลทั่วไป
  getprovince: async (req, res) => {
    try {
      const [rows, fields] = await pool.query(
        `SELECT * FROM province_trip
                 ORDER BY status_popular DESC,
                 CASE WHEN status_popular = 0 THEN province_trip_name END ASC
                 `
      );
      res.json({
        data: rows,
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  getTourismTrip: async (req, res) => {
    try {
      const { province_trip_id, page, pageSize, search, tag } = req.body;
      const offset = (page - 1) * pageSize;

      // First query to get city_trip_ids
      const [rows] = await pool.query(
        "SELECT * FROM city_trip WHERE province_trip_id = ? AND deleted_at IS NULL",
        [province_trip_id]
      );
      const cityTripIds = rows.map((row) => row.city_trip_id);

      let rows2 = [];
      let total = 0;

      if (cityTripIds.length > 0) {
        // Generate the placeholder string for the number of IDs
        const placeholders = cityTripIds.map(() => "?").join(",");

        // Base queries
        let countQuery = `
                    SELECT COUNT(DISTINCT tourism_trip.tourism_trip_id) as total 
                    FROM tourism_trip
                    JOIN tags_tourism_trip ON tourism_trip.tourism_trip_id = tags_tourism_trip.tourism_trip_id
                    WHERE city_trip_id IN (${placeholders}) AND tourism_trip.deleted_at IS NULL
                `;
        let tripQuery = `
                    SELECT DISTINCT tourism_trip.* 
                    FROM tourism_trip
                    JOIN tags_tourism_trip ON tourism_trip.tourism_trip_id = tags_tourism_trip.tourism_trip_id
                    WHERE city_trip_id IN (${placeholders}) AND tourism_trip.deleted_at IS NULL
                `;

        // Array of parameters for queries
        let queryParams = [...cityTripIds];

        // Add search condition if search is provided
        if (search) {
          countQuery += ` AND (tourism_name LIKE ? OR detail LIKE ?)`;
          tripQuery += ` AND (tourism_name LIKE ? OR detail LIKE ?)`;
          queryParams.push(`%${search}%`, `%${search}%`);
        }

        // Add tag filter if tag is provided
        if (tag && tag.length > 0) {
          const tagPlaceholders = tag.map(() => "?").join(",");
          countQuery += ` AND tags_tourism_trip.tags_id IN (${tagPlaceholders})`; // Updated to tag_id
          tripQuery += ` AND tags_tourism_trip.tags_id IN (${tagPlaceholders})`; // Updated to tag_id
          queryParams.push(...tag);
        }

        if (page && pageSize) {
          // Finalize the trip query with pagination
          tripQuery += ` LIMIT ? OFFSET ?`;
        }

        // Query to get the total count of tourism trips
        const [countRows] = await pool.query(countQuery, queryParams);
        total = countRows[0].total;

        // Query to get the paginated tourism trips
        [rows2] = await pool.query(tripQuery, [
          ...queryParams,
          pageSize,
          offset,
        ]);

        //Tran to thai baht
        const [rate_yen_get] = await pool.query(
          `SELECT * FROM currency_uob WHERE currency_id = 1`
        );
        for (const item of rows2) {
          if (rate_yen_get && rate_yen_get.length > 0) {
            item.minPrice = parseFloat(
              parseFloat(item.minPrice) * parseFloat(rate_yen_get[0].price_thb)
            ).toFixed(2);
            item.maxPrice = parseFloat(
              parseFloat(item.maxPrice) * parseFloat(rate_yen_get[0].price_thb)
            ).toFixed(2);
          }
        }
      } else {
        return res.json({
          data: [],
          message: "No tourism_trip found",
          pagination: { page, pageSize, total: 0 },
        });
      }

      // Send response with pagination info
      res.json({
        data: rows2,
        pagination: {
          page,
          pageSize,
          total,
        },
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  getTourismTripProduct: async (req, res) => {
    try {
      const { tourism_trip_id } = req.body;

      // Query the tourism_trip_product and related list_products in a single query
      const [rows] = await pool.query(
        `
                SELECT * 
                FROM tourism_trip_product 
                JOIN list_products 
                ON tourism_trip_product.list_products_id = list_products.list_products_id 
                WHERE tourism_trip_id = ?`,
        [tourism_trip_id]
      );

      // Collect all the products_id that need products_plans
      const productsWithoutPlans = rows
        .filter((product) => product.products_plans_id == 0)
        .map((product) => product.products_id);

      if (productsWithoutPlans.length > 0) {
        // Fetch all products_plans data in a single query
        const [productPlans] = await pool.query(
          `
                    SELECT * 
                    FROM products_plans 
                    WHERE products_id IN (${productsWithoutPlans
                      .map(() => "?")
                      .join(",")})`,
          productsWithoutPlans
        );

        // Map the products_plans back to their respective products
        rows.forEach((product) => {
          if (product.products_plans_id == 0) {
            product.products_plans_id = productPlans
              .filter((plan) => plan.products_id === product.products_id)
              .map((plan) => ({
                products_plans_id: plan.products_plans_id,
                name: plan.name,
                day: plan.day,
              }));
          }
        });
      }

      res.json({ data: rows });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  getTransporttrip: async (req, res) => {
    try {
      const { page, pageSize, search } = req.query; // Get page, pageSize, and search from query parameters
      const offset = (page - 1) * pageSize;

      let countQuery = "SELECT COUNT(*) as total FROM transport_trip";
      let dataQuery = "SELECT transport_trip_id, name FROM transport_trip";
      let queryParams = [];

      // Add search condition if search is provided
      if (search) {
        countQuery += " WHERE name LIKE ?";
        dataQuery += " WHERE name LIKE ?";
        queryParams.push(`%${search}%`);
      }

      // Finalize the query for pagination
      if (page && pageSize) {
        dataQuery += " LIMIT ? OFFSET ?";
        queryParams.push(parseInt(pageSize), parseInt(offset));
      }

      // Query to get the total count of transport trips
      const [countRows] = await pool.query(
        countQuery,
        search ? [`%${search}%`] : []
      );
      const total = countRows[0].total;

      // Query to get the paginated transport trips
      const [rows] = await pool.query(dataQuery, queryParams);

      res.json({
        data: rows,
        pagination: {
          page: parseInt(page),
          pageSize: parseInt(pageSize),
          total, // This is the total number of records
        },
      });
    } catch (error) {
      console.error("Error:", error);
      res
        .status(500)
        .json({ status: "failed", message: "Internal Server Error" });
    }
  },
  getTags: async (req, res) => {
    try {
      const { province_trip_id } = req.query;

      const [rows] = await pool.query(
        "SELECT * FROM city_trip WHERE province_trip_id = ? AND deleted_at IS NULL",
        [province_trip_id]
      );
      const cityTripIds = rows.map((row) => row.city_trip_id);

      let placeholders = "";
      if (cityTripIds.length > 0) {
        placeholders = cityTripIds.join(",");
      }

      const [rows2] = await pool.query(
        `SELECT DISTINCT tags.* FROM tags_tourism_trip 
         JOIN tags ON tags_tourism_trip.tags_id = tags.tags_id
         JOIN tourism_trip ON tags_tourism_trip.tourism_trip_id = tourism_trip.tourism_trip_id
         WHERE tourism_trip.deleted_at IS NULL 
         AND tourism_trip.city_trip_id IN (?)`,
        [cityTripIds] // ✅ ส่ง array เข้าไปตรงๆ
      );

      res.json({ data: rows2 });
    } catch (error) {
      console.error("Error:", error);
      res
        .status(500)
        .json({ status: "failed", message: "Internal Server Error" });
    }
  },
  getprovinceid: async (req, res) => {
    try {
      const { province_trip_id } = req.body;
      const [rows] = await pool.query(
        "SELECT * FROM province_trip WHERE province_trip_id = ?",
        [province_trip_id]
      );

      res.json({
        data: rows,
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  getTourismTripForID: async (req, res) => {
    try {
      const { tourism_trip_id } = req.body;
      const [rows] = await pool.query(
        "SELECT * FROM tourism_trip WHERE tourism_trip_id  = ? ",
        [tourism_trip_id]
      );
      //Tran to thai baht
      const [rate_yen_get] = await pool.query(
        `SELECT * FROM currency_uob WHERE currency_id = 1`
      );
      for (const item of rows) {
        if (rate_yen_get && rate_yen_get.length > 0) {
          item.minPrice = parseFloat(
            parseFloat(item.minPrice) * parseFloat(rate_yen_get[0].price_thb)
          ).toFixed(2);
          item.maxPrice = parseFloat(
            parseFloat(item.maxPrice) * parseFloat(rate_yen_get[0].price_thb)
          ).toFixed(2);
        }
      }

      res.json({
        data: rows,
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  getBanks: async (req, res) => {
    try {
      const [rows] = await pool.query("SELECT * FROM banks");

      res.json({
        data: rows,
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  getYenRate: async (req, res) => {
    const [currency_uob] = await pool.query(
      "SELECT * FROM currency_uob WHERE currency_id = 1"
    );
    const data = currency_uob[0];

    res.json({ data: data });
  },
  getPointRate: async (req, res) => {
    const [rate_point] = await pool.query(
      "SELECT * FROM rate_point WHERE rate_point_id = 1"
    );
    const data = rate_point[0];

    res.json({ data: data });
  },

  // กระบวนการสร้างทริปจะรวมอยู่ใน Basket tripplanner
  checkCreatedBasketTripplanner: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const user_id = sessionData.profile_id;

        const [tripPlanners] = await pool.query(
          "SELECT * FROM basket_trip_planner WHERE user_id = ?",
          [user_id]
        );

        if (tripPlanners.length > 0) {
          const [tripPlanners_detail] = await pool.query(
            "SELECT * FROM basket_trip_planner_list_detail WHERE basket_trip_planner_id = ?",
            [tripPlanners[0].basket_trip_planner_id]
          );
          if (tripPlanners_detail.length === 0) {
            const [tripPlanners_list] = await pool.query(
              "SELECT * FROM basket_trip_planner_list WHERE basket_trip_planner_id = ? ORDER BY basket_trip_planner_list_id ASC",
              [tripPlanners[0].basket_trip_planner_id]
            );

            return res.json({
              status: 0,
              message: "มีการลบรายละเอียดทริปแล้วสำหรับแก้ไข",
              data: {
                tripplanner: tripPlanners[0],
                tripplanner_list: tripPlanners_list,
              },
            });
          } else {
            return res.json({
              status: 1,
              message: "คุณได้สร้าง Model ทริปเรียบร้อย",
            });
          }
        } else if (tripPlanners.length === 0) {
          return res.json({
            status: 0,
            message: "ยังไม่ได้สร้าง Model ทริป",
          });
        } else {
          return res.status(500).send("Internal Server Error");
        }
      });
    } catch (error) {
      console.error("Error:", error);
      return res.status(500).send("Internal Server Error");
    }
  },
  createTrip: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const user_id = sessionData.profile_id;

        let { destinations, name, number_count } = req.body;

        for (const item of destinations) {
          const { province_trip_id, dateRange } = item;
          const number_day = calculateDays(dateRange[0], dateRange[1]);
          item.day = number_day;

          const [rows] = await pool.query(
            "SELECT * FROM model_trip_planner WHERE province_trip_id = ?  AND number_day = ?  AND deleted_at IS NULL",
            [province_trip_id, number_day]
          );
          let model_trip_planner_list = [];
          let model_trip_planner_product = [];
          let model_trip_planner_popular_product = [];
          let model_province_trip = [];

          if (rows.length === 0) {
            return res
              .status(404)
              .json({ error: "No matching trip planner model found." });
          } else {
            const [rows2, fields2] = await pool.query(
              "SELECT * FROM model_trip_planner_list WHERE model_trip_planner_id = ? AND deleted_at IS NULL",
              [rows[0].model_trip_planner_id]
            );
            const [province_trip] = await pool.query(
              "SELECT * FROM province_trip WHERE province_trip_id = ?",
              [rows[0].province_trip_id]
            );
            model_province_trip = province_trip[0];

            for (const row of rows2) {
              if (row.hotel_trip_id != null) {
                const [hotel_trip, fields3] = await pool.query(
                  "SELECT * FROM hotel_trip WHERE hotel_trip_id = ?",
                  [row.hotel_trip_id]
                );
                row.hotel_trip = hotel_trip[0];
              }
              if (row.tourism_trip_id != null) {
                const [tourism_trip, fields4] = await pool.query(
                  "SELECT * FROM tourism_trip WHERE tourism_trip_id = ?",
                  [row.tourism_trip_id]
                );
                row.tourism_trip = tourism_trip[0];
              }
              if (row.transport_trip_id != null) {
                const [transport_trip, fields4] = await pool.query(
                  "SELECT * FROM transport_trip WHERE transport_trip_id = ?",
                  [row.transport_trip_id]
                );
                row.transport_trip = transport_trip[0];
              }
            }
            model_trip_planner_list = rows2;
            const [rows5, fields5] = await pool.query(
              "SELECT * FROM model_trip_planner_product WHERE model_trip_planner_id = ? AND deleted_at IS NULL",
              [rows[0].model_trip_planner_id]
            );

            for (const row5 of rows5) {
              const [products, fields6] = await pool.query(
                "SELECT * FROM products JOIN product_cover_img ON product_cover_img.products_id = products.products_id LEFT JOIN popular_products ON popular_products.products_id = products.products_id WHERE products.products_id = ?",
                [row5.products_id]
              );
              const [products_plans, fields7] = await pool.query(
                "SELECT * FROM products_plans WHERE products_plans_id = ?",
                [row5.products_plans_id]
              );
              row5.product = products[0];
              row5.products_plans = products_plans[0];
            }

            model_trip_planner_product = rows5;

            const [rows7, fields7] = await pool.query(
              "SELECT * FROM model_trip_planner_popular_product WHERE model_trip_planner_id = ? AND deleted_at IS NULL",
              [rows[0].model_trip_planner_id]
            );

            for (const row5 of rows5) {
              const [products, fields6] = await pool.query(
                "SELECT * FROM products JOIN product_cover_img ON product_cover_img.products_id = products.products_id LEFT JOIN popular_products ON popular_products.products_id = products.products_id WHERE products.products_id = ?",
                [row5.products_id]
              );
              const [products_plans, fields7] = await pool.query(
                "SELECT * FROM products_plans WHERE products_plans_id = ?",
                [row5.products_plans_id]
              );
              row5.product = products[0];
              row5.products_plans = products_plans[0];
            }
            model_trip_planner_popular_product = rows7;
          }

          item.trip_planner_list_detail = model_trip_planner_list;
          item.trip_planner_product = model_trip_planner_product;
          item.trip_planner_popular_product =
            model_trip_planner_popular_product;
        }

        const [tripPlanners_aleady_existing] = await pool.query(
          "SELECT * FROM basket_trip_planner WHERE user_id = ?",
          [user_id]
        );

        if (tripPlanners_aleady_existing.length > 0) {
          const [trips_of_the_user] = await pool.query(
            "SELECT basket_trip_planner_id FROM basket_trip_planner WHERE user_id = ?",
            [user_id]
          );

          await pool.query(
            "DELETE FROM basket_trip_planner WHERE user_id = ?",
            [user_id]
          );

          if (trips_of_the_user && trips_of_the_user.length > 0) {
            for (const item of trips_of_the_user) {
              await pool.query(
                "DELETE FROM basket_trip_planner_list WHERE basket_trip_planner_id = ?",
                [item.basket_trip_planner_id]
              );

              await pool.query(
                "DELETE FROM basket_trip_planner_list_detail WHERE basket_trip_planner_id = ?",
                [item.basket_trip_planner_id]
              );

              await pool.query(
                "DELETE FROM basket_trip_planner_popular_product WHERE basket_trip_planner_id = ?",
                [item.basket_trip_planner_id]
              );

              await pool.query(
                "DELETE FROM basket_trip_planner_product WHERE basket_trip_planner_id = ?",
                [item.basket_trip_planner_id]
              );

              await pool.query(
                "DELETE FROM basket_trip_planner_product_other WHERE basket_trip_planner_id = ?",
                [item.basket_trip_planner_id]
              );
            }
          }
        }

        const [result] = await pool.query(
          `INSERT INTO basket_trip_planner (name, user_id, highlights, detail, number_count, budget, number_child, number_adult, created_at, updated_at)
                                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [name, user_id, null, null, number_count, null, 0, number_count]
        );
        const trip_planner_id = result.insertId;

        let earliestStartDate = new Date(destinations[0].dateRange[0]);
        let latestEndDate = new Date(destinations[0].dateRange[1]);

        destinations.forEach((destination) => {
          const startDate = new Date(destination.dateRange[0]);
          const endDate = new Date(destination.dateRange[1]);

          if (startDate < earliestStartDate) {
            earliestStartDate = startDate;
          }

          if (endDate > latestEndDate) {
            latestEndDate = endDate;
          }
        });
        const sum_day = calculateDays(earliestStartDate, latestEndDate);

        let destination_day = 0;
        
        destinations = [...destinations].sort((a, b) => {
          const dateA = new Date(a.dateRange?.[0]);
          const dateB = new Date(b.dateRange?.[0]);

          if (isNaN(dateA)) return 1;
          if (isNaN(dateB)) return -1;
        
          return dateA - dateB;
        });

        for (const destination of destinations) {
          const [destinationResult] = await pool.query(
            `INSERT INTO basket_trip_planner_list (basket_trip_planner_id, day, province_trip_id, start_date, end_date, created_at, updated_at)
                                     VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
            [
              trip_planner_id,
              destination.day,
              destination.province_trip_id,
              toBangkokTime(destination.dateRange[0]),
              toBangkokTime(destination.dateRange[1]),
            ]
          );
          const destination_id = destinationResult.insertId;

          for (const detailItem of destination.trip_planner_list_detail) {
            await pool.query(
              `INSERT INTO basket_trip_planner_list_detail (
                                            basket_trip_planner_id,
                                            basket_trip_planner_list_id,
                                            day,
                                            hotel_trip_id,
                                            hotel_start_time,
                                            hotel_end_time,
                                            tourism_trip_id,
                                            tourism_trip_start_time,
                                            tourism_trip_end_time,
                                            transport_trip_id,
                                            transport_trip_start_time,
                                            transport_trip_end_time,
                                            created_at,
                                            updated_at
                                        )
                                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
              [
                trip_planner_id,
                destination_id,
                detailItem.day + destination_day,
                detailItem.hotel_trip_id,
                detailItem.hotel_start_time,
                detailItem.hotel_end_time,
                detailItem.tourism_trip_id,
                detailItem.tourism_trip_start_time,
                detailItem.tourism_trip_end_time,
                detailItem.transport_trip_id,
                detailItem.transport_trip_start_time,
                detailItem.transport_trip_end_time,
              ]
            );
          }

          destination_day += destination.day;

          for (const productItem of destination.trip_planner_popular_product) {
            await pool.query(
              `INSERT INTO basket_trip_planner_popular_product (basket_trip_planner_id, products_id, products_plans_id, created_at, updated_at)
                                         VALUES (?, ?, ?, NOW(), NOW())`,
              [
                trip_planner_id,
                productItem.products_id,
                productItem.products_plans_id,
              ]
            );
          }

          for (const productItem of destination.trip_planner_product) {
            await pool.query(
              `INSERT INTO basket_trip_planner_product (basket_trip_planner_id, basket_trip_planner_list_id, products_id, products_plans_id, created_at, updated_at)
                                         VALUES (?, ?, ?, ?, NOW(), NOW())`,
              [
                trip_planner_id,
                destination_id, // ใช้ destination_id ที่ผูกกับ trip_planner_list
                productItem.products_id,
                productItem.products_plans_id,
              ]
            );
          }
        }

        const [esim_get] = await pool.query(
          "SELECT * FROM model_trip_planner_product_other WHERE day = ? AND deleted_at IS NULL",
          [sum_day]
        );

        if (esim_get && esim_get.length > 0) {
          for (const productItemOther of esim_get) {
            await pool.query(
              `INSERT INTO basket_trip_planner_product_other (basket_trip_planner_id, products_id, products_plans_id, created_at, updated_at)
                                     VALUES (?, ?, ?, NOW(), NOW())`,
              [
                trip_planner_id,
                productItemOther.products_id,
                productItemOther.products_plans_id,
              ]
            );
          }
        }

        res.json({ success: true, message: "สร้างทริปสำเร็จ" });
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  back: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const user_id = sessionData.profile_id;

        // ดึงข้อมูล trip_planner ตาม user_id
        const [tripPlanners] = await pool.query(
          "SELECT * FROM basket_trip_planner WHERE user_id = ?",
          [user_id]
        );

        // วนลูปผ่านแต่ละ trip_planner
        for (const tripPlanner of tripPlanners) {
          const tripPlannerId = tripPlanner.basket_trip_planner_id;

          // ลบข้อมูล trip_planner_list_detail ที่เกี่ยวข้องกับ trip_planner_id
          await pool.query(
            "DELETE FROM basket_trip_planner_list_detail WHERE basket_trip_planner_id = ?",
            [tripPlannerId]
          );

          // ลบข้อมูล trip_planner_list_detail ที่เกี่ยวข้องกับ trip_planner_id
          await pool.query(
            "DELETE FROM basket_trip_planner_product WHERE basket_trip_planner_id = ?",
            [tripPlannerId]
          );

          await pool.query(
            "DELETE FROM basket_trip_planner_product_other WHERE basket_trip_planner_id = ?",
            [tripPlannerId]
          );

          await pool.query(
            "DELETE FROM basket_trip_planner_popular_product WHERE basket_trip_planner_id = ?",
            [tripPlannerId]
          );
        }

        res.json({ success: true, message: "ย้อนกลับสำเร็จ" });
      });
    } catch (error) {
      console.error("Error:", error);
      res
        .status(500)
        .json({ status: "failed", message: "Internal Server Error" });
    }
  },
  tripDetail: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const user_id = sessionData.profile_id;

        //ดึงข้อมูลหลักทริป
        const [fetch_user_tripplanner] = await pool.query(
          `
                    SELECT * FROM basket_trip_planner WHERE user_id = ?
                `,
          [user_id]
        );

        //ดึง Banner ตามจังหวัดที่เลือก
        for (const item of fetch_user_tripplanner) {
          const [destinations] = await pool.query(
            `
                        SELECT basket_trip_planner_list.province_trip_id, province_trip.image_path, province_trip.country_id FROM basket_trip_planner_list 
                        JOIN province_trip ON
                            province_trip.province_trip_id = basket_trip_planner_list.province_trip_id
                        WHERE basket_trip_planner_id = ?
                    `,
            [item.basket_trip_planner_id]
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

        //ดึงข้อมูลรายละเอียดของ Trip
        let [fetch_user_tripplanner_detail] = await pool.query(
          `
                    SELECT basket_trip_planner_list.basket_trip_planner_list_id, basket_trip_planner_list.basket_trip_planner_id, basket_trip_planner_list.province_trip_id, province_trip.province_trip_name, country.country_code, basket_trip_planner_list.start_date, basket_trip_planner_list.end_date, basket_trip_planner_list.day AS total_days 
                    FROM basket_trip_planner_list 
                    JOIN province_trip ON
                        province_trip.province_trip_id = basket_trip_planner_list.province_trip_id
                    JOIN country ON
                        country.country_id = province_trip.country_id
                    WHERE basket_trip_planner_id = ? 
                    ORDER BY basket_trip_planner_list_id ASC
                `,
          [fetch_user_tripplanner[0].basket_trip_planner_id]
        );

        for (const item of fetch_user_tripplanner_detail) {
          let [trip_detail_lists] = await pool.query(
            `SELECT * FROM basket_trip_planner_list_detail WHERE basket_trip_planner_list_id = ? ORDER BY day ASC`,
            [item.basket_trip_planner_list_id]
          );
          trip_detail_lists = await Promise.all(
            trip_detail_lists.map(async (item2) => {
              let detail_more = {};
              const queries = [];
              if (item2.tourism_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM tourism_trip WHERE tourism_trip_id = ?`,
                      [item2.tourism_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.hotel_trip_id) {
                queries.push(
                  pool
                    .query(`SELECT * FROM hotel_trip WHERE hotel_trip_id = ?`, [
                      item2.hotel_trip_id,
                    ])
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.transport_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM transport_trip WHERE transport_trip_id = ?`,
                      [item2.transport_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              await Promise.all(queries);

              const startTimeForCheckingTimeline =
                item2.transport_trip_start_time ||
                item2.tourism_trip_start_time ||
                item2.hotel_start_time ||
                "00:00:00";

              return { ...item2, ...detail_more, startTimeForCheckingTimeline };
            })
          );
          //ทำการเรียงเวลาจาก 00:00:00 ถึง 23:59:00 (Timeline Ordering)
          trip_detail_lists = trip_detail_lists.sort((a, b) => {
            return a.startTimeForCheckingTimeline.localeCompare(
              b.startTimeForCheckingTimeline
            );
          });
          //เอา startTimeForCheckingTimeline ออกไปจาก Object
          trip_detail_lists = trip_detail_lists.map(
            ({ startTimeForCheckingTimeline, ...rest }) => rest
          );
          item.trip_detail_lists = groupDataByDay(trip_detail_lists);
        }

        fetch_user_tripplanner_detail = fetch_user_tripplanner_detail.flatMap(
          (item) => {
            return item.trip_detail_lists.map((dayDetails) => {
              return {
                basket_trip_planner_list_id: item.basket_trip_planner_list_id,
                basket_trip_planner_id: item.basket_trip_planner_id,
                province_trip_id: item.province_trip_id,
                province_trip_name: item.province_trip_name,
                country_code: item.country_code,
                start_date: item.start_date,
                end_date: item.end_date,
                total_days: item.total_days,
                day: dayDetails[0].day, // Assign day 1, day 2, etc.
                trip_detail_lists: dayDetails,
              };
            });
          }
        );

        if (fetch_user_tripplanner && fetch_user_tripplanner.length === 0) {
          return res.status(404).json({
            message: "ไม่พบแผนการเดินทางของคุณ กรุณาสร้างแผนการเดินทาง",
          });
        }

        let [trip_planner_jr_popular] = await pool.query(
          `
                    SELECT * FROM basket_trip_planner_popular_product 
                    JOIN products ON
                            products.products_id = basket_trip_planner_popular_product.products_id
                    WHERE	basket_trip_planner_id = ?
                    `,
          [fetch_user_tripplanner[0].basket_trip_planner_id]
        );
        for (const item of trip_planner_jr_popular) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
        trip_planner_jr_popular = await getProductDetailDataMore(
          trip_planner_jr_popular
        );

        let [basket_trip_planner_product] = await pool.query(
          `
                    SELECT * FROM basket_trip_planner_product 
                    JOIN products ON
                            products.products_id = basket_trip_planner_product.products_id
                    WHERE basket_trip_planner_id = ?
                    `,
          [fetch_user_tripplanner[0].basket_trip_planner_id]
        );
        for (const item of basket_trip_planner_product) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
        basket_trip_planner_product = await getProductDetailDataMore(
          basket_trip_planner_product
        );

        let [basket_trip_planner_product_other] = await pool.query(
          `
                    SELECT * FROM basket_trip_planner_product_other 
                        JOIN products ON
                            products.products_id = basket_trip_planner_product_other.products_id
                        JOIN basket_trip_planner ON
                            basket_trip_planner.basket_trip_planner_id = basket_trip_planner_product_other.basket_trip_planner_id
                    WHERE basket_trip_planner_product_other.basket_trip_planner_id = ?
                `,
          [fetch_user_tripplanner[0].basket_trip_planner_id]
        );
        for (const item of basket_trip_planner_product_other) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
        basket_trip_planner_product_other = await getProductDetailDataMore(
          basket_trip_planner_product_other
        );

        const [currency_jp_get] = await pool.query(
          "SELECT * FROM currency_uob WHERE currency_id = 1"
        );
        const yen_per_bath = currency_jp_get[0].price_thb;
        const tourism_sum =
          fetch_user_tripplanner_detail
            .flatMap((e) => e.trip_detail_lists)
            .filter((e) => e.tourism_trip_id).length > 0
            ? fetch_user_tripplanner_detail
                .flatMap((e) => e.trip_detail_lists)
                .filter((e) => e.tourism_trip_id)
                .map((e) => parseFloat(e.minPrice) * parseFloat(yen_per_bath))
                .reduce((a, b) => parseFloat(a) + parseFloat(b), [0])
            : 0;
        const accommodation_sum =
          fetch_user_tripplanner_detail
            .flatMap((e) => e.trip_detail_lists)
            .filter((e) => e.hotel_trip_id).length > 0
            ? fetch_user_tripplanner_detail
                .flatMap((e) => e.trip_detail_lists)
                .filter((e) => e.hotel_trip_id)
                .map((e) => parseFloat(e.minPrice) * parseFloat(yen_per_bath))
                .reduce((a, b) => parseFloat(a) + parseFloat(b), [0])
            : 0;
        const products_and_the_others_sum = [
          ...trip_planner_jr_popular,
          ...basket_trip_planner_product,
          ...basket_trip_planner_product_other,
        ]
          .map((e) => e.product_price)
          .filter((price) => price)
          .reduce((a, b) => parseFloat(a) + parseFloat(b), [0]);

        const trip_planner_piechart_data = {
          tourism: parseFloat(tourism_sum).toFixed(2),
          accommodation: parseFloat(accommodation_sum).toFixed(2),
          products_and_the_others: parseFloat(
            products_and_the_others_sum
          ).toFixed(2),
        };

        res.json({
          trip_planner_normal_data: fetch_user_tripplanner[0],
          trip_planner_detail_data: fetch_user_tripplanner_detail,
          trip_planner_popular_jr_products: trip_planner_jr_popular,
          trip_planner_products: basket_trip_planner_product,
          trip_planner_esim: basket_trip_planner_product_other,
          trip_planner_piechart_data: trip_planner_piechart_data,
        });
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  updateEsimBuyStatus: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const user_id = sessionData.profile_id;

        const { esim_buy_status } = req.body;
        await pool.query(
          `
                    UPDATE basket_trip_planner SET esim_buy_status = ?, updated_at = now() WHERE user_id = ?
                `,
          [esim_buy_status, user_id]
        );

        res.json({ success: true, message: "Update eSim status successfully" });
      });
    } catch (error) {
      console.error("Error updating esim status:", error);
      res.status(500).json({ error: "Failed to update esim status." });
    }
  },
  uploadMapImage: async (req, res) => {
    try {
      const basket_trip_planner_id = req.headers["x-basket-trip-planner-id"];

      if (!basket_trip_planner_id) {
        return res
          .status(400)
          .json({ message: "basket_trip_planner_id is required in headers" });
      }

      const id = req.query.user_id; // Extract the ID from the request parameters

      // Fetch the current image URL from the database
      const [existingImageResult] = await pool.query(
        `SELECT map_image FROM basket_trip_planner WHERE basket_trip_planner_id = ? AND user_id = ?`,
        [parseInt(basket_trip_planner_id), id]
      );

      if (existingImageResult && existingImageResult.length === 0) {
        return res.status(404).json({ message: "Trip not found" });
      }

      const existingImageUrl = existingImageResult[0].map_image;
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
        // Check if the file exists and delete it0
        if (fs.existsSync(existingImagePath)) {
          fs.unlinkSync(existingImagePath); // Delete the file
        }
      }

      // Construct the new image URL based on the generated directory
      const imageUrl = `/public-images/trip-map-thumbnail/${modDri(id)}/${
        req.file.filename
      }`;

      // Save or update the new image URL in the database
      const [result] = await pool.query(
        `UPDATE basket_trip_planner SET map_image = ? WHERE basket_trip_planner_id = ?`,
        [imageUrl, basket_trip_planner_id]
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
  captureMapThumbnail: async (req, res) => {
    try {
      const { basket_trip_planner_id } = req.body;

      //ดึงข้อมูลรายละเอียดของ Trip
      let [fetch_user_tripplanner_detail] = await pool.query(
        `SELECT basket_trip_planner_list_id, basket_trip_planner_id, province_trip_id, start_date, end_date, day AS total_days FROM basket_trip_planner_list WHERE basket_trip_planner_id = ? ORDER BY basket_trip_planner_list_id ASC`,
        [basket_trip_planner_id]
      );

      if (
        fetch_user_tripplanner_detail &&
        fetch_user_tripplanner_detail.length === 0
      ) {
        return res.status(404).json({ message: "Trip not found" });
      }

      for (const item of fetch_user_tripplanner_detail) {
        let [trip_detail_lists] = await pool.query(
          `SELECT * FROM basket_trip_planner_list_detail WHERE basket_trip_planner_list_id = ? ORDER BY day ASC`,
          [item.basket_trip_planner_list_id]
        );
        trip_detail_lists = await Promise.all(
          trip_detail_lists.map(async (item2) => {
            let detail_more = {};
            const queries = [];
            if (item2.tourism_trip_id) {
              queries.push(
                pool
                  .query(
                    `SELECT * FROM tourism_trip WHERE tourism_trip_id = ?`,
                    [item2.tourism_trip_id]
                  )
                  .then(([rows]) => {
                    if (rows.length > 0) Object.assign(detail_more, rows[0]);
                  })
              );
            }
            if (item2.hotel_trip_id) {
              queries.push(
                pool
                  .query(`SELECT * FROM hotel_trip WHERE hotel_trip_id = ?`, [
                    item2.hotel_trip_id,
                  ])
                  .then(([rows]) => {
                    if (rows.length > 0) Object.assign(detail_more, rows[0]);
                  })
              );
            }
            if (item2.transport_trip_id) {
              queries.push(
                pool
                  .query(
                    `SELECT * FROM transport_trip WHERE transport_trip_id = ?`,
                    [item2.transport_trip_id]
                  )
                  .then(([rows]) => {
                    if (rows.length > 0) Object.assign(detail_more, rows[0]);
                  })
              );
            }
            await Promise.all(queries);

            const startTimeForCheckingTimeline =
              item2.transport_trip_start_time ||
              item2.tourism_trip_start_time ||
              item2.hotel_start_time ||
              "00:00:00";

            return { ...item2, ...detail_more, startTimeForCheckingTimeline };
          })
        );
        //ทำการเรียงเวลาจาก 00:00:00 ถึง 23:59:00 (Timeline Ordering)
        trip_detail_lists = trip_detail_lists.sort((a, b) => {
          return a.startTimeForCheckingTimeline.localeCompare(
            b.startTimeForCheckingTimeline
          );
        });
        //เอา startTimeForCheckingTimeline ออกไปจาก Object
        trip_detail_lists = trip_detail_lists.map(
          ({ startTimeForCheckingTimeline, ...rest }) => rest
        );
        item.trip_detail_lists = groupDataByDay(trip_detail_lists);
      }

      fetch_user_tripplanner_detail = fetch_user_tripplanner_detail.flatMap(
        (item) => {
          return item.trip_detail_lists.map((dayDetails) => {
            return {
              basket_trip_planner_list_id: item.basket_trip_planner_list_id,
              basket_trip_planner_id: item.basket_trip_planner_id,
              province_trip_id: item.province_trip_id,
              start_date: item.start_date,
              end_date: item.end_date,
              total_days: item.total_days,
              day: dayDetails[0].day, // Assign day 1, day 2, etc.
              trip_detail_lists: dayDetails,
            };
          });
        }
      );

      // ใส่ No ให้แต่ละ list ใน timeline
      fetch_user_tripplanner_detail = fetch_user_tripplanner_detail.flatMap(
        (e) => e.trip_detail_lists.map((e, i) => ({ ...e, no: i + 1 }))
      );

      if (
        !fetch_user_tripplanner_detail ||
        !Array.isArray(fetch_user_tripplanner_detail)
      ) {
        return res.status(400).json({ error: "Invalid map details." });
      }

      // URL หลักของ Google Map Api
      const baseUrl = "https://maps.googleapis.com/maps/api/staticmap";

      // สร้าง Params ตามข่อมูล Detail list
      const markers = fetch_user_tripplanner_detail
        .map((detail, index) => {
          return `markers=color:red%7Clabel:${index.no}%7C${detail.latitude},${detail.longitude}`;
        })
        .join("&");

      // ผลลัพธ์ URL Endpoint เมื่อส่งค่าไปสร้าง Map จาก Google Map
      const mapUrl = `${baseUrl}?size=1200x600&scale=4&${markers}&format=png&key=${GOOGLE_MAPS_API_KEY}`;

      // Fetch API จาก Google Map API
      const response = await axios.get(mapUrl, { responseType: "arraybuffer" });

      //แปลง Binary เป็น Buffer
      const imageBuffer = Buffer.from(response.data, "binary");

      // ส่ง Buffer กลับไปเป็น response
      res.setHeader("Content-Type", "image/webp");
      res.send(imageBuffer);
    } catch (error) {
      console.error("Error capturing map image:", error);
      res.status(500).json({ error: "Failed to capture map image." });
    }
  },
  finishUploadMapImage: async (req, res) => {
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

        const { basket_trip_planner_id } = req.body;
        const user_id = sessionData.profile_id;

        const [basket_trip_planner_existing] = await pool.query(
          `SELECT * FROM basket_trip_planner WHERE basket_trip_planner_id = ? AND user_id = ?`,
          [basket_trip_planner_id, user_id]
        );

        if (
          basket_trip_planner_existing &&
          basket_trip_planner_existing.length === 0
        ) {
          return res.status(404).json({ message: "ไม่พบทริปของคุณ" });
        }

        // Step 1: จับรูปภาพ thumbnail จาก Google Map API
        const response_capture_map_thumbnail = await axios.post(
          `${process.env.API_WEB_ORIGIN}/api/tripplanner/capture_map_thumbnail`,
          {
            basket_trip_planner_id: basket_trip_planner_id,
          },
          {
            withCredentials: true,
            responseType: "arraybuffer",
          }
        );

        const blob = new Blob([response_capture_map_thumbnail.data], {
          type: "image/webp",
        });
        // Step 2: เตรียมไฟล์เป็น Formdata เพื่อส่งเข้า API
        const form = new FormData();
        form.append("map_image", blob, "map_image.webp");

        // Step 3: ส่งรูปภาพไปบันทึกที่โฟลเดอร์ใน Project และ DB
        const response_upload_map_image = await axios.post(
          `${process.env.API_WEB_ORIGIN}/api/tripplanner/upload_map_image?user_id=${user_id}`,
          form,
          {
            headers: {
              "X-Basket-Trip-Planner-Id": basket_trip_planner_id,
            },
            withCredentials: true,
          }
        );

        // Step 4: สำเร็จ
        res.status(200).json({
          success: true,
          message: "อัพโหลดรูปภาพแผนที่สำเร็จ!",
          data: response_upload_map_image.data,
        });
      });
    } catch (error) {
      console.error("Error during upload:", error);

      // Step 5: Send error response if something went wrong
      res.status(500).json({
        message: "Failed to upload map image",
        error: error.message,
      });
    }
  },
  tripDetailTable: async (req, res) => {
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

        const user_id = sessionData.profile_id;

        //ดึงข้อมูลหลักทริป
        const [fetch_user_tripplanner] = await pool.query(
          `
                  SELECT * FROM basket_trip_planner WHERE user_id = ?
              `,
          [user_id]
        );

        if (fetch_user_tripplanner && fetch_user_tripplanner.length === 0) {
          return res
            .status(404)
            .json({ message: "ไม่พบทริปของคุณ กรุณาสร้างทริปก่อน" });
        }

        //ดึงข้อมูลรายละเอียดของ Trip
        let [fetch_user_tripplanner_detail] = await pool.query(
          `
                  SELECT basket_trip_planner_list.basket_trip_planner_list_id, basket_trip_planner_list.basket_trip_planner_id, basket_trip_planner_list.province_trip_id, province_trip.province_trip_name, basket_trip_planner_list.start_date, basket_trip_planner_list.end_date, basket_trip_planner_list.day AS total_days 
                  FROM basket_trip_planner_list 
                  JOIN province_trip ON
                      province_trip.province_trip_id = basket_trip_planner_list.province_trip_id
                  WHERE basket_trip_planner_id = ? 
                  ORDER BY basket_trip_planner_list_id ASC
                  `,
          [fetch_user_tripplanner[0].basket_trip_planner_id]
        );

        for (const item of fetch_user_tripplanner_detail) {
          let [trip_detail_lists] = await pool.query(
            `SELECT * FROM basket_trip_planner_list_detail WHERE basket_trip_planner_list_id = ? ORDER BY day ASC`,
            [item.basket_trip_planner_list_id]
          );
          trip_detail_lists = await Promise.all(
            trip_detail_lists.map(async (item2) => {
              let detail_more = {};
              const queries = [];
              if (item2.tourism_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM tourism_trip WHERE tourism_trip_id = ?`,
                      [item2.tourism_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.hotel_trip_id) {
                queries.push(
                  pool
                    .query(`SELECT * FROM hotel_trip WHERE hotel_trip_id = ?`, [
                      item2.hotel_trip_id,
                    ])
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.transport_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM transport_trip WHERE transport_trip_id = ?`,
                      [item2.transport_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              await Promise.all(queries);

              const startTimeForCheckingTimeline =
                item2.transport_trip_start_time ||
                item2.tourism_trip_start_time ||
                item2.hotel_start_time ||
                "00:00:00";

              return { ...item2, ...detail_more, startTimeForCheckingTimeline };
            })
          );
          //ทำการเรียงเวลาจาก 00:00:00 ถึง 23:59:00 (Timeline Ordering)
          trip_detail_lists = trip_detail_lists.sort((a, b) => {
            return a.startTimeForCheckingTimeline.localeCompare(
              b.startTimeForCheckingTimeline
            );
          });
          //เอา startTimeForCheckingTimeline ออกไปจาก Object
          trip_detail_lists = trip_detail_lists.map(
            ({ startTimeForCheckingTimeline, ...rest }) => rest
          );
          item.trip_detail_lists = groupDataByDay(trip_detail_lists);
        }

        fetch_user_tripplanner_detail = fetch_user_tripplanner_detail.flatMap(
          (item) => {
            return item.trip_detail_lists.map((dayDetails) => {
              return {
                basket_trip_planner_list_id: item.basket_trip_planner_list_id,
                basket_trip_planner_id: item.basket_trip_planner_id,
                province_trip_id: item.province_trip_id,
                province_trip_name: item.province_trip_name,
                start_date: item.start_date,
                end_date: item.end_date,
                total_days: item.total_days,
                day: dayDetails[0].day, // Assign day 1, day 2, etc.
                trip_detail_lists: dayDetails,
              };
            });
          }
        );

        res.json({
          trip_planner_normal_data: fetch_user_tripplanner[0],
          trip_planner_detail_data: fetch_user_tripplanner_detail,
        });
      });
    } catch (error) {
      console.error("Error handling request:", error);
      res.status(500).json({ error: "Failed to handle request" });
    }
  },
  tripExpenseDetailTable: async (req, res) => {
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

        const user_id = sessionData.profile_id;

        //ดึงข้อมูลหลักทริป
        const [fetch_user_tripplanner] = await pool.query(
          `
                  SELECT * FROM basket_trip_planner WHERE user_id = ?
              `,
          [user_id]
        );

        if (fetch_user_tripplanner && fetch_user_tripplanner.length === 0) {
          return res
            .status(404)
            .json({ message: "ไม่พบทริปของคุณ กรุณาสร้างทริปก่อน" });
        }

        //ดึงข้อมูลรายละเอียดของ Trip
        let [fetch_user_tripplanner_detail] = await pool.query(
          `
                  SELECT basket_trip_planner_list.basket_trip_planner_list_id, basket_trip_planner_list.basket_trip_planner_id, basket_trip_planner_list.province_trip_id, province_trip.province_trip_name, country.country_code, basket_trip_planner_list.start_date, basket_trip_planner_list.end_date, basket_trip_planner_list.day AS total_days 
                  FROM basket_trip_planner_list 
                  JOIN province_trip ON
                      province_trip.province_trip_id = basket_trip_planner_list.province_trip_id
                  JOIN country ON
                      country.country_id = province_trip.country_id
                  WHERE basket_trip_planner_id = ? 
                  ORDER BY basket_trip_planner_list_id ASC
              `,
          [fetch_user_tripplanner[0].basket_trip_planner_id]
        );

        for (const item of fetch_user_tripplanner_detail) {
          let [trip_detail_lists] = await pool.query(
            `SELECT * FROM basket_trip_planner_list_detail WHERE basket_trip_planner_list_id = ? ORDER BY day ASC`,
            [item.basket_trip_planner_list_id]
          );
          trip_detail_lists = await Promise.all(
            trip_detail_lists.map(async (item2) => {
              let detail_more = {};
              const queries = [];
              if (item2.tourism_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM tourism_trip WHERE tourism_trip_id = ?`,
                      [item2.tourism_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.hotel_trip_id) {
                queries.push(
                  pool
                    .query(`SELECT * FROM hotel_trip WHERE hotel_trip_id = ?`, [
                      item2.hotel_trip_id,
                    ])
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.transport_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM transport_trip WHERE transport_trip_id = ?`,
                      [item2.transport_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              await Promise.all(queries);

              const startTimeForCheckingTimeline =
                item2.transport_trip_start_time ||
                item2.tourism_trip_start_time ||
                item2.hotel_start_time ||
                "00:00:00";

              return { ...item2, ...detail_more, startTimeForCheckingTimeline };
            })
          );
          //ทำการเรียงเวลาจาก 00:00:00 ถึง 23:59:00 (Timeline Ordering)
          trip_detail_lists = trip_detail_lists.sort((a, b) => {
            return a.startTimeForCheckingTimeline.localeCompare(
              b.startTimeForCheckingTimeline
            );
          });
          //เอา startTimeForCheckingTimeline ออกไปจาก Object
          trip_detail_lists = trip_detail_lists.map(
            ({ startTimeForCheckingTimeline, ...rest }) => rest
          );
          item.trip_detail_lists = groupDataByDay(trip_detail_lists);
        }

        fetch_user_tripplanner_detail = fetch_user_tripplanner_detail.flatMap(
          (item) => {
            return item.trip_detail_lists.map((dayDetails) => {
              return {
                basket_trip_planner_list_id: item.basket_trip_planner_list_id,
                basket_trip_planner_id: item.basket_trip_planner_id,
                province_trip_id: item.province_trip_id,
                province_trip_name: item.province_trip_name,
                country_code: item.country_code,
                start_date: item.start_date,
                end_date: item.end_date,
                total_days: item.total_days,
                day: dayDetails[0].day, // Assign day 1, day 2, etc.
                trip_detail_lists: dayDetails,
              };
            });
          }
        );

        //ดึงอัตราเงิน Yen ต่อเงินไทย 100 บาท
        const [currency_jp_get] = await pool.query(
          "SELECT * FROM currency_uob WHERE currency_id = 1"
        );
        const a_hundred_yen_per_bath = currency_jp_get[0].price_default;

        //ตาราง โรงแรมและที่พัก
        const accommodation =
          fetch_user_tripplanner_detail
            .flatMap((e) => e.trip_detail_lists)
            .filter((e) => e.hotel_trip_id).length > 0
            ? fetch_user_tripplanner_detail
                .flatMap((e) => e.trip_detail_lists)
                .filter((e) => e.hotel_trip_id)
                .map((e) => ({
                  hotel_name: e.hotel_name,
                  group_price_yen: parseFloat(
                    e.price_start * fetch_user_tripplanner[0].number_count
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  group_price_baht: parseFloat(
                    e.price_start *
                      currency_jp_get[0].price_thb *
                      fetch_user_tripplanner[0].number_count
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  individual_price_yen: parseFloat(e.price_start)
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  individual_price_baht: parseFloat(
                    e.price_start * currency_jp_get[0].price_thb
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                }))
            : [];

        //  ตารางสถานที่ท่องเที่ยว
        const tourism =
          fetch_user_tripplanner_detail
            .flatMap((e) => e.trip_detail_lists)
            .filter((e) => e.tourism_trip_id).length > 0
            ? fetch_user_tripplanner_detail
                .flatMap((e) => e.trip_detail_lists)
                .filter((e) => e.tourism_trip_id)
                .map((e) => ({
                  tourism_name: e.tourism_name,
                  group_price_yen: parseFloat(
                    e.minPrice * fetch_user_tripplanner[0].number_count
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  group_price_baht: parseFloat(
                    e.minPrice *
                      currency_jp_get[0].price_thb *
                      fetch_user_tripplanner[0].number_count
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  individual_price_yen: parseFloat(e.minPrice)
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  individual_price_baht: parseFloat(
                    e.minPrice * currency_jp_get[0].price_thb
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                }))
            : [];

        //ตารางสินค้า
        let [trip_planner_jr_popular] = await pool.query(
          `
                  SELECT * FROM basket_trip_planner_popular_product 
                  JOIN products ON
                          products.products_id = basket_trip_planner_popular_product.products_id
                  WHERE	basket_trip_planner_id = ?
                  `,
          [fetch_user_tripplanner[0].basket_trip_planner_id]
        );
        for (const item of trip_planner_jr_popular) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
        trip_planner_jr_popular = await getProductDetailDataMore(
          trip_planner_jr_popular
        );

        let [basket_trip_planner_product] = await pool.query(
          `
                  SELECT * FROM basket_trip_planner_product 
                  JOIN products ON
                          products.products_id = basket_trip_planner_product.products_id
                  WHERE basket_trip_planner_id = ?
                  `,
          [fetch_user_tripplanner[0].basket_trip_planner_id]
        );
        for (const item of basket_trip_planner_product) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
        basket_trip_planner_product = await getProductDetailDataMore(
          basket_trip_planner_product
        );

        let basket_trip_planner_product_other = [];
        if (
          fetch_user_tripplanner[0].esim_buy_status &&
          fetch_user_tripplanner[0].esim_buy_status === 1
        ) {
          [basket_trip_planner_product_other] = await pool.query(
            `
                  SELECT * FROM basket_trip_planner_product_other 
                      JOIN products ON
                          products.products_id = basket_trip_planner_product_other.products_id
                      JOIN basket_trip_planner ON
                          basket_trip_planner.basket_trip_planner_id = basket_trip_planner_product_other.basket_trip_planner_id
                  WHERE basket_trip_planner_product_other.basket_trip_planner_id = ? AND basket_trip_planner.esim_buy_status = 1
              `,
            [fetch_user_tripplanner[0].basket_trip_planner_id]
          );
          for (const item of basket_trip_planner_product_other) {
            const [existing_selected_image] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
              [item.products_id]
            );
            if (existing_selected_image.length > 0) {
              item.product_cover_img_id =
                existing_selected_image[0].product_cover_img_id;
              item.url_img = existing_selected_image[0].url_img;
            } else {
              const [result] = await pool.query(
                "SELECT * FROM product_cover_img WHERE products_id = ?",
                [item.products_id]
              );
              item.product_cover_img_id = result[0].product_cover_img_id;
              item.url_img = result[0].url_img;
            }
          }
          basket_trip_planner_product_other = await getProductDetailDataMore(
            basket_trip_planner_product_other
          );
        }
        const products_and_the_others = [
          ...trip_planner_jr_popular,
          ...basket_trip_planner_product,
          ...basket_trip_planner_product_other,
        ].map((e) => ({
          product_name: e.product_name,
          group_price_yen: parseFloat(
            (e.product_price / currency_jp_get[0].price_thb) *
              fetch_user_tripplanner[0].number_count
          )
            .toFixed(2)
            .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
          group_price_baht: parseFloat(
            e.product_price * fetch_user_tripplanner[0].number_count
          )
            .toFixed(2)
            .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
          individual_price_yen: parseFloat(
            e.product_price / currency_jp_get[0].price_thb
          )
            .toFixed(2)
            .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
          individual_price_baht: parseFloat(e.product_price)
            .toFixed(2)
            .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
        }));

        //ราม Objects
        const trip_planner_detail_data = {
          accommodation: {
            total: [
              {
                name: "ที่พัก",
                group_price_yen:
                  accommodation.length > 0
                    ? parseFloat(
                        accommodation
                          .map((e) =>
                            parseFloat(
                              e.group_price_yen.replace(/,/g, "") || "0"
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                group_price_baht:
                  accommodation.length > 0
                    ? parseFloat(
                        accommodation
                          .map((e) =>
                            parseFloat(
                              e.group_price_baht.replace(/,/g, "") || "0"
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_yen:
                  accommodation.length > 0
                    ? parseFloat(
                        accommodation
                          .map((e) =>
                            parseFloat(
                              e.individual_price_yen.replace(/,/g, "") || "0"
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_baht:
                  accommodation.length > 0
                    ? parseFloat(
                        accommodation
                          .map((e) =>
                            parseFloat(
                              e.individual_price_baht.replace(/,/g, "") || "0"
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
              },
            ],
            normal: accommodation,
          },
          tourism: {
            total: [
              {
                name: "ค่าเข้าสถานที่เที่ยว",
                group_price_yen:
                  tourism.length > 0
                    ? parseFloat(
                        tourism
                          .map((e) =>
                            parseFloat(e.group_price_yen.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                group_price_baht:
                  tourism.length > 0
                    ? parseFloat(
                        tourism
                          .map((e) =>
                            parseFloat(e.group_price_baht.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_yen:
                  tourism.length > 0
                    ? parseFloat(
                        tourism
                          .map((e) =>
                            parseFloat(e.individual_price_yen.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_baht:
                  tourism.length > 0
                    ? parseFloat(
                        tourism
                          .map((e) =>
                            parseFloat(
                              e.individual_price_baht.replace(/,/g, "")
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
              },
            ],
            normal: tourism,
          },
          products_and_the_others: {
            total: [
              {
                name: "ค่าสินค้าและอื่นๆ",
                group_price_yen:
                  products_and_the_others.length > 0
                    ? parseFloat(
                        products_and_the_others
                          .map((e) =>
                            parseFloat(e.group_price_yen.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                group_price_baht:
                  products_and_the_others.length > 0
                    ? parseFloat(
                        products_and_the_others
                          .map((e) =>
                            parseFloat(e.group_price_baht.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_yen:
                  products_and_the_others.length > 0
                    ? parseFloat(
                        products_and_the_others
                          .map((e) =>
                            parseFloat(e.individual_price_yen.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_baht:
                  products_and_the_others.length > 0
                    ? parseFloat(
                        products_and_the_others
                          .map((e) =>
                            parseFloat(
                              e.individual_price_baht.replace(/,/g, "")
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
              },
            ],
            normal: products_and_the_others,
          },
          total: [
            {
              name: "รวม",
              group_price_yen:
                [...accommodation, ...tourism, ...products_and_the_others]
                  .length > 0
                  ? parseFloat(
                      [...accommodation, ...tourism, ...products_and_the_others]
                        .map((e) =>
                          parseFloat(e.group_price_yen.replace(/,/g, ""))
                        )
                        .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                    )
                      .toFixed(2)
                      .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                  : "0.00",
              group_price_baht:
                [...accommodation, ...tourism, ...products_and_the_others]
                  .length > 0
                  ? parseFloat(
                      [...accommodation, ...tourism, ...products_and_the_others]
                        .map((e) =>
                          parseFloat(e.group_price_baht.replace(/,/g, ""))
                        )
                        .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                    )
                      .toFixed(2)
                      .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                  : "0.00",
              individual_price_yen:
                [...accommodation, ...tourism, ...products_and_the_others]
                  .length > 0
                  ? parseFloat(
                      [...accommodation, ...tourism, ...products_and_the_others]
                        .map((e) =>
                          parseFloat(e.individual_price_yen.replace(/,/g, ""))
                        )
                        .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                    )
                      .toFixed(2)
                      .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                  : "0.00",
              individual_price_baht:
                [...accommodation, ...tourism, ...products_and_the_others]
                  .length > 0
                  ? parseFloat(
                      [...accommodation, ...tourism, ...products_and_the_others]
                        .map((e) =>
                          parseFloat(e.individual_price_baht.replace(/,/g, ""))
                        )
                        .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                    )
                      .toFixed(2)
                      .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                  : "0.00",
            },
          ],
        };

        const trip_planner_piechart_data = {
          total: {
            label: "รวม",
            value: trip_planner_detail_data.total[0].individual_price_baht,
          },
          accommodation: {
            label: "่ค่าที่พัก",
            value:
              trip_planner_detail_data.accommodation.total[0]
                .individual_price_baht,
          },
          tourism: {
            label: "ค่าเข้าสถานที่เที่ยว",
            value:
              trip_planner_detail_data.tourism.total[0].individual_price_baht,
          },
          products_and_the_others: {
            label: "ค่าสินค้าและอื่นๆ",
            value:
              trip_planner_detail_data.products_and_the_others.total[0]
                .individual_price_baht,
          },
        };

        res.json({
          a_hundred_yen_per_bath: a_hundred_yen_per_bath,
          trip_planner_normal_data: fetch_user_tripplanner[0],
          trip_planner_detail_data: trip_planner_detail_data,
          pie_chart_data: trip_planner_piechart_data,
        });
      });
    } catch (error) {
      console.error("Error handling request:", error);
      res.status(500).json({ error: "Failed to handle request" });
    }
  },
  saveTrip: async (req, res) => {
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

        const user_id = sessionData.profile_id;

        //ดึงข้อมูลหลักทริป
        const [fetch_user_tripplanner] = await pool.query(
          `
                  SELECT * FROM basket_trip_planner WHERE user_id = ?
              `,
          [user_id]
        );

        if (fetch_user_tripplanner && fetch_user_tripplanner.length === 0) {
          return res
            .status(404)
            .json({ message: "ไม่พบทริปที่สร้าง กรุณาสร้างทริป" });
        }

        const {
          basket_trip_planner_id,
          name,
          highlights,
          detail,
          number_count,
          budget,
          number_child,
          number_adult,
          map_image,
          esim_buy_status,
        } = fetch_user_tripplanner[0];

        const [result] = await pool.query(
          `INSERT INTO trip_planner (name, user_id, highlights, detail, number_count, budget, number_child, number_adult, map_image, created_at, updated_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [
            name,
            user_id,
            highlights,
            detail,
            number_count,
            budget,
            number_child,
            number_adult,
            map_image,
          ]
        );
        const trip_planner_id = result.insertId;

        //ดึงรายละเอียดทริป List
        const [basket_trip_planner_list_data] = await pool.query(
          `
                  SELECT * FROM basket_trip_planner_list WHERE basket_trip_planner_id = ? ORDER BY created_at DESC 
              `,
          [basket_trip_planner_id]
        );

        for (const item of basket_trip_planner_list_data) {
          const basket_trip_planner_list_id = item.basket_trip_planner_list_id;
          //อัพโหลด Trip list
          const [insertedList] = await pool.query(
            `INSERT INTO trip_planner_list (trip_planner_id, day, province_trip_id, start_date, end_date, created_at, updated_at)
                                   VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
            [
              trip_planner_id,
              item.day,
              item.province_trip_id,
              item.start_date,
              item.end_date,
            ]
          );
          const trip_planner_list_id = insertedList.insertId;

          //อัพโหลด Trip detail
          const [basket_trip_detail] = await pool.query(
            `
                      SELECT * FROM basket_trip_planner_list_detail WHERE basket_trip_planner_list_id = ?
                  `,
            [basket_trip_planner_list_id]
          );
          await Promise.all(
            basket_trip_detail.map((item) =>
              pool.query(
                `INSERT INTO trip_planner_list_detail (
                                  trip_planner_id,
                                  trip_planner_list_id,
                                  day,
                                  hotel_trip_id,
                                  hotel_start_time,
                                  hotel_end_time,
                                  tourism_trip_id,
                                  tourism_trip_start_time,
                                  tourism_trip_end_time,
                                  transport_trip_id,
                                  transport_trip_start_time,
                                  transport_trip_end_time,
                                  created_at,
                                  updated_at
                              )
                              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
                [
                  trip_planner_id,
                  trip_planner_list_id,
                  item.day,
                  item.hotel_trip_id,
                  item.hotel_start_time,
                  item.hotel_end_time,
                  item.tourism_trip_id,
                  item.tourism_trip_start_time,
                  item.tourism_trip_end_time,
                  item.transport_trip_id,
                  item.transport_trip_start_time,
                  item.transport_trip_end_time,
                ]
              )
            )
          );

          // อัพโหลดสินค้าทั่วไป
          const [basket_trip_planner_product] = await pool.query(
            `
                      SELECT * FROM basket_trip_planner_product WHERE basket_trip_planner_list_id = ?
                  `,
            [basket_trip_planner_list_id]
          );
          await Promise.all(
            basket_trip_planner_product.map((item) =>
              pool.query(
                `INSERT INTO trip_planner_product (trip_planner_id, trip_planner_list_id, products_id, products_plans_id, created_at, updated_at)
                               VALUES (?, ?, ?, ?, NOW(), NOW())`,
                [
                  trip_planner_id,
                  trip_planner_list_id,
                  item.products_id,
                  item.products_plans_id,
                ]
              )
            )
          );
        }

        // อัพโหลดสินค้ายอดนิยม
        const [basket_trip_planner_popular_product] = await pool.query(
          `
                  SELECT * FROM basket_trip_planner_popular_product WHERE basket_trip_planner_id = ?
              `,
          [basket_trip_planner_id]
        );
        await Promise.all(
          basket_trip_planner_popular_product.map((item) =>
            pool.query(
              `INSERT INTO trip_planner_popular_product (trip_planner_id, products_id, products_plans_id, created_at, updated_at)
                           VALUES (?, ?, ?, NOW(), NOW())`,
              [trip_planner_id, item.products_id, item.products_plans_id]
            )
          )
        );

        //ถ้า Status ของการซื้อ Esim เป็น 1 จะทำการอัพโหลดสินค้า Esim ไปด้วย
        if (esim_buy_status === 1) {
          const [basket_trip_planner_product_other] = await pool.query(
            `
                  SELECT * FROM basket_trip_planner_product_other WHERE basket_trip_planner_id = ?
              `,
            [basket_trip_planner_id]
          );
          await Promise.all(
            basket_trip_planner_product_other.map((item) =>
              pool.query(
                `INSERT INTO trip_planner_product_other (trip_planner_id, products_id, products_plans_id, created_at, updated_at)
                           VALUES (?, ?, ?, NOW(), NOW())`,
                [trip_planner_id, item.products_id, item.products_plans_id]
              )
            )
          );
        }

        //ลบ Basket Tripplanner ที่หลงเหลืออยู่ของ User
        const [basket_trip_planners] = await pool.query(
          "SELECT * FROM basket_trip_planner WHERE user_id = ?",
          [user_id]
        );
        // วนลูปผ่านแต่ละ trip_planner
        await Promise.all(
          basket_trip_planners.map(async (basket_tripPlanner) => {
            const basket_trip_planner_id =
              basket_tripPlanner.basket_trip_planner_id;
            // ลบข้อมูลที่เกี่ยวข้องกับ basket_trip_planner_id
            await Promise.all([
              pool.query(
                "DELETE FROM basket_trip_planner_list WHERE basket_trip_planner_id = ?",
                [basket_trip_planner_id]
              ),
              pool.query(
                "DELETE FROM basket_trip_planner_list_detail WHERE basket_trip_planner_id = ?",
                [basket_trip_planner_id]
              ),
              pool.query(
                "DELETE FROM basket_trip_planner_product WHERE basket_trip_planner_id = ?",
                [basket_trip_planner_id]
              ),
              pool.query(
                "DELETE FROM basket_trip_planner_popular_product WHERE basket_trip_planner_id = ?",
                [basket_trip_planner_id]
              ),
              pool.query(
                "DELETE FROM basket_trip_planner_product_other WHERE basket_trip_planner_id = ?",
                [basket_trip_planner_id]
              ),
              pool.query(
                "DELETE FROM basket_trip_planner WHERE basket_trip_planner_id = ?",
                [basket_trip_planner_id]
              ),
            ]);
          })
        );

        //ดึงข้อมูลรายละเอียดของ Trip
        const [tripplanner_data] = await pool.query(
          `
              SELECT * FROM trip_planner WHERE trip_planner_id = ? AND user_id = ?
              `,
          [trip_planner_id, user_id]
        );

        //ดึง Banner ตามจังหวัดที่เลือก
        for (const item of tripplanner_data) {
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

        // ดึงข้อมูลรายละเอียด Trip Planner
        let [fetch_user_tripplanner_detail] = await pool.query(
          `
                          SELECT trip_planner_list.trip_planner_list_id, trip_planner_list.trip_planner_id, trip_planner_list.province_trip_id, province_trip.province_trip_name, trip_planner_list.start_date, trip_planner_list.end_date, trip_planner_list.day AS total_days 
                          FROM trip_planner_list 
                          JOIN province_trip ON
                              province_trip.province_trip_id = trip_planner_list.province_trip_id
                          WHERE trip_planner_id = ? 
                          `,
          [trip_planner_id]
        );

        for (const item of fetch_user_tripplanner_detail) {
          let [trip_detail_lists] = await pool.query(
            `SELECT * FROM trip_planner_list_detail WHERE trip_planner_list_id = ? ORDER BY day ASC`,
            [item.trip_planner_list_id]
          );
          trip_detail_lists = await Promise.all(
            trip_detail_lists.map(async (item2) => {
              let detail_more = {};
              const queries = [];
              if (item2.tourism_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM tourism_trip WHERE tourism_trip_id = ?`,
                      [item2.tourism_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.hotel_trip_id) {
                queries.push(
                  pool
                    .query(`SELECT * FROM hotel_trip WHERE hotel_trip_id = ?`, [
                      item2.hotel_trip_id,
                    ])
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.transport_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM transport_trip WHERE transport_trip_id = ?`,
                      [item2.transport_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              await Promise.all(queries);

              const startTimeForCheckingTimeline =
                item2.transport_trip_start_time ||
                item2.tourism_trip_start_time ||
                item2.hotel_start_time ||
                "00:00:00";

              return { ...item2, ...detail_more, startTimeForCheckingTimeline };
            })
          );
          //ทำการเรียงเวลาจาก 00:00:00 ถึง 23:59:00 (Timeline Ordering)
          trip_detail_lists = trip_detail_lists.sort((a, b) => {
            return a.startTimeForCheckingTimeline.localeCompare(
              b.startTimeForCheckingTimeline
            );
          });
          //เอา startTimeForCheckingTimeline ออกไปจาก Object
          trip_detail_lists = trip_detail_lists.map(
            ({ startTimeForCheckingTimeline, ...rest }) => rest
          );
          item.trip_detail_lists = groupDataByDay(trip_detail_lists);
        }

        fetch_user_tripplanner_detail = fetch_user_tripplanner_detail
          .flatMap((item) => {
            return item.trip_detail_lists.map((dayDetails) => {
              return {
                trip_planner_list_id: item.trip_planner_list_id,
                trip_planner_id: item.trip_planner_id,
                province_trip_id: item.province_trip_id,
                province_trip_name: item.province_trip_name,
                start_date: item.start_date,
                end_date: item.end_date,
                total_days: item.total_days,
                day: dayDetails[0].day, // Assign day 1, day 2, etc.
                trip_detail_lists: dayDetails,
              };
            });
          })
          .sort((a, b) => a.day - b.day);

        const trip_planner_normal_data = {
          trip_planner_id: trip_planner_id,
          banner_image: tripplanner_data[0].banner_image,
          name: tripplanner_data[0].name,
          data_range: findDateRange(fetch_user_tripplanner_detail),
        };

        res.json({
          success: true,
          trip_planner_normal_data: trip_planner_normal_data,
        });
      });
    } catch (error) {
      console.error("Error handling request:", error);
      res.status(500).json({ error: "Failed to handle request" });
    }
  },
  downloadTripInfoPDF: async (req, res) => {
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

        const user_id = sessionData.profile_id;

        const { trip_planner_id } = req.query; // Fetch the trip planner ID from the URL
        const [tripplanner_data] = await pool.query(
          `
              SELECT * FROM trip_planner WHERE trip_planner_id = ? AND user_id = ?
              `,
          [trip_planner_id, user_id]
        );

        if (tripplanner_data && tripplanner_data.length === 0) {
          return res.status(404).json({ message: "Not found Trip" });
        }

        //ดึง Banner ตามจังหวัดที่เลือก
        for (const item of tripplanner_data) {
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

        const htmlFilePath = path.join(
          __dirname,
          "../../formmail/tripplanner",
          "tripplanner.html"
        ); // Path to the HTML file
        const htmlFilePath1 = path.join(
          __dirname,
          "../../formmail/tripplanner",
          "tripplanner1.html"
        );

        // ทำการใช้งาน Puppetteer เพื่อสร้าง PDF
        const browser = await puppeteer.launch({
          headless: 'old',
          args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        const page = await browser.newPage();

        //ดึงข้อมูลรายละเอียดของ Trip
        let [fetch_user_tripplanner_detail] = await pool.query(
          `
                  SELECT trip_planner_list.trip_planner_list_id, trip_planner_list.trip_planner_id, trip_planner_list.province_trip_id, province_trip.province_trip_name, trip_planner_list.start_date, trip_planner_list.end_date, trip_planner_list.day AS total_days 
                  FROM trip_planner_list 
                  JOIN province_trip ON
                      province_trip.province_trip_id = trip_planner_list.province_trip_id
                  WHERE trip_planner_id = ? 
                  `,
          [trip_planner_id]
        );

        for (const item of fetch_user_tripplanner_detail) {
          let [trip_detail_lists] = await pool.query(
            `SELECT * FROM trip_planner_list_detail WHERE trip_planner_list_id = ? ORDER BY day ASC`,
            [item.trip_planner_list_id]
          );
          trip_detail_lists = await Promise.all(
            trip_detail_lists.map(async (item2) => {
              let detail_more = {};
              const queries = [];
              if (item2.tourism_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM tourism_trip WHERE tourism_trip_id = ?`,
                      [item2.tourism_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.hotel_trip_id) {
                queries.push(
                  pool
                    .query(`SELECT * FROM hotel_trip WHERE hotel_trip_id = ?`, [
                      item2.hotel_trip_id,
                    ])
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.transport_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM transport_trip WHERE transport_trip_id = ?`,
                      [item2.transport_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              await Promise.all(queries);

              const startTimeForCheckingTimeline =
                item2.transport_trip_start_time ||
                item2.tourism_trip_start_time ||
                item2.hotel_start_time ||
                "00:00:00";

              return { ...item2, ...detail_more, startTimeForCheckingTimeline };
            })
          );
          //ทำการเรียงเวลาจาก 00:00:00 ถึง 23:59:00 (Timeline Ordering)
          trip_detail_lists = trip_detail_lists.sort((a, b) => {
            return a.startTimeForCheckingTimeline.localeCompare(
              b.startTimeForCheckingTimeline
            );
          });
          //เอา startTimeForCheckingTimeline ออกไปจาก Object
          trip_detail_lists = trip_detail_lists.map(
            ({ startTimeForCheckingTimeline, ...rest }) => rest
          );
          item.trip_detail_lists = groupDataByDay(trip_detail_lists);
        }

        fetch_user_tripplanner_detail = fetch_user_tripplanner_detail
          .flatMap((item) => {
            return item.trip_detail_lists.map((dayDetails) => {
              return {
                trip_planner_list_id: item.trip_planner_list_id,
                trip_planner_id: item.trip_planner_id,
                province_trip_id: item.province_trip_id,
                province_trip_name: item.province_trip_name,
                start_date: item.start_date,
                end_date: item.end_date,
                total_days: item.total_days,
                day: dayDetails[0].day, // Assign day 1, day 2, etc.
                trip_detail_lists: dayDetails,
              };
            });
          })
          .sort((a, b) => a.day - b.day);

        const chunkArray = (arr, size) => {
          return Array.from(
            { length: Math.ceil(arr.length / size) },
            (_, index) => arr.slice(index * size, index * size + size)
          );
        };

        function cycleNumber(n) {
          const result_no = ((n - 1) % 5) + 1;
          switch (result_no) {
            case 1:
              return "#F3B1BD";
            case 2:
              return "#DCEBBC";
            case 3:
              return "#B2E6F4";
            case 4:
              return "#FBD9C5";
            case 5:
              return "#B2C6E4";
            default:
              return "#FFFFFF"; // Optional: Default color in case of an error
          }
        }

        // ทำ Detail ที่ PDF
        const tripSections3 = fetch_user_tripplanner_detail
          .map((trip) => {
            const activityChunks = chunkArray(trip.trip_detail_lists, 9); // Split into chunks of 5
            return activityChunks
              .map(
                (chunk) => `
                                  <div class="page-break"></div> <!-- Ensures a new page before each new table -->
                                  <div class="container-section2" style="background-color: ${cycleNumber(
                                    trip.day
                                  )}; position: relative;">
                                     <!-- Adding Floating images -->
                                      <!-- Image zone top-left -->
                                      <div style="position: absolute; top: 30px; left: 50px;">
                                          <div style="position: relative; width: 30px; height: 30px;">
                                          <img src="${
                                            process.env.API_WEB_ORIGIN
                                          }/api/tripplanner/img/image_section2_4.svg" style="height: 16px; width: 16px; position: absolute; top: 0px; left: 0px;"/>
                                          <img src="${
                                            process.env.API_WEB_ORIGIN
                                          }/api/tripplanner/img/image_section2_4.svg" style="height: 10px; width: 10px; position: absolute; bottom: 0px; right: 0px;"/>
                                          </div>
                                      </div>
                                      <div style="position: absolute; top: 30px; left: 100px;">
                                          <div style="position: relative; width: 30px; height: 30px;">
                                          <img src="${
                                            process.env.API_WEB_ORIGIN
                                          }/api/tripplanner/img/image_section2_4.svg" style="height: 16px; width: 16px; position: absolute; bottom: 0px; right: 0px;"/>
                                          <img src="${
                                            process.env.API_WEB_ORIGIN
                                          }/api/tripplanner/img/image_section2_4.svg" style="height: 10px; width: 10px; position: absolute; top: 0px; left: 0px;"/>
                                          </div>
                                      </div>
                                      ${
                                        cycleNumber(trip.day) === "#F3B1BD"
                                          ? `<div style="position: absolute; top: 60px; left: 60px;">
                                          <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_pink_1.svg" style="height: 100px; width: 100px;"/>
                                      </div>`
                                          : ""
                                      }
                                      ${
                                        cycleNumber(trip.day) === "#DCEBBC"
                                          ? `<div style="position: absolute; top: 60px; left: 60px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_green_1.svg" style="height: 120px; width: 120px;"/>
                                          </div>`
                                          : ""
                                      }
                                      ${
                                        cycleNumber(trip.day) === "#B2E6F4"
                                          ? `<div style="position: absolute; top: 60px; left: 60px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_blue_1.svg" style="height: 100px; width: 100px;"/>
                                          </div>`
                                          : ""
                                      }
                                      ${
                                        cycleNumber(trip.day) === "#FBD9C5"
                                          ? `<div style="position: absolute; top: 60px; left: 60px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_orange_1.svg" style="height: 120px; width: 120px;"/>
                                          </div>`
                                          : ""
                                      }
                                       ${
                                         cycleNumber(trip.day) === "#B2C6E4"
                                           ? `<div style="position: absolute; top: 60px; left: 60px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_darkblue_1.svg" style="height: 120px; width: 120px;"/>
                                          </div>`
                                           : ""
                                       }
                                      <div style="position: absolute; top: 40px; left: 180px;">
                                          <img src="${
                                            process.env.API_WEB_ORIGIN
                                          }/api/tripplanner/img/image_section2_3.svg" style="height: 40px; width: 40px;"/>
                                      </div>
                                      <div style="position: absolute; top: 100px; left: 200px;">
                                          <img src="${
                                            process.env.API_WEB_ORIGIN
                                          }/api/tripplanner/img/image_section2_6.svg" style="height: 16px; width: 16px;"/>
                                      </div>
                                      <!-- Image zone top-right -->
                                      <div style="position: absolute; top: 20px; right: 50px;">
                                          <img src="${
                                            process.env.API_WEB_ORIGIN
                                          }/api/tripplanner/img/image_section2_3.svg" style="height: 40px; width: 40px;"/>
                                      </div>
                                      <!-- Image zone buttom-right  -->
                                      ${
                                        cycleNumber(trip.day) === "#F3B1BD"
                                          ? `
                                          <div style="position: absolute; bottom: 0px; right: 140px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_pink_3.svg" style="height: 180px; width: 180px;"/>
                                          </div>
                                          <div style="position: absolute; bottom: 0px; right: 60px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_pink_2.svg" style="height: 180px; width: 180px;"/>
                                          </div>
                                          `
                                          : ""
                                      }
                                       ${
                                         cycleNumber(trip.day) === "#DCEBBC"
                                           ? `
                                          <div style="position: absolute; bottom: 0px; right: 60px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_green_2.svg" style="height: 180px; width: 180px;"/>
                                          </div>
                                          `
                                           : ""
                                       }
                                      ${
                                        cycleNumber(trip.day) === "#B2E6F4"
                                          ? `
                                          <div style="position: absolute; bottom: 0px; right: 60px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_blue_2.svg" style="height: 120px; width: 120px;"/>
                                          </div>
                                          `
                                          : ""
                                      }
                                       ${
                                         cycleNumber(trip.day) === "#FBD9C5"
                                           ? `
                                          <div style="position: absolute; bottom: 0px; right: 60px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_orange_2.svg" style="height: 180px; width: 180px;"/>
                                          </div>
                                          `
                                           : ""
                                       }
                                       ${
                                         cycleNumber(trip.day) === "#B2C6E4"
                                           ? `
                                           <div style="position: absolute; bottom: 0px; right: 200px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_darkblue_4.svg" style="height: 60px; width: 60px;"/>
                                          </div>
                                           <div style="position: absolute; bottom: 60px; right: 200px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_darkblue_3.svg" style="height: 60px; width: 60px;"/>
                                          </div>
                                          <div style="position: absolute; bottom: 0px; right: 60px;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section3_darkblue_2.svg" style="height: 150px; width: 150px;"/>
                                          </div>
                                          `
                                           : ""
                                       }
                                      <div style="padding: 80px;">
                                          <h2 style="text-align: center;">Day ${
                                            trip.day
                                          } - ${trip.province_trip_name}</h2> 
                                          <div style="padding: 20px; background-color: white; margin-top: 20px; border-radius: 5%; min-height: 900px; display: flex; flex-direction: column; justify-content: space-between; align-items: center;">
                                          <table>
                                                  <thead>
                                                      <tr>
                                                          <th>เวลา</th>
                                                          <th>สถานที่เที่ยว/การเดินทาง</th>
                                                      </tr>
                                                  </thead>
                                                  <tbody>
                                                      ${chunk
                                                        .map(
                                                          (activity) => `
                                                          <tr>
                                                              <td>
                                                                  ${
                                                                    activity.hotel_trip_id
                                                                      ? activity.hotel_start_time.slice(
                                                                          0,
                                                                          -3
                                                                        )
                                                                      : activity.tourism_trip_id
                                                                      ? activity.tourism_trip_start_time.slice(
                                                                          0,
                                                                          -3
                                                                        )
                                                                      : activity.transport_trip_start_time.slice(
                                                                          0,
                                                                          -3
                                                                        )
                                                                  }
                                                                  -
                                                                  ${
                                                                    activity.hotel_trip_id
                                                                      ? activity.hotel_end_time.slice(
                                                                          0,
                                                                          -3
                                                                        )
                                                                      : activity.tourism_trip_id
                                                                      ? activity.tourism_trip_end_time.slice(
                                                                          0,
                                                                          -3
                                                                        )
                                                                      : activity.transport_trip_end_time.slice(
                                                                          0,
                                                                          -3
                                                                        )
                                                                  }
                                                              </td>
                                                              <td style="display: flex; align-items: center;">
                                                                  ${
                                                                    activity?.image_path_450
                                                                      ? `<img src='https://api.japanallpass.com/images2/${activity.image_path_450}' class='table-image'>`
                                                                      : ""
                                                                  }
                                                              ${
                                                                activity.hotel_trip_id
                                                                  ? activity.hotel_name
                                                                  : activity.tourism_trip_id
                                                                  ? activity.tourism_name
                                                                  : activity.transport_trip_id
                                                                  ? activity.name
                                                                    ? activity.name
                                                                    : "ไม่มี"
                                                                  : "ไม่มี"
                                                              }
                                                              </td>
                                                          </tr>`
                                                        )
                                                        .join("")}
                                                  </tbody>
                                              </table>
                                              <div class="logo" style="padding-bottom: 3%;">
                                                  <img src="${
                                                    process.env.API_WEB_ORIGIN
                                                  }/api/tripplanner/img/jap_logo.webp" alt="JAPAN ALL PASS Logo" style="max-height: 50px; max-width: 100px;">
                                              </div>
                                          </div>
                                      </div>
                                  </div>
                              `
              )
              .join("");
          })
          .join("");

        [fetch_user_tripplanner_detail] = await pool.query(
          `
                      SELECT trip_planner_list.trip_planner_list_id, trip_planner_list.trip_planner_id, trip_planner_list.province_trip_id, province_trip.province_trip_name, country.country_code, trip_planner_list.start_date, trip_planner_list.end_date, trip_planner_list.day AS total_days 
                      FROM trip_planner_list 
                      JOIN province_trip ON
                          province_trip.province_trip_id = trip_planner_list.province_trip_id
                      JOIN country ON
                          country.country_id = province_trip.country_id
                      WHERE trip_planner_id = ? 
                      ORDER BY trip_planner_list_id ASC
                  `,
          [trip_planner_id]
        );

        for (const item of fetch_user_tripplanner_detail) {
          let [trip_detail_lists] = await pool.query(
            `SELECT * FROM trip_planner_list_detail WHERE trip_planner_list_id = ? ORDER BY day ASC`,
            [item.trip_planner_list_id]
          );
          trip_detail_lists = await Promise.all(
            trip_detail_lists.map(async (item2) => {
              let detail_more = {};
              const queries = [];
              if (item2.tourism_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM tourism_trip WHERE tourism_trip_id = ?`,
                      [item2.tourism_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.hotel_trip_id) {
                queries.push(
                  pool
                    .query(`SELECT * FROM hotel_trip WHERE hotel_trip_id = ?`, [
                      item2.hotel_trip_id,
                    ])
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.transport_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM transport_trip WHERE transport_trip_id = ?`,
                      [item2.transport_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              await Promise.all(queries);

              const startTimeForCheckingTimeline =
                item2.transport_trip_start_time ||
                item2.tourism_trip_start_time ||
                item2.hotel_start_time ||
                "00:00:00";

              return { ...item2, ...detail_more, startTimeForCheckingTimeline };
            })
          );
          //ทำการเรียงเวลาจาก 00:00:00 ถึง 23:59:00 (Timeline Ordering)
          trip_detail_lists = trip_detail_lists.sort((a, b) => {
            return a.startTimeForCheckingTimeline.localeCompare(
              b.startTimeForCheckingTimeline
            );
          });
          //เอา startTimeForCheckingTimeline ออกไปจาก Object
          trip_detail_lists = trip_detail_lists.map(
            ({ startTimeForCheckingTimeline, ...rest }) => rest
          );
          item.trip_detail_lists = groupDataByDay(trip_detail_lists);
        }

        fetch_user_tripplanner_detail = fetch_user_tripplanner_detail.flatMap(
          (item) => {
            return item.trip_detail_lists.map((dayDetails) => {
              return {
                trip_planner_list_id: item.trip_planner_list_id,
                trip_planner_id: item.trip_planner_id,
                province_trip_id: item.province_trip_id,
                province_trip_name: item.province_trip_name,
                country_code: item.country_code,
                start_date: item.start_date,
                end_date: item.end_date,
                total_days: item.total_days,
                day: dayDetails[0].day, // Assign day 1, day 2, etc.
                trip_detail_lists: dayDetails,
              };
            });
          }
        );

        //ดึงอัตราเงิน Yen ต่อเงินไทย 100 บาท
        const [currency_jp_get] = await pool.query(
          "SELECT * FROM currency_uob WHERE currency_id = 1"
        );
        const a_hundred_yen_per_bath = currency_jp_get[0].price_default;

        //ตาราง โรงแรมและที่พัก
        const accommodation =
          fetch_user_tripplanner_detail
            .flatMap((e) => e.trip_detail_lists)
            .filter((e) => e.hotel_trip_id).length > 0
            ? fetch_user_tripplanner_detail
                .flatMap((e) => e.trip_detail_lists)
                .filter((e) => e.hotel_trip_id)
                .map((e) => ({
                  hotel_name: e.hotel_name,
                  group_price_yen: parseFloat(
                    e.price_start * tripplanner_data[0].number_count
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  group_price_baht: parseFloat(
                    e.price_start *
                      currency_jp_get[0].price_thb *
                      tripplanner_data[0].number_count
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  individual_price_yen: parseFloat(e.price_start)
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  individual_price_baht: parseFloat(
                    e.price_start * currency_jp_get[0].price_thb
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                }))
            : [];

        //  ตารางสถานที่ท่องเที่ยว
        const tourism =
          fetch_user_tripplanner_detail
            .flatMap((e) => e.trip_detail_lists)
            .filter((e) => e.tourism_trip_id).length > 0
            ? fetch_user_tripplanner_detail
                .flatMap((e) => e.trip_detail_lists)
                .filter((e) => e.tourism_trip_id)
                .map((e) => ({
                  tourism_name: e.tourism_name,
                  group_price_yen: parseFloat(
                    e.minPrice * tripplanner_data[0].number_count
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  group_price_baht: parseFloat(
                    e.minPrice *
                      currency_jp_get[0].price_thb *
                      tripplanner_data[0].number_count
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  individual_price_yen: parseFloat(e.minPrice)
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                  individual_price_baht: parseFloat(
                    e.minPrice * currency_jp_get[0].price_thb
                  )
                    .toFixed(2)
                    .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
                }))
            : [];

        //ตารางสินค้า
        let [trip_planner_jr_popular] = await pool.query(
          `
                  SELECT * FROM trip_planner_popular_product 
                  JOIN products ON
                          products.products_id = trip_planner_popular_product.products_id
                  WHERE trip_planner_id = ?
                  `,
          [trip_planner_id]
        );
        for (const item of trip_planner_jr_popular) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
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
          [trip_planner_id]
        );
        for (const item of trip_planner_product) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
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
          [trip_planner_id]
        );
        for (const item of trip_planner_product_other) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
        trip_planner_product_other = await getProductDetailDataMore(
          trip_planner_product_other
        );
        const products_and_the_others = [
          ...trip_planner_jr_popular,
          ...trip_planner_product,
          ...trip_planner_product_other,
        ].map((e) => ({
          product_name: e.product_name,
          group_price_yen: parseFloat(
            (e.product_price / currency_jp_get[0].price_thb) *
              tripplanner_data[0].number_count
          )
            .toFixed(2)
            .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
          group_price_baht: parseFloat(
            e.product_price * tripplanner_data[0].number_count
          )
            .toFixed(2)
            .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
          individual_price_yen: parseFloat(
            e.product_price / currency_jp_get[0].price_thb
          )
            .toFixed(2)
            .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
          individual_price_baht: parseFloat(e.product_price)
            .toFixed(2)
            .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
        }));

        //ราม Objects
        const trip_planner_detail_data = {
          accommodation: {
            total: [
              {
                name: "ที่พัก",
                group_price_yen:
                  accommodation.length > 0
                    ? parseFloat(
                        accommodation
                          .map((e) =>
                            parseFloat(
                              e.group_price_yen.replace(/,/g, "") || "0"
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                group_price_baht:
                  accommodation.length > 0
                    ? parseFloat(
                        accommodation
                          .map((e) =>
                            parseFloat(
                              e.group_price_baht.replace(/,/g, "") || "0"
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_yen:
                  accommodation.length > 0
                    ? parseFloat(
                        accommodation
                          .map((e) =>
                            parseFloat(
                              e.individual_price_yen.replace(/,/g, "") || "0"
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_baht:
                  accommodation.length > 0
                    ? parseFloat(
                        accommodation
                          .map((e) =>
                            parseFloat(
                              e.individual_price_baht.replace(/,/g, "") || "0"
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
              },
            ],
            normal: accommodation,
          },
          tourism: {
            total: [
              {
                name: "ค่าเข้าสถานที่เที่ยว",
                group_price_yen:
                  tourism.length > 0
                    ? parseFloat(
                        tourism
                          .map((e) =>
                            parseFloat(e.group_price_yen.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                group_price_baht:
                  tourism.length > 0
                    ? parseFloat(
                        tourism
                          .map((e) =>
                            parseFloat(e.group_price_baht.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_yen:
                  tourism.length > 0
                    ? parseFloat(
                        tourism
                          .map((e) =>
                            parseFloat(e.individual_price_yen.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_baht:
                  tourism.length > 0
                    ? parseFloat(
                        tourism
                          .map((e) =>
                            parseFloat(
                              e.individual_price_baht.replace(/,/g, "")
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
              },
            ],
            normal: tourism,
          },
          products_and_the_others: {
            total: [
              {
                name: "ค่าสินค้าและอื่นๆ",
                group_price_yen:
                  products_and_the_others.length > 0
                    ? parseFloat(
                        products_and_the_others
                          .map((e) =>
                            parseFloat(e.group_price_yen.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                group_price_baht:
                  products_and_the_others.length > 0
                    ? parseFloat(
                        products_and_the_others
                          .map((e) =>
                            parseFloat(e.group_price_baht.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_yen:
                  products_and_the_others.length > 0
                    ? parseFloat(
                        products_and_the_others
                          .map((e) =>
                            parseFloat(e.individual_price_yen.replace(/,/g, ""))
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
                individual_price_baht:
                  products_and_the_others.length > 0
                    ? parseFloat(
                        products_and_the_others
                          .map((e) =>
                            parseFloat(
                              e.individual_price_baht.replace(/,/g, "")
                            )
                          )
                          .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                      )
                        .toFixed(2)
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    : "0.00",
              },
            ],
            normal: products_and_the_others,
          },
          total: [
            {
              name: "รวม",
              group_price_yen:
                [...accommodation, ...tourism, ...products_and_the_others]
                  .length > 0
                  ? parseFloat(
                      [...accommodation, ...tourism, ...products_and_the_others]
                        .map((e) =>
                          parseFloat(e.group_price_yen.replace(/,/g, ""))
                        )
                        .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                    )
                      .toFixed(2)
                      .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                  : "0.00",
              group_price_baht:
                [...accommodation, ...tourism, ...products_and_the_others]
                  .length > 0
                  ? parseFloat(
                      [...accommodation, ...tourism, ...products_and_the_others]
                        .map((e) =>
                          parseFloat(e.group_price_baht.replace(/,/g, ""))
                        )
                        .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                    )
                      .toFixed(2)
                      .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                  : "0.00",
              individual_price_yen:
                [...accommodation, ...tourism, ...products_and_the_others]
                  .length > 0
                  ? parseFloat(
                      [...accommodation, ...tourism, ...products_and_the_others]
                        .map((e) =>
                          parseFloat(e.individual_price_yen.replace(/,/g, ""))
                        )
                        .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                    )
                      .toFixed(2)
                      .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                  : "0.00",
              individual_price_baht:
                [...accommodation, ...tourism, ...products_and_the_others]
                  .length > 0
                  ? parseFloat(
                      [...accommodation, ...tourism, ...products_and_the_others]
                        .map((e) =>
                          parseFloat(e.individual_price_baht.replace(/,/g, ""))
                        )
                        .reduce((a, b) => parseFloat(a) + parseFloat(b), 0)
                    )
                      .toFixed(2)
                      .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                  : "0.00",
            },
          ],
        };

        const trip_planner_piechart_data = {
          accommodation: {
            label: "่ค่าที่พัก",
            value:
              trip_planner_detail_data.accommodation.total[0]
                .individual_price_baht,
          },
          tourism: {
            label: "ค่าเข้าสถานที่เที่ยว",
            value:
              trip_planner_detail_data.tourism.total[0].individual_price_baht,
          },
          products_and_the_others: {
            label: "ค่าสินค้าและอื่นๆ",
            value:
              trip_planner_detail_data.products_and_the_others.total[0]
                .individual_price_baht,
          },
        };

        const rowsPerPage = 20;
        let allRows = [];

        // Generate all tourism rows
        const accommodation_rows_total =
          trip_planner_detail_data.accommodation.total.map(
            (item) =>
              `<tr class="category" style="background-color: #EBEBEB;">
                                  <td>${item.name}</td>
                                  <td>${item.group_price_yen}</td>
                                  <td>${item.group_price_baht}</td>
                                  <td>${item.individual_price_yen}</td>
                                  <td>${item.individual_price_baht}</td>
                              </tr>`
          );
        allRows = allRows.concat(accommodation_rows_total);
        const accommodation_rows =
          trip_planner_detail_data.accommodation.normal.map(
            (item) =>
              `<tr>
                                  <td>${item.hotel_name}</td>
                                  <td>${item.group_price_yen}</td>
                                  <td>${item.group_price_baht}</td>
                                  <td>${item.individual_price_yen}</td>
                                  <td>${item.individual_price_baht}</td>
                              </tr>`
          );
        allRows = allRows.concat(accommodation_rows);

        // Generate all tourism rows
        const tourism_rows_total = trip_planner_detail_data.tourism.total.map(
          (item) =>
            `<tr class="category" style="background-color: #EBEBEB;">
                                  <td>${item.name}</td>
                                  <td>${item.group_price_yen}</td>
                                  <td>${item.group_price_baht}</td>
                                  <td>${item.individual_price_yen}</td>
                                  <td>${item.individual_price_baht}</td>
                              </tr>`
        );
        allRows = allRows.concat(tourism_rows_total);
        const tourism_rows = trip_planner_detail_data.tourism.normal.map(
          (item) =>
            `<tr>
                                  <td>${item.tourism_name}</td>
                                  <td>${item.group_price_yen}</td>
                                  <td>${item.group_price_baht}</td>
                                  <td>${item.individual_price_yen}</td>
                                  <td>${item.individual_price_baht}</td>
                              </tr>`
        );
        allRows = allRows.concat(tourism_rows);

        // Generate all product rows
        const product_rows_total =
          trip_planner_detail_data.products_and_the_others.total.map(
            (item) =>
              `<tr class="category" style="background-color: #EBEBEB;">
                              <td>${item.name}</td>
                              <td>${item.group_price_yen}</td>
                              <td>${item.group_price_baht}</td>
                              <td>${item.individual_price_yen}</td>
                              <td>${item.individual_price_baht}</td>
                          </tr>`
          );
        allRows = allRows.concat(product_rows_total);
        const product_rows =
          trip_planner_detail_data.products_and_the_others.normal.map(
            (item) =>
              `<tr>
                              <td>${item.product_name}</td>
                              <td>${item.group_price_yen}</td>
                              <td>${item.group_price_baht}</td>
                              <td>${item.individual_price_yen}</td>
                              <td>${item.individual_price_baht}</td>
                          </tr>`
          );
        allRows = allRows.concat(product_rows);

        // Generate total price
        const total_price = trip_planner_detail_data.total.map(
          (value) =>
            `<tr class="category" style="background-color: #EBEBEB;">
                  <td>${value.name}</td>
                  <td>${value.group_price_yen}</td>
                  <td>${value.group_price_baht}</td>
                  <td>${value.individual_price_yen}</td>
                  <td>${value.individual_price_baht}</td>
                  </tr>`
        );
        allRows = allRows.concat(total_price);

        // Split allRows into chunks of 10 rows each
        const rowChunks = [
          ...Array(Math.ceil(allRows.length / rowsPerPage)),
        ].map((_, i) => allRows.slice(i * rowsPerPage, (i + 1) * rowsPerPage));
        //Check the number of last page's rows
        const lastPageRowCount =
          rowChunks.length > 0 ? rowChunks[rowChunks.length - 1].length : 0;

        let chartHtml = `
                          <html>
                          <head>
                              <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
                          </head>
                          <body>
                              <canvas id="expenseChart" width="400" height="400"></canvas>
                              <script>
                                  window.onload = function() {
                                      const totalValue = (${parseFloat(
                                        trip_planner_piechart_data.accommodation.value.replace(
                                          /,/g,
                                          ""
                                        )
                                      )} + ${parseFloat(
          trip_planner_piechart_data.tourism.value.replace(/,/g, "")
        )} + ${parseFloat(
          trip_planner_piechart_data.products_and_the_others.value.replace(
            /,/g,
            ""
          )
        )}).toLocaleString();
                                      Chart.register({
                                          id: 'centerText',
                                          beforeDraw: (chart) => {
                                              const width = chart.width,
                                                  height = chart.height,
                                                  ctx = chart.ctx;
                                              
                                              ctx.restore();
                                              ctx.textAlign = "center";
                                              ctx.textBaseline = "middle";
              
                                              // Draw the total price
                                              ctx.font = "bold 34px Arial"; // **Set total price font size**
                                              ctx.fillStyle = "#000"; // **Set text color**
                                              ctx.fillText(totalValue, width / 2, height / 2 - 10); // **Move up slightly**
              
                                              // Draw the currency below
                                              ctx.font = "28px Arial"; // **Set currency font size**
                                              ctx.fillText("บาท", width / 2, height / 2 + 25); // **Move down slightly**
              
                                              ctx.save();
                                          }
                                      });
              
                                      const ctx = document.getElementById('expenseChart').getContext('2d');
                                      new Chart(ctx, {
                                          type: 'doughnut',
                                          data: {
                                              labels: ["${
                                                trip_planner_piechart_data
                                                  .accommodation.label
                                              }", "${
          trip_planner_piechart_data.tourism.label
        }", "${trip_planner_piechart_data.products_and_the_others.label}"],
                                              datasets: [{
                                                  data: [${parseFloat(
                                                    trip_planner_piechart_data.accommodation.value.replace(
                                                      /,/g,
                                                      ""
                                                    )
                                                  )}, ${parseFloat(
          trip_planner_piechart_data.tourism.value.replace(/,/g, "")
        )}, ${parseFloat(
          trip_planner_piechart_data.products_and_the_others.value.replace(
            /,/g,
            ""
          )
        )}],
                                                  backgroundColor: ["#ff4d4f", "#00bcd4", "#8bc34a"],
                                                  borderWidth: 0
                                              }]
                                          },
                                          options: {
                                              responsive: false,
                                              maintainAspectRatio: false,
                                              cutout: "65%", // Creates the donut effect
                                              animation: {
                                                  onComplete: () => {
                                                      window.chartRendered = true;
                                                  }
                                              },
                                              plugins: {
                                                  centerText: true // Activating the custom plugin
                                              }
                                          }
                                      });
                                  };
                              </script>
                          </body>
                      </html>
                      `;

        // Load chart HTML into Puppeteer and wait for rendering
        await page.setContent(chartHtml, { waitUntil: "networkidle0" });

        // Wait for Chart.js to finish rendering
        await page.waitForFunction(() => window.chartRendered === true);

        // Convert the chart into a Base64 image
        const pieChartImage = await page.evaluate(() => {
          const canvas = document.getElementById("expenseChart");
          return canvas.toDataURL("image/png");
        });

        // Generate paginated sections using .map()
        const tripSections4 = rowChunks
          .map(
            (chunk, index) => `
                              <div class="container-section2" style="background-color: #C0C0C0; position: relative;">
                                  <div style="padding: 80px;">
                                      <h1 style="text-align: center;">ค่าใช้จ่าย</h1>
                                         <!-- Adding Floating images -->
                              <!-- Image zone top-left -->
                              <div style="position: absolute; top: 30px; left: 50px;">
                                  <div style="position: relative; width: 30px; height: 30px;">
                                  <img src="${
                                    process.env.API_WEB_ORIGIN
                                  }/api/tripplanner/img/image_section2_4.svg" style="height: 16px; width: 16px; position: absolute; top: 0px; left: 0px;"/>
                                  <img src="${
                                    process.env.API_WEB_ORIGIN
                                  }/api/tripplanner/img/image_section2_4.svg" style="height: 10px; width: 10px; position: absolute; bottom: 0px; right: 0px;"/>
                                  </div>
                              </div>
                              <div style="position: absolute; top: 30px; left: 100px;">
                                  <div style="position: relative; width: 30px; height: 30px;">
                                  <img src="${
                                    process.env.API_WEB_ORIGIN
                                  }/api/tripplanner/img/image_section2_4.svg" style="height: 16px; width: 16px; position: absolute; bottom: 0px; right: 0px;"/>
                                  <img src="${
                                    process.env.API_WEB_ORIGIN
                                  }/api/tripplanner/img/image_section2_4.svg" style="height: 10px; width: 10px; position: absolute; top: 0px; left: 0px;"/>
                                  </div>
                              </div>
                              <div style="position: absolute; top: 60px; left: 60px;">
                                  <img src="${
                                    process.env.API_WEB_ORIGIN
                                  }/api/tripplanner/img/image_section5_1.svg" style="height: 100px; width: 100px;"/>
                              </div>
                              <div style="position: absolute; top: 40px; left: 180px;">
                                  <img src="${
                                    process.env.API_WEB_ORIGIN
                                  }/api/tripplanner/img/image_section2_3.svg" style="height: 40px; width: 40px;"/>
                              </div>
                              <div style="position: absolute; top: 100px; left: 200px;">
                                  <img src="${
                                    process.env.API_WEB_ORIGIN
                                  }/api/tripplanner/img/image_section2_6.svg" style="height: 16px; width: 16px;"/>
                              </div>
                              <!-- Image zone top-right -->
                              <div style="position: absolute; top: 20px; right: 50px;">
                                  <img src="${
                                    process.env.API_WEB_ORIGIN
                                  }/api/tripplanner/img/image_section2_3.svg" style="height: 40px; width: 40px;"/>
                              </div>
                              <!-- Image zone buttom-left  -->
                              <div style="position: absolute; bottom: 110px; left: 110px;">
                                  <img src="${
                                    process.env.API_WEB_ORIGIN
                                  }/api/tripplanner/img/image_section2_7.svg" style="height: 60px; width: 60px;"/>
                              </div>
                              <!-- Image zone buttom-right  -->
                              <div style="position: absolute; bottom: 30px; right: 60px;">
                                  <img src="${
                                    process.env.API_WEB_ORIGIN
                                  }/api/tripplanner/img/image_section5_2.svg" style="height: 100px; width: 100px;"/>
                              </div>
                                      <div style="background-color: white; padding: 10px; margin-top: 20px; height: 900px; border-radius: 5%; display: flex; flex-direction: column; justify-content: space-between; align-items: center;">
                                          <div>
                                              <table>
                                                  <thead>
                                                      <tr>
                                                          <th rowspan="2" style="width: 250px; white-space: nowrap; text-align: left;">รายการ</th>
                                                          <th colspan="2">กลุ่ม (${
                                                            tripplanner_data[0]
                                                              .number_count
                                                          } คน)</th>
                                                          <th colspan="2">รายบุคคล</th>
                                                      </tr>
                                                      <tr>
                                                          <th>ราคา (๋JPY)</th>
                                                          <th>ราคา (THB)</th>
                                                          <th>ราคา (๋JPY)</th>
                                                          <th>ราคา (THB)</th>
                                                      </tr>
                                                  </thead>
                                                  <tbody>
                                                      ${chunk.join(
                                                        ""
                                                      )} <!-- Render 10 rows per table -->
                                                  </tbody>
                                              </table>
                                              ${
                                                rowChunks.length - 1 === index
                                                  ? `<div style="font-size: x-small; margin-left: 10px; margin-bottom: 30px;">คำนวณอัตราแลกเปลี่ยน 100 เยน = ${a_hundred_yen_per_bath} บาท
                                                </div>`
                                                  : ""
                                              }
                                              ${
                                                lastPageRowCount &&
                                                lastPageRowCount < 15 &&
                                                rowChunks.length - 1 === index
                                                  ? `<div style="display: flex; justify-content: center;">
                                                      <img src="${pieChartImage}" style="width: 200px; height: 200px;">
                                                  </div>`
                                                  : ""
                                              }
                                          </div>
                                          <div class="logo" style="position: absolute; bottom: 110px; left: 44%;">
                                              <img src="${
                                                process.env.API_WEB_ORIGIN
                                              }/api/tripplanner/img/jap_logo.webp" alt="JAPAN ALL PASS Logo" style="max-height: 50px; max-width: 100px;">
                                          </div>
                                      </div>
                                  </div>
                              </div>
                          `
          )
          .join(""); // Convert the array to a string

        const tripSections5 = `
                       <div class="container-section2" style="background-color: #C0C0C0; position: relative;">
                                  <div style="padding: 80px;">
                                      <h1 style="text-align: center;">ค่าใช้จ่าย</h1>
                                         <!-- Adding Floating images -->
                              <!-- Image zone top-left -->
                              <div style="position: absolute; top: 30px; left: 50px;">
                                  <div style="position: relative; width: 30px; height: 30px;">
                                  <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section2_4.svg" style="height: 16px; width: 16px; position: absolute; top: 0px; left: 0px;"/>
                                  <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section2_4.svg" style="height: 10px; width: 10px; position: absolute; bottom: 0px; right: 0px;"/>
                                  </div>
                              </div>
                              <div style="position: absolute; top: 30px; left: 100px;">
                                  <div style="position: relative; width: 30px; height: 30px;">
                                  <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section2_4.svg" style="height: 16px; width: 16px; position: absolute; bottom: 0px; right: 0px;"/>
                                  <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section2_4.svg" style="height: 10px; width: 10px; position: absolute; top: 0px; left: 0px;"/>
                                  </div>
                              </div>
                              <div style="position: absolute; top: 60px; left: 60px;">
                                  <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section5_1.svg" style="height: 100px; width: 100px;"/>
                              </div>
                              <div style="position: absolute; top: 40px; left: 180px;">
                                  <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section2_3.svg" style="height: 40px; width: 40px;"/>
                              </div>
                              <div style="position: absolute; top: 100px; left: 200px;">
                                  <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section2_6.svg" style="height: 16px; width: 16px;"/>
                              </div>
                              <!-- Image zone top-right -->
                              <div style="position: absolute; top: 20px; right: 50px;">
                                  <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section2_3.svg" style="height: 40px; width: 40px;"/>
                              </div>
                              <!-- Image zone buttom-left  -->
                              <div style="position: absolute; bottom: 110px; left: 110px;">
                                  <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section2_7.svg" style="height: 60px; width: 60px;"/>
                              </div>
                              <!-- Image zone buttom-right  -->
                              <div style="position: absolute; bottom: 30px; right: 60px;">
                                  <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/image_section5_2.svg" style="height: 100px; width: 100px;"/>
                              </div>
                                      <div style="background-color: white; padding: 10px; margin-top: 20px; height: 900px; border-radius: 5%; display: flex; flex-direction: column; justify-content: space-between; align-items: center;">
                                          <div>
                                          <div style="display: flex; justify-content: center;">
                                              <img src="${pieChartImage}" style="width: 200px; height: 200px;">
                                          </div>
                                          </div>
                                          <div class="logo" style="position: absolute; bottom: 110px; left: 44%;">
                                              <img src="${process.env.API_WEB_ORIGIN}/api/tripplanner/img/jap_logo.webp" alt="JAPAN ALL PASS Logo" style="max-height: 50px; max-width: 100px;">
                                          </div>
                                      </div>
                                  </div>
                              </div>                       
              `;

        let htmlContent = fs.readFileSync(htmlFilePath, "utf8");
        const api_domain = process.env.API_WEB_ORIGIN;
        const banner_image = tripplanner_data[0].banner_image.includes(
          "/public-images"
        )
          ? process.env.API_WEB_ORIGIN + tripplanner_data[0].banner_image
          : api_domain === "https://api.japanallpass.com"
          ? "https://api.japanallpass.com/images2" +
            "/" +
            tripplanner_data[0].banner_image
          : "https://apidev.japanallpass.com/images" +
            "/" +
            tripplanner_data[0].banner_image;
        if (lastPageRowCount < 15) {
          // Load the main HTML template
          htmlContent = htmlContent
            .replace(/\$\{api_domain_origin\}/g, api_domain)
            .replace("${banner-image}", banner_image)
            .replace("${name}", tripplanner_data[0].name)
            .replace(
              "${date_range}",
              findDateRange(fetch_user_tripplanner_detail)
            )
            .replace(
              "${map_image}",
              `${api_domain}${tripplanner_data[0].map_image}`
            )
            .replace("${trip_section_3}", tripSections3)
            .replace("${trip_section_4}", tripSections4);
        } else {
          // Load the main HTML template
          htmlContent = fs.readFileSync(htmlFilePath1, "utf8");
          htmlContent = htmlContent
            .replace(/\$\{api_domain_origin\}/g, api_domain)
            .replace("${banner-image}", banner_image)
            .replace("${name}", tripplanner_data[0].name)
            .replace(
              "${date_range}",
              findDateRange(fetch_user_tripplanner_detail)
            )
            .replace(
              "${map_image}",
              `${api_domain}${tripplanner_data[0].map_image}`
            )
            .replace("${trip_section_3}", tripSections3)
            .replace("${trip_section_4}", tripSections4)
            .replace("${trip_section_5}", tripSections5);
        }
        await page.setContent(htmlContent, { waitUntil: "networkidle0" });

        // ✅ Wait until all images are fully loaded (including pie chart, background SVGs, etc.)
        await page.evaluate(async () => {
          const images = Array.from(document.images);
          await Promise.all(
            images.map((img) => {
              if (img.complete) return;
              return new Promise((resolve) => {
                img.onload = img.onerror = resolve;
              });
            })
          );
        });

        // Generate Multi-Page PDF and store in memory (Buffer)
        const pdfBuffer = await page.pdf({
          format: "A4",
          printBackground: true,
        });

        await browser.close();
        // console.log(`✅ Multi-Page PDF Generated for Trip Planner ID: ${trip_planner_id}`);

        // Send Multi-Page PDF directly to user
        res.set({
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="tripplanner_${trip_planner_id}.pdf"`,
          "Content-Length": pdfBuffer.length,
        });

        res.send(pdfBuffer); // Send PDF as binary data
      });
    } catch (error) {
      console.error("Error handling request:", error);
      res.status(500).json({ error: "Failed to handle request" });
    }
  },

  //การดำเนินการต่างๆ ใน Basket Tripplanner
  editTripPlannerTimeForUser: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          console.error("Error accessing session: session not found");
          return res.status(404).json({ message: "Session not found" });
        }

        const user_id = sessionData.profile_id;
        const {
          trip_planner_id,
          trip_planner_list_detail_id,
          start_time,
          end_time,
          type,
        } = req.body;

        // ดึงข้อมูล trip_planner ตาม user_id
        const [tripPlanners] = await pool.query(
          "SELECT * FROM basket_trip_planner WHERE user_id = ? AND basket_trip_planner_id = ?",
          [user_id, trip_planner_id]
        );

        if (tripPlanners.length === 0) {
          // console.log("Tripplanner not found")
          return res.status(404).json({ message: "Tripplanner not found" });
        }

        const currentDate = new Date();
        switch (type) {
          case "hotel":
            query = `
                            UPDATE basket_trip_planner_list_detail
                            SET hotel_start_time = ?, hotel_end_time = ?, updated_at = ?
                            WHERE basket_trip_planner_list_detail_id = ?`;
            queryParams = [
              start_time,
              start_time,
              currentDate,
              trip_planner_list_detail_id,
            ];
            break;

          case "tourism":
            query = `
                            UPDATE basket_trip_planner_list_detail
                            SET tourism_trip_start_time = ?, tourism_trip_end_time = ?, updated_at = ?
                            WHERE basket_trip_planner_list_detail_id = ?`;
            queryParams = [
              start_time,
              end_time,
              currentDate,
              trip_planner_list_detail_id,
            ];
            break;

          case "transport":
            query = `
                            UPDATE basket_trip_planner_list_detail
                            SET transport_trip_start_time = ?, transport_trip_end_time = ?, updated_at = ?
                            WHERE basket_trip_planner_list_detail_id = ?`;
            queryParams = [
              start_time,
              end_time,
              currentDate,
              trip_planner_list_detail_id,
            ];
            break;

          default:
            return res.status(400).json({ message: "Invalid type provided" });
        }

        // Execute the update query
        const [result] = await pool.query(query, queryParams);

        if (result.affectedRows === 0) {
          console.log("error :", result);
          return res.status(404).json({
            message:
              "No records updated, possibly invalid trip_planner_list_detail_id",
          });
        }

        res.json({ status: "success" });
      });
    } catch (error) {
      console.error("Error:", error);
      res
        .status(500)
        .json({ status: "failed", message: "Internal Server Error" });
    }
  },
  addProductTripPlannerForUser: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          console.error("Error accessing session: session not found");
          return res.status(404).json({ message: "Session not found" });
        }

        const user_id = sessionData.profile_id;
        const {
          basket_trip_planner_id,
          basket_trip_planner_list_id,
          products_id,
          products_plans_id,
        } = req.body;

        // ดึงข้อมูล trip_planner ตาม user_id
        const [tripPlanners] = await pool.query(
          "SELECT * FROM basket_trip_planner WHERE user_id = ?",
          [user_id]
        );

        if (tripPlanners.length === 0) {
          // console.log("Tripplanner not found")
          return res.status(404).json({ message: "Tripplanner not found" });
        }

        const query = `
                INSERT INTO basket_trip_planner_product 
                (basket_trip_planner_id, basket_trip_planner_list_id, products_id, products_plans_id, created_at, updated_at)
                VALUES (?, ?, ?, ?, NOW(), NOW())
                `;
        const queryParams = [
          basket_trip_planner_id,
          basket_trip_planner_list_id,
          products_id,
          products_plans_id,
        ];

        // Execute the update query
        const [result] = await pool.query(query, queryParams);

        if (result.affectedRows === 0) {
          return res.status(404).json({
            message: "Trip planner product not found or already deleted",
          });
        }

        return res.json({ status: "success" });
      });
    } catch (error) {
      console.error("Error:", error);
      res
        .status(500)
        .json({ status: "failed", message: "Internal Server Error" });
    }
  },
  deleteTripPlannerItemForUser: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          console.error("Error accessing session: session not found");
          return res.status(404).json({ message: "Session not found" });
        }

        const user_id = sessionData.profile_id;
        const { trip_planner_list_detail_id } = req.body;

        // ดึงข้อมูล trip_planner ตาม user_id
        const [tripPlanners] = await pool.query(
          "SELECT * FROM basket_trip_planner WHERE user_id = ?",
          [user_id]
        );

        if (tripPlanners.length === 0) {
          // console.log("Tripplanner not found")
          return res.status(404).json({ message: "Tripplanner not found" });
        }

        const query = `
            DELETE FROM basket_trip_planner_list_detail
            WHERE basket_trip_planner_list_detail_id = ?
            `;
        const queryParams = [trip_planner_list_detail_id];

        // Execute the update query
        const [result] = await pool.query(query, queryParams);

        if (result.affectedRows === 0) {
          return res.status(404).json({
            message: "Trip planner detail not found or already deleted",
          });
        }

        return res.json({ status: "success" });
      });
    } catch (error) {
      console.error("Error:", error);
      res
        .status(500)
        .json({ status: "failed", message: "Internal Server Error" });
    }
  },
  deleteProductTripPlannerForUser: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          console.error("Error accessing session: session not found");
          return res.status(404).json({ message: "Session not found" });
        }

        const user_id = sessionData.profile_id;
        const { basket_trip_planner_product_id } = req.body;
        // console.log(basket_trip_planner_product_id)

        // ดึงข้อมูล trip_planner ตาม user_id
        const [tripPlanners] = await pool.query(
          "SELECT * FROM basket_trip_planner WHERE user_id = ?",
          [user_id]
        );

        if (tripPlanners.length === 0) {
          // console.log("Tripplanner not found")
          return res.status(404).json({ message: "Tripplanner not found" });
        }

        const query = `
            DELETE FROM basket_trip_planner_product
            WHERE basket_trip_planner_product_id  = ?
            `;
        const queryParams = [basket_trip_planner_product_id];

        // Execute the update query
        const [result] = await pool.query(query, queryParams);

        if (result.affectedRows === 0) {
          return res.status(404).json({
            message: "Trip planner product not found or already deleted",
          });
        }

        return res.json({ status: "success" });
      });
    } catch (error) {
      console.error("Error:", error);
      res
        .status(500)
        .json({ status: "failed", message: "Internal Server Error" });
    }
  },
  deletePopularProductTripPlannerForUser: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          console.error("Error accessing session: session not found");
          return res.status(404).json({ message: "Session not found" });
        }

        const user_id = sessionData.profile_id;
        const { basket_trip_planner_popular_product_id } = req.body;

        // ดึงข้อมูล trip_planner ตาม user_id
        const [tripPlanners] = await pool.query(
          "SELECT * FROM basket_trip_planner WHERE user_id = ?",
          [user_id]
        );

        if (tripPlanners.length === 0) {
          // console.log("Tripplanner not found")
          return res.status(404).json({ message: "Tripplanner not found" });
        }

        const query = `
            DELETE FROM basket_trip_planner_popular_product
            WHERE basket_trip_planner_popular_product_id  = ?
            `;
        const queryParams = [basket_trip_planner_popular_product_id];

        // Execute the update query
        const [result] = await pool.query(query, queryParams);

        if (result.affectedRows === 0) {
          return res.status(404).json({
            message: "Trip planner product not found or already deleted",
          });
        }

        return res.json({ status: "success" });
      });
    } catch (error) {
      console.error("Error:", error);
      res
        .status(500)
        .json({ status: "failed", message: "Internal Server Error" });
    }
  },
  getTripsForUser: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const page = parseInt(req.query.page) || null;
        const limit = parseInt(req.query.limit) || null;
        const offset = (page - 1) * limit;
        const user_id = sessionData.profile_id;

        let [count] = await pool.query(
          `SELECT 
              COUNT(*) AS total_count
           FROM trip_planner 
           WHERE user_id = ? `,
          [user_id]
        );
        count = count[0].total_count; // Total number of items

        // ดึงข้อม฿ูล trip_planner ตาม user_id
        let [user_tripplanners] = await pool.query(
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
              `SELECT * FROM country WHERE country_id = ?`,
              [destinations[0].country_id]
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
      });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  getTripDetailForUser: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const user_id = sessionData.profile_id;
        const { trip_planner_id } = req.params;

        //ดึงข้อมูลทริป
        let [trip_planner_data] = await pool.query(
          "SELECT * FROM trip_planner WHERE trip_planner_id = ? AND user_id = ?",
          [trip_planner_id, user_id]
        );

        if (trip_planner_data.length === 0) {
          return res.status(404).json({ message: "Trip planner not found" });
        }

        trip_planner_data = trip_planner_data.map((trip) => {
          const date = new Date(trip.created_at);
          const day = String(date.getDate()).padStart(2, "0");
          const month = date.toLocaleString("en-US", { month: "short" });
          const year = date.getFullYear();

          return {
            ...trip,
            created_at: `${day} ${month} ${year}`, // 🔥 แปลงตรงนี้
          };
        });

        //ดึง Banner ตามจังหวัดที่เลือก
        for (const item of trip_planner_data) {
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

        //ดึงข้อมูลรายละเอียดของ Trip
        let [trip_planner_detail_data] = await pool.query(
          `
                      SELECT trip_planner_list.trip_planner_list_id, trip_planner_list.trip_planner_id, trip_planner_list.province_trip_id, province_trip.province_trip_name, country.country_code, trip_planner_list.start_date, trip_planner_list.end_date, trip_planner_list.day AS total_days 
                      FROM trip_planner_list 
                      JOIN province_trip ON
                          province_trip.province_trip_id = trip_planner_list.province_trip_id
                      JOIN country ON
                          country.country_id = province_trip.country_id
                      WHERE trip_planner_id = ? 
                      ORDER BY trip_planner_list_id ASC
                  `,
          [trip_planner_data[0].trip_planner_id]
        );

        for (const item of trip_planner_detail_data) {
          let [trip_detail_lists] = await pool.query(
            `SELECT * FROM trip_planner_list_detail WHERE trip_planner_list_id = ? ORDER BY day ASC`,
            [item.trip_planner_list_id]
          );
          trip_detail_lists = await Promise.all(
            trip_detail_lists.map(async (item2) => {
              let detail_more = {};
              const queries = [];
              if (item2.tourism_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM tourism_trip WHERE tourism_trip_id = ?`,
                      [item2.tourism_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.hotel_trip_id) {
                queries.push(
                  pool
                    .query(`SELECT * FROM hotel_trip WHERE hotel_trip_id = ?`, [
                      item2.hotel_trip_id,
                    ])
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              if (item2.transport_trip_id) {
                queries.push(
                  pool
                    .query(
                      `SELECT * FROM transport_trip WHERE transport_trip_id = ?`,
                      [item2.transport_trip_id]
                    )
                    .then(([rows]) => {
                      if (rows.length > 0) Object.assign(detail_more, rows[0]);
                    })
                );
              }
              await Promise.all(queries);

              const startTimeForCheckingTimeline =
                item2.transport_trip_start_time ||
                item2.tourism_trip_start_time ||
                item2.hotel_start_time ||
                "00:00:00";

              return { ...item2, ...detail_more, startTimeForCheckingTimeline };
            })
          );
          //ทำการเรียงเวลาจาก 00:00:00 ถึง 23:59:00 (Timeline Ordering)
          trip_detail_lists = trip_detail_lists.sort((a, b) => {
            return a.startTimeForCheckingTimeline.localeCompare(
              b.startTimeForCheckingTimeline
            );
          });
          //เอา startTimeForCheckingTimeline ออกไปจาก Object
          trip_detail_lists = trip_detail_lists.map(
            ({ startTimeForCheckingTimeline, ...rest }) => rest
          );
          item.trip_detail_lists = groupDataByDay(trip_detail_lists);
        }

        trip_planner_detail_data = trip_planner_detail_data
          .flatMap((item) => {
            return item.trip_detail_lists.map((dayDetails) => {
              return {
                trip_planner_list_id: item.trip_planner_list_id,
                trip_planner_id: item.trip_planner_id,
                province_trip_id: item.province_trip_id,
                province_trip_name: item.province_trip_name,
                country_code: item.country_code,
                start_date: item.start_date,
                end_date: item.end_date,
                total_days: item.total_days,
                day: dayDetails[0].day, // Assign day 1, day 2, etc.
                trip_detail_lists: dayDetails,
              };
            });
          })
          .sort((a, b) => a.day - b.day);

        //ดึงสินค้ายอดนิยม
        let [trip_planner_jr_popular] = await pool.query(
          `
                    SELECT * FROM trip_planner_popular_product 
                    JOIN products ON
                            products.products_id = trip_planner_popular_product.products_id
                    WHERE trip_planner_id = ?
                    `,
          [trip_planner_data[0].trip_planner_id]
        );
        for (const item of trip_planner_jr_popular) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
        trip_planner_jr_popular = await getProductDetailDataMore(
          trip_planner_jr_popular
        );
        // ดึงสินค้าทั่วไป
        let [trip_planner_product] = await pool.query(
          `
                    SELECT * FROM trip_planner_product 
                    JOIN products ON
                            products.products_id = trip_planner_product.products_id
                    WHERE trip_planner_id = ?
                    `,
          [trip_planner_data[0].trip_planner_id]
        );
        for (const item of trip_planner_product) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
        trip_planner_product = await getProductDetailDataMore(
          trip_planner_product
        );
        // ดึงสินค้าอื่นๆ
        let [trip_planner_product_other] = await pool.query(
          `
                    SELECT * FROM trip_planner_product_other 
                        JOIN products ON
                            products.products_id = trip_planner_product_other.products_id
                        JOIN trip_planner ON
                            trip_planner.trip_planner_id = trip_planner_product_other.trip_planner_id
                    WHERE trip_planner_product_other.trip_planner_id = ?
                `,
          [trip_planner_data[0].trip_planner_id]
        );
        for (const item of trip_planner_product_other) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
        trip_planner_product_other = await getProductDetailDataMore(
          trip_planner_product_other
        );

        // ดึง Piechart data ของทริป
        const [currency_jp_get] = await pool.query(
          "SELECT * FROM currency_uob WHERE currency_id = 1"
        );
        const yen_per_bath = currency_jp_get[0].price_thb;
        const tourism_sum =
          trip_planner_detail_data
            .flatMap((e) => e.trip_detail_lists)
            .filter((e) => e.tourism_trip_id).length > 0
            ? trip_planner_detail_data
                .flatMap((e) => e.trip_detail_lists)
                .filter((e) => e.tourism_trip_id)
                .map((e) => parseFloat(e.minPrice) * parseFloat(yen_per_bath))
                .reduce((a, b) => parseFloat(a) + parseFloat(b), [0])
            : 0;
        const accommodation_sum =
          trip_planner_detail_data
            .flatMap((e) => e.trip_detail_lists)
            .filter((e) => e.hotel_trip_id).length > 0
            ? trip_planner_detail_data
                .flatMap((e) => e.trip_detail_lists)
                .filter((e) => e.hotel_trip_id)
                .map((e) => parseFloat(e.minPrice) * parseFloat(yen_per_bath))
                .reduce((a, b) => parseFloat(a) + parseFloat(b), [0])
            : 0;
        const products_and_the_others_sum = [
          ...trip_planner_jr_popular,
          ...trip_planner_product,
          ...trip_planner_product_other,
        ]
          .map((e) => e.product_price)
          .filter((price) => price)
          .reduce((a, b) => parseFloat(a) + parseFloat(b), [0]);

        const trip_planner_piechart_data = {
          total: {
            label: "รวม",
            value: parseFloat(
              parseFloat(accommodation_sum) +
                parseFloat(tourism_sum) +
                parseFloat(products_and_the_others_sum)
            )
              .toFixed(2)
              .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
          },
          accommodation: {
            label: "่ค่าที่พัก",
            value: parseFloat(accommodation_sum)
              .toFixed(2)
              .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
          },
          tourism: {
            label: "ค่าเข้าสถานที่เที่ยว",
            value: parseFloat(tourism_sum)
              .toFixed(2)
              .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
          },
          products_and_the_others: {
            label: "ค่าสินค้าและอื่นๆ",
            value: parseFloat(products_and_the_others_sum)
              .toFixed(2)
              .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
          },
        };

        trip_planner_data = trip_planner_data.map((trip) => {
          return {
            ...trip,
            products_price: parseFloat(products_and_the_others_sum)
              .toFixed(2)
              .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
          };
        });

        res.json({
          trip_planner_data: trip_planner_data[0],
          trip_planner_detail_data: trip_planner_detail_data,
          trip_planner_jr_popular: trip_planner_jr_popular,
          trip_planner_product: trip_planner_product,
          trip_planner_product_other: trip_planner_product_other,
          trip_planner_piechart_data: trip_planner_piechart_data,
        });
      });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  updateShareStatusForUser: async (req, res) => {
    try {
      const { trip_planner_id, status_update } = req.body;

      if (!trip_planner_id || status_update === undefined) {
        return res.status(400).json({ message: "Invalid input data." });
      }

      const [status_share_update] = await pool.query(
        "UPDATE trip_planner SET status_share = ?, updated_at = ? WHERE trip_planner_id = ?",
        [status_update, new Date(), trip_planner_id]
      );

      if (status_share_update.affectedRows === 0) {
        return res
          .status(404)
          .json({ message: "Trip Planner not found or no changes made." });
      }

      return res.status(200).json({ status: "success" });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  updateHighlightsForUsers: async (req, res) => {
    try {
      const { trip_planner_id, highlights } = req.body;
      // console.log(trip_planner_id)
      // console.log(highlights)

      if (!trip_planner_id || highlights === undefined) {
        return res.status(400).json({ message: "Invalid input data." });
      }

      const [highlights_update] = await pool.query(
        "UPDATE trip_planner SET highlights = ? WHERE trip_planner_id = ?",
        [highlights, trip_planner_id]
      );

      if (highlights_update.affectedRows === 0) {
        return res
          .status(404)
          .json({ message: "Trip Planner not found or no changes made." });
      }

      return res.status(200).json({ status: "success" });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  updateDetailForUsers: async (req, res) => {
    try {
      const { trip_planner_id, detail } = req.body;

      if (!trip_planner_id || detail === undefined) {
        return res.status(400).json({ message: "Invalid input data." });
      }

      const [detail_update] = await pool.query(
        "UPDATE trip_planner SET detail = ? WHERE trip_planner_id = ?",
        [detail, trip_planner_id]
      );

      if (detail_update.affectedRows === 0) {
        return res
          .status(404)
          .json({ message: "Trip Planner not found or no changes made." });
      }

      return res.status(200).json({ status: "success" });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  deleteProductInTripplannerForUsers: async (req, res) => {
    try {
      const { trip_planner_product_id } = req.body;

      if (!trip_planner_product_id) {
        return res.status(400).json({ message: "Invalid input data." });
      }

      const [delete_product] = await pool.query(
        "DELETE FROM trip_planner_product WHERE trip_planner_product_id = ?",
        [trip_planner_product_id]
      );

      if (delete_product.affectedRows === 0) {
        return res
          .status(404)
          .json({ message: "Trip Planner not found or no changes made." });
      }

      return res.status(200).json({ status: "success" });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  deletePopularProductInTripplannerForUsers: async (req, res) => {
    try {
      const { trip_planner_popular_product_id } = req.body;

      if (!trip_planner_popular_product_id) {
        return res.status(400).json({ message: "Invalid input data." });
      }

      const [delete_product] = await pool.query(
        "DELETE FROM trip_planner_popular_product WHERE trip_planner_popular_product_id = ?",
        [trip_planner_popular_product_id]
      );

      if (delete_product.affectedRows === 0) {
        return res
          .status(404)
          .json({ message: "Trip Planner not found or no changes made." });
      }

      return res.status(200).json({ status: "success" });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  addProductTripPlannerAffiliateForUser: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          console.error("Error accessing session: session not found");
          return res.status(404).json({ message: "Session not found" });
        }

        const user_id = sessionData.profile_id;
        const {
          trip_planner_id,
          trip_planner_list_id,
          products_id,
          products_plans_id,
        } = req.body;

        // ดึงข้อมูล trip_planner ตาม user_id
        const [tripPlanners] = await pool.query(
          "SELECT * FROM trip_planner WHERE trip_planner_id = ? AND user_id = ?",
          [trip_planner_id, user_id]
        );

        if (tripPlanners.length === 0) {
          console.log(
            `Tripplanner not found or the user : ${user_id} is not the trip creator`
          );
          return res.status(404).json({
            message: `Tripplanner not found or the user : ${user_id} is not the trip creator`,
          });
        }

        const query = `
                INSERT INTO trip_planner_product 
                (trip_planner_id, trip_planner_list_id, products_id, products_plans_id, created_at, updated_at)
                VALUES (?, ?, ?, ?, NOW(), NOW())
                `;
        const queryParams = [
          trip_planner_id,
          trip_planner_list_id,
          products_id,
          products_plans_id,
        ];

        // Execute the update query
        const [result] = await pool.query(query, queryParams);

        if (result.affectedRows === 0) {
          return res.status(404).json({
            message: "Trip planner product not found or already deleted",
          });
        }

        return res.json({ status: "success" });
      });
    } catch (error) {
      console.error("Error:", error);
      res
        .status(500)
        .json({ status: "failed", message: "Internal Server Error" });
    }
  },
  // Mobile
  CheckInTripPlanner: async (req, res) => {
    try {
      const { trip_planner_id, user_id, tourism_trip_id } = req.body;
      // ตรวจสอบว่าทั้งสามตัวแปรมีค่าหรือไม่
      if (!trip_planner_id || !user_id || !tourism_trip_id) {
        return res
          .status(400)
          .json({ status: "failed", message: "Missing required fields" });
      }

      // ดำเนินการ query
      const [rows] = await pool.query(
        "SELECT * FROM trip_planner_list_detail WHERE trip_planner_id = ? AND tourism_trip_id = ?",
        [trip_planner_id, tourism_trip_id]
      );
      if (rows.length === 0) {
        return res
          .status(404)
          .json({ status: "failed", message: "No matching records found" });
      }

      const uncheckedRows = rows.filter((row) => row.status_check_in === 0);
      const currentDate = new Date(); // กำหนดวันที่ปัจจุบัน

      if (uncheckedRows.length === rows.length) {
        // ดึงข้อมูล point ปัจจุบันจากตาราง users_applications
        const [users_applications] = await pool.query(
          "SELECT * FROM users_applications WHERE users_applications_id = ?",
          [user_id]
        );

        const point = users_applications[0].point + 100;

        //ทุกแถวมี status_check_in = 0 ให้ทำการอัปเดต
        if (users_applications.length > 0) {
          const updateTripPlannerQuery = `UPDATE trip_planner_list_detail SET status_check_in = ?, updated_at = ? WHERE trip_planner_id = ? AND tourism_trip_id = ?`;
          const tripPlannerQueryParams = [
            1,
            currentDate,
            trip_planner_id,
            tourism_trip_id,
          ];
          await pool.query(updateTripPlannerQuery, tripPlannerQueryParams);

          // อัปเดต point ในตาราง users_applications
          const updateUserApplicationsQuery = `UPDATE users_applications SET point = ?, updated_at = ? WHERE users_applications_id = ?`;
          const userApplicationsQueryParams = [point, currentDate, user_id];
          await pool.query(
            updateUserApplicationsQuery,
            userApplicationsQueryParams
          );
        }

        const [tourism_trip] = await pool.query(
          "SELECT * FROM tourism_trip INNER JOIN city_trip ON city_trip.city_trip_id = tourism_trip.city_trip_id WHERE tourism_trip.tourism_trip_id = ?",
          [tourism_trip_id]
        );
        const [trip_planner] = await pool.query(
          "SELECT * FROM trip_planner WHERE trip_planner_id  = ?",
          [trip_planner_id]
        );
        const updateProvinceTripQuery = `UPDATE province_trip SET view_check_in = view_check_in + 1, updated_at = ? WHERE province_trip_id = ?`;
        const provinceTripQueryParams = [
          currentDate,
          tourism_trip[0].province_trip_id,
        ]; // ใช้ province_trip_id ที่ดึงมาจากผลลัพธ์ของ tourism_trip
        await pool.query(updateProvinceTripQuery, provinceTripQueryParams);

        const detail = `เช็คอินจาก ${tourism_trip[0].tourism_name} ของทริป ${trip_planner[0].name} + 100 point`;

        // await pool.query(
        //     `UPDATE users_applications SET point = ?, updated_at = ?
        //      WHERE users_applications_id = ?`,
        //     [
        //         100,
        //         new Date(),
        //         user_id
        //     ]
        // );

        await pool.query(
          `INSERT INTO record_point (user_id, detail, created_at, updated_at)
                     VALUES (?, ?, ?, ?)`,
          [user_id, detail, currentDate, currentDate]
        );

        res.status(200).json({ status: "check in success" });
      } else {
        res.status(404).json({ status: "You have checked in already" });
      }
    } catch (error) {
      console.error("Error:", error);
      return res
        .status(500)
        .json({ status: "failed", message: "Internal Server Error" });
    }
  },
  GetTripPlannerForUserMobile: async (req, res) => {
    try {
      const { user_id } = req.body; // ดึง user_id จาก req.body โดยตรง

      // ดึงข้อมูล trip_planner ตาม user_id
      const [tripPlanners] = await pool.query(
        "SELECT * FROM trip_planner WHERE user_id = ? ORDER BY created_at DESC",
        [user_id]
      );

      // ถ้าไม่เจอ trip planner ใดๆ ก็ส่งข้อมูลว่างกลับไป
      if (tripPlanners.length === 0) {
        return res.json({ rows: [] });
      }

      const tripPlannerIds = tripPlanners.map((tp) => tp.trip_planner_id);

      // ดึงข้อมูล trip_planner_list, trip_planner_list_detail และ trip_planner_product
      let [tripPlannerLists, tripPlannerProducts] = await Promise.all([
        pool.query(
          "SELECT * FROM trip_planner_list WHERE trip_planner_id IN (?)",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_product WHERE trip_planner_list_id IN (SELECT trip_planner_list_id FROM trip_planner_list WHERE trip_planner_id IN (?))",
          [tripPlannerIds]
        ),
      ]);
      // let [tripPlannerLists, tripPlannerListDetails, tripPlannerProducts] = await Promise.all([
      //     pool.query(
      //         'SELECT * FROM trip_planner_list WHERE trip_planner_id IN (?)',
      //         [tripPlannerIds]
      //     ),
      //     pool.query(
      //         'SELECT * FROM trip_planner_list_detail WHERE trip_planner_list_id IN (SELECT trip_planner_list_id FROM trip_planner_list WHERE trip_planner_id IN (?))',
      //         [tripPlannerIds]
      //     ),
      //     pool.query(
      //         'SELECT * FROM trip_planner_product WHERE trip_planner_list_id IN (SELECT trip_planner_list_id FROM trip_planner_list WHERE trip_planner_id IN (?))',
      //         [tripPlannerIds]
      //     )
      // ]);

      // ดึงข้อมูล province_trip
      const provinceTripIds = [
        ...new Set(tripPlannerLists[0].map((list) => list.province_trip_id)),
      ];
      const [provinceTrips] = await pool.query(
        "SELECT * FROM province_trip WHERE province_trip_id IN (?)",
        [provinceTripIds]
      );
      tripPlannerLists[0].forEach((list) => {
        list.trip_planner_list_province = provinceTrips.find(
          (province) => province.province_trip_id === list.province_trip_id
        );
      });

      // ดึงข้อมูล products และ products_plans
      const productIds = [
        ...new Set(
          tripPlannerProducts[0].map((product) => product.products_id)
        ),
      ];
      const productsPlansIds = [
        ...new Set(
          tripPlannerProducts[0].map((product) => product.products_plans_id)
        ),
      ];

      const [products, productsPlans] = await Promise.all([
        pool.query(
          `SELECT products.*, product_cover_img.url_img, popular_products.popular_product_id 
                     FROM products 
                     LEFT JOIN product_cover_img 
                         ON product_cover_img.products_id = products.products_id 
                     LEFT JOIN popular_products 
                         ON popular_products.products_id = products.products_id 
                     WHERE products.products_id IN (?)`,
          [productIds]
        ),
        pool.query(
          "SELECT * FROM products_plans WHERE products_plans_id IN (?)",
          [productsPlansIds]
        ),
      ]);

      // การจัดการข้อมูล
      tripPlanners.forEach((tripPlanner) => {
        tripPlanner.trip_planner_list = tripPlannerLists[0].filter(
          (list) => list.trip_planner_id === tripPlanner.trip_planner_id
        );

        tripPlanner.trip_planner_list.forEach((list) => {
          list.trip_planner_product = tripPlannerProducts[0].filter(
            (product) =>
              product.trip_planner_list_id === list.trip_planner_list_id
          );

          // จัดการข้อมูล product
          list.trip_planner_product.forEach((product) => {
            product.product = products[0].find(
              (p) =>
                parseFloat(p.products_id) === parseFloat(product.products_id)
            );
            product.products_plans = productsPlans[0].find(
              (plan) =>
                parseFloat(plan.products_plans_id) ===
                parseFloat(product.products_plans_id)
            );
          });
        });
      });

      // ดึงรูปภาพประเทศ
      const japan = 113;
      const [japanImagePath] = await pool.query(
        "SELECT * FROM country WHERE country_id = ?",
        [japan]
      );

      // จัดการข้อมูลเพิ่มเติม
      const trip_planner_list = tripPlanners.map((value) => {
        const productSum = value.trip_planner_list
          .map((value) => value.trip_planner_product)
          .flat()
          .map((value) => {
            let product_price = 0;
            if (value.products_plans) {
              if (parseFloat(value.products_plans.flash_sale_price) > 0) {
                product_price = value.products_plans.flash_sale_price;
              } else if (parseFloat(value.products_plans.price) > 0) {
                product_price = value.products_plans.price;
              } else {
                product_price = value.products_plans.initial_price;
              }
            }

            return parseFloat(product_price);
          })
          .reduce((acc, curr) => acc + curr, 0);

        const listsum = { productSum };

        const checkProvince =
          value.trip_planner_list
            .map((list) => list.province_trip_id)
            .filter(
              (province_id) =>
                province_id === value.trip_planner_list[0].province_trip_id
            ).length === value.trip_planner_list.length;

        const bannerImage = checkProvince
          ? `https://api.japanallpass.com/images2/${value.trip_planner_list[0].trip_planner_list_province.image_path}`
          : `https://api.japanallpass.com/images2/${japanImagePath[0].country_image}`;

        return { ...value, sum_price: listsum, bannerImage };
      });

      res.json({ rows: trip_planner_list });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  saveUserTransferBanksInfo: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const user_id = sessionData.profile_id;
        const { name, address, bank, bankAccountNo, email } = req.body;
        const currentDate = new Date();

        const [rows] = await pool.query(
          `
                    SELECT * FROM users_applications_transfers WHERE users_applications_id = ?`,
          [user_id]
        );

        if (rows.length === 0) {
          const [result] = await pool.query(
            `
                    INSERT INTO users_applications_transfers (
                        users_applications_id, full_name, address, bank_name, account_number, email, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `,
            [
              user_id,
              name,
              address,
              bank,
              bankAccountNo,
              email,
              currentDate,
              currentDate,
            ]
          );

          if (result.affectedRows > 0) {
            return res.status(200).json({ status: "success" });
          } else {
            return res
              .status(400)
              .json({ error: "Failed to create transfer request" });
          }
        } else {
          const [result] = await pool.query(
            `
                    UPDATE users_applications_transfers SET
                    full_name = ?, address = ?, bank_name = ?, account_number = ?, email = ?, updated_at = ?
                    WHERE users_applications_id = ?
                `,
            [name, address, bank, bankAccountNo, email, currentDate, user_id]
          );

          if (result.affectedRows > 0) {
            return res.status(200).json({ status: "success" });
          } else {
            return res
              .status(400)
              .json({ error: "Failed to update transfer request" });
          }
        }
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  getUsersApplicationsTransfers: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const user_id = sessionData.profile_id;

        const [rows] = await pool.query(
          `
                    SELECT * FROM users_applications_transfers WHERE users_applications_id = ?`,
          [user_id]
        );

        return res.status(200).json({
          data: rows,
        });
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  getSingleBank: async (req, res) => {
    try {
      const { id } = req.params;
      const [rows] = await pool.query(
        "SELECT * FROM banks WHERE banks_id = ?",
        [id]
      );

      res.json({
        data: rows,
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  getSharedTrips: async (req, res) => {
    try {
      const page = parseInt(req.query.page);
      const limit = parseInt(req.query.limit);
      const offset = (page - 1) * limit;
      const { search, provinces, day } = req.query;

      let countQuery = `
                SELECT COUNT(*) AS total_trips
                FROM trip_planner
                WHERE trip_planner.status_share = ? AND trip_planner.status_buy = ?`;

      let mainQuery = `
                SELECT 
                  trip_planner.trip_planner_id,
                  trip_planner.name,
                  trip_planner.banner_image,
                  trip_planner.detail,
                  trip_planner.highlights,
                  trip_planner.sold
                FROM trip_planner
                WHERE trip_planner.status_share = ? AND trip_planner.status_buy = ?`;
      let queryParams = [1, 1];
      let countParams = [1, 1];

      // --- Filter: Search (ชื่อ, ไฮไลท์, รายละเอียด) ---
      if (search && search !== "null") {
        const normalizedSearch = search.toLowerCase().replace(/\s/g, ""); // แปลงเป็น lowercase และลบ space

        const likeSearch = `%${normalizedSearch}%`;

        countQuery += `
          AND (
            LOWER(REPLACE(name, ' ', '')) LIKE ?
            OR LOWER(REPLACE(highlights, ' ', '')) LIKE ?
            OR LOWER(REPLACE(detail, ' ', '')) LIKE ?
          )`;

        mainQuery += `
          AND (
            LOWER(REPLACE(name, ' ', '')) LIKE ?
            OR LOWER(REPLACE(highlights, ' ', '')) LIKE ?
            OR LOWER(REPLACE(detail, ' ', '')) LIKE ?
          )`;

        queryParams.push(likeSearch, likeSearch, likeSearch);
        countParams.push(likeSearch, likeSearch, likeSearch);
      }

      // --- Filter: Provinces ---
      if (provinces && provinces !== "null") {
        const provinceArray = provinces.split(",").map((id) => parseInt(id));
        if (provinceArray.length > 0) {
          const provincePlaceholders = provinceArray.map(() => "?").join(",");
          countQuery += ` AND EXISTS (
            SELECT 1 FROM trip_planner_list 
            WHERE trip_planner_list.trip_planner_id = trip_planner.trip_planner_id
            AND trip_planner_list.province_trip_id IN (${provincePlaceholders})
          )`;
          mainQuery += ` AND EXISTS (
            SELECT 1 FROM trip_planner_list 
            WHERE trip_planner_list.trip_planner_id = trip_planner.trip_planner_id
            AND trip_planner_list.province_trip_id IN (${provincePlaceholders})
          )`;
          queryParams.push(...provinceArray);
          countParams.push(...provinceArray);
        }
      }

      // --- Filter: Day ---
      if (day && day !== "null") {
        const parsedDay = parseInt(day);

        if (!isNaN(parsedDay)) {
          if (parsedDay === 7) {
            countQuery += `
              AND EXISTS (
                SELECT 1 FROM trip_planner_list
                WHERE trip_planner_list.trip_planner_id = trip_planner.trip_planner_id
                GROUP BY trip_planner_id
                HAVING SUM(DATEDIFF(end_date, start_date) + 1) > 7
              )
            `;
            mainQuery += `
              AND EXISTS (
                SELECT 1 FROM trip_planner_list
                WHERE trip_planner_list.trip_planner_id = trip_planner.trip_planner_id
                GROUP BY trip_planner_id
                HAVING SUM(DATEDIFF(end_date, start_date) + 1) > 7
              )
            `;
          } else {
            countQuery += `
              AND EXISTS (
                SELECT 1 FROM trip_planner_list
                WHERE trip_planner_list.trip_planner_id = trip_planner.trip_planner_id
                GROUP BY trip_planner_id
                HAVING SUM(DATEDIFF(end_date, start_date) + 1) = ?
              )
            `;
            mainQuery += `
              AND EXISTS (
                SELECT 1 FROM trip_planner_list
                WHERE trip_planner_list.trip_planner_id = trip_planner.trip_planner_id
                GROUP BY trip_planner_id
                HAVING SUM(DATEDIFF(end_date, start_date) + 1) = ?
              )
            `;
            queryParams.push(parsedDay);
            countParams.push(parsedDay);
          }
        }
      }

      // --- เพิ่ม ORDER BY + Pagination ---
      mainQuery += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
      queryParams.push(limit, offset);

      let [count] = await pool.query(countQuery, countParams);
      let [shared_trips] = await pool.query(mainQuery, queryParams);
      count = count[0].total_trips;

      if (shared_trips.length === 0) {
        return res.json({ rows: [] });
      }

      //ดึง Banner ตามจังหวัดที่เลือก
      for (const item of shared_trips) {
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
      shared_trips = await Promise.all(
        shared_trips.map(async (item) => {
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

      res.json({ count, shared_trips });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  getSharedTripDetail: async (req, res) => {
    try {
      const { trip_planner_id } = req.params;

      //ดึงข้อมูลทริป
      let [trip_planner_data] = await pool.query(
        "SELECT * FROM trip_planner WHERE trip_planner_id = ? AND status_share = 1",
        [trip_planner_id]
      );

      if (trip_planner_data.length === 0) {
        return res.status(404).json({ message: "Trip planner not found" });
      }

      //เพิ่มยอดวิวของทริป
      await axios.post(
        `${process.env.API_WEB_ORIGIN}/api/tripplanner/increase_view`,
        { trip_planner_id }
      );

      trip_planner_data = trip_planner_data.map((trip) => {
        const date = new Date(trip.created_at);
        const day = String(date.getDate()).padStart(2, "0");
        const month = date.toLocaleString("en-US", { month: "short" });
        const year = date.getFullYear();

        return {
          ...trip,
          created_at: `${day} ${month} ${year}`, // 🔥 แปลงตรงนี้
        };
      });

      //ดึง Banner ตามจังหวัดที่เลือก
      for (const item of trip_planner_data) {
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

      //ดึงข้อมูลรายละเอียดของ Trip
      let [trip_planner_detail_data] = await pool.query(
        `
                    SELECT trip_planner_list.trip_planner_list_id, trip_planner_list.trip_planner_id, trip_planner_list.province_trip_id, province_trip.province_trip_name, country.country_code, trip_planner_list.start_date, trip_planner_list.end_date, trip_planner_list.day AS total_days 
                    FROM trip_planner_list 
                    JOIN province_trip ON
                        province_trip.province_trip_id = trip_planner_list.province_trip_id
                    JOIN country ON
                        country.country_id = province_trip.country_id
                    WHERE trip_planner_id = ? 
                    ORDER BY trip_planner_list_id ASC
                `,
        [trip_planner_data[0].trip_planner_id]
      );

      for (const item of trip_planner_detail_data) {
        let [trip_detail_lists] = await pool.query(
          `SELECT * FROM trip_planner_list_detail WHERE trip_planner_list_id = ? ORDER BY day ASC`,
          [item.trip_planner_list_id]
        );
        trip_detail_lists = await Promise.all(
          trip_detail_lists.map(async (item2) => {
            let detail_more = {};
            const queries = [];
            if (item2.tourism_trip_id) {
              queries.push(
                pool
                  .query(
                    `SELECT * FROM tourism_trip WHERE tourism_trip_id = ?`,
                    [item2.tourism_trip_id]
                  )
                  .then(([rows]) => {
                    if (rows.length > 0) Object.assign(detail_more, rows[0]);
                  })
              );
            }
            if (item2.hotel_trip_id) {
              queries.push(
                pool
                  .query(`SELECT * FROM hotel_trip WHERE hotel_trip_id = ?`, [
                    item2.hotel_trip_id,
                  ])
                  .then(([rows]) => {
                    if (rows.length > 0) Object.assign(detail_more, rows[0]);
                  })
              );
            }
            if (item2.transport_trip_id) {
              queries.push(
                pool
                  .query(
                    `SELECT * FROM transport_trip WHERE transport_trip_id = ?`,
                    [item2.transport_trip_id]
                  )
                  .then(([rows]) => {
                    if (rows.length > 0) Object.assign(detail_more, rows[0]);
                  })
              );
            }
            await Promise.all(queries);

            const startTimeForCheckingTimeline =
              item2.transport_trip_start_time ||
              item2.tourism_trip_start_time ||
              item2.hotel_start_time ||
              "00:00:00";

            return { ...item2, ...detail_more, startTimeForCheckingTimeline };
          })
        );
        //ทำการเรียงเวลาจาก 00:00:00 ถึง 23:59:00 (Timeline Ordering)
        trip_detail_lists = trip_detail_lists.sort((a, b) => {
          return a.startTimeForCheckingTimeline.localeCompare(
            b.startTimeForCheckingTimeline
          );
        });
        //เอา startTimeForCheckingTimeline ออกไปจาก Object
        trip_detail_lists = trip_detail_lists.map(
          ({ startTimeForCheckingTimeline, ...rest }) => rest
        );
        item.trip_detail_lists = groupDataByDay(trip_detail_lists);
      }

      trip_planner_detail_data = trip_planner_detail_data
        .flatMap((item) => {
          return item.trip_detail_lists.map((dayDetails) => {
            return {
              trip_planner_list_id: item.trip_planner_list_id,
              trip_planner_id: item.trip_planner_id,
              province_trip_id: item.province_trip_id,
              province_trip_name: item.province_trip_name,
              country_code: item.country_code,
              start_date: item.start_date,
              end_date: item.end_date,
              total_days: item.total_days,
              day: dayDetails[0].day, // Assign day 1, day 2, etc.
              trip_detail_lists: dayDetails,
            };
          });
        })
        .sort((a, b) => a.day - b.day);

      //ดึงสินค้ายอดนิยม
      let [trip_planner_jr_popular] = await pool.query(
        `
                  SELECT * FROM trip_planner_popular_product 
                  JOIN products ON
                          products.products_id = trip_planner_popular_product.products_id
                  WHERE trip_planner_id = ?
                  `,
        [trip_planner_data[0].trip_planner_id]
      );
      for (const item of trip_planner_jr_popular) {
        const [existing_selected_image] = await pool.query(
          "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
          [item.products_id]
        );
        if (existing_selected_image.length > 0) {
          item.product_cover_img_id =
            existing_selected_image[0].product_cover_img_id;
          item.url_img = existing_selected_image[0].url_img;
        } else {
          const [result] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ?",
            [item.products_id]
          );
          item.product_cover_img_id = result[0].product_cover_img_id;
          item.url_img = result[0].url_img;
        }
      }
      trip_planner_jr_popular = await getProductDetailDataMore(
        trip_planner_jr_popular
      );
      // ดึงสินค้าทั่วไป
      let [trip_planner_product] = await pool.query(
        `
                  SELECT * FROM trip_planner_product 
                  JOIN products ON
                          products.products_id = trip_planner_product.products_id
                  WHERE trip_planner_id = ?
                  `,
        [trip_planner_data[0].trip_planner_id]
      );
      for (const item of trip_planner_product) {
        const [existing_selected_image] = await pool.query(
          "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
          [item.products_id]
        );
        if (existing_selected_image.length > 0) {
          item.product_cover_img_id =
            existing_selected_image[0].product_cover_img_id;
          item.url_img = existing_selected_image[0].url_img;
        } else {
          const [result] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ?",
            [item.products_id]
          );
          item.product_cover_img_id = result[0].product_cover_img_id;
          item.url_img = result[0].url_img;
        }
      }
      trip_planner_product = await getProductDetailDataMore(
        trip_planner_product
      );
      // ดึงสินค้าอื่นๆ
      let [trip_planner_product_other] = await pool.query(
        `
                  SELECT * FROM trip_planner_product_other 
                      JOIN products ON
                          products.products_id = trip_planner_product_other.products_id
                      JOIN trip_planner ON
                          trip_planner.trip_planner_id = trip_planner_product_other.trip_planner_id
                  WHERE trip_planner_product_other.trip_planner_id = ?
              `,
        [trip_planner_data[0].trip_planner_id]
      );
      for (const item of trip_planner_product_other) {
        const [existing_selected_image] = await pool.query(
          "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
          [item.products_id]
        );
        if (existing_selected_image.length > 0) {
          item.product_cover_img_id =
            existing_selected_image[0].product_cover_img_id;
          item.url_img = existing_selected_image[0].url_img;
        } else {
          const [result] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ?",
            [item.products_id]
          );
          item.product_cover_img_id = result[0].product_cover_img_id;
          item.url_img = result[0].url_img;
        }
      }
      trip_planner_product_other = await getProductDetailDataMore(
        trip_planner_product_other
      );

      // ดึง Piechart data ของทริป
      const [currency_jp_get] = await pool.query(
        "SELECT * FROM currency_uob WHERE currency_id = 1"
      );
      const yen_per_bath = currency_jp_get[0].price_thb;
      const tourism_sum =
        trip_planner_detail_data
          .flatMap((e) => e.trip_detail_lists)
          .filter((e) => e.tourism_trip_id).length > 0
          ? trip_planner_detail_data
              .flatMap((e) => e.trip_detail_lists)
              .filter((e) => e.tourism_trip_id)
              .map((e) => parseFloat(e.minPrice) * parseFloat(yen_per_bath))
              .reduce((a, b) => parseFloat(a) + parseFloat(b), [0])
          : 0;
      const accommodation_sum =
        trip_planner_detail_data
          .flatMap((e) => e.trip_detail_lists)
          .filter((e) => e.hotel_trip_id).length > 0
          ? trip_planner_detail_data
              .flatMap((e) => e.trip_detail_lists)
              .filter((e) => e.hotel_trip_id)
              .map((e) => parseFloat(e.minPrice) * parseFloat(yen_per_bath))
              .reduce((a, b) => parseFloat(a) + parseFloat(b), [0])
          : 0;
      const products_and_the_others_sum = [
        ...trip_planner_jr_popular,
        ...trip_planner_product,
        ...trip_planner_product_other,
      ]
        .map((e) => e.product_price)
        .filter((price) => price)
        .reduce((a, b) => parseFloat(a) + parseFloat(b), [0]);

      const trip_planner_piechart_data = {
        total: {
          label: "รวม",
          value: parseFloat(
            parseFloat(accommodation_sum) +
              parseFloat(tourism_sum) +
              parseFloat(products_and_the_others_sum)
          )
            .toFixed(2)
            .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
        },
        accommodation: {
          label: "่ค่าที่พัก",
          value: parseFloat(accommodation_sum)
            .toFixed(2)
            .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
        },
        tourism: {
          label: "ค่าเข้าสถานที่เที่ยว",
          value: parseFloat(tourism_sum)
            .toFixed(2)
            .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
        },
        products_and_the_others: {
          label: "ค่าสินค้าและอื่นๆ",
          value: parseFloat(products_and_the_others_sum)
            .toFixed(2)
            .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
        },
      };

      trip_planner_data = trip_planner_data.map((trip) => {
        return {
          ...trip,
          products_price: parseFloat(products_and_the_others_sum)
            .toFixed(2)
            .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
        };
      });

      res.json({
        trip_planner_data: trip_planner_data[0],
        trip_planner_detail_data: trip_planner_detail_data,
        trip_planner_jr_popular: trip_planner_jr_popular,
        trip_planner_product: trip_planner_product,
        trip_planner_product_other: trip_planner_product_other,
        trip_planner_piechart_data: trip_planner_piechart_data,
      });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  getTripDetailToken: async (req, res) => {
    try {
      const { token } = req.query;

      let FinalTokenGet = null;

      jwt.verify(token, process.env.SECRETKEY, (err, decoded) => {
        if (err) {
          return res.status(400).json({
            error: "ข้อมูลของคุณหมดอายุ หรือไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
          });
        }
        FinalTokenGet = decoded;
      });

      if (!FinalTokenGet) {
        return res.status(400).json({ error: "Token ไม่ถูกต้อง" });
      }

      const decoded_trip_planner_id = parseInt(FinalTokenGet.token);
      const trip_planner_id = parseInt(decoded_trip_planner_id);

      let [trip_planner_data] = await pool.query(
        "SELECT * FROM trip_planner WHERE trip_planner_id = ?",
        [trip_planner_id]
      );

      //เพิ่มยอดวิวของทริป
      await axios.post(
        `${process.env.API_WEB_ORIGIN}/api/tripplanner/increase_view`,
        { trip_planner_id }
      );

      trip_planner_data = trip_planner_data.map((trip) => {
        const date = new Date(trip.created_at);
        const day = String(date.getDate()).padStart(2, "0");
        const month = date.toLocaleString("en-US", { month: "short" });
        const year = date.getFullYear();

        return {
          ...trip,
          created_at: `${day} ${month} ${year}`, // 🔥 แปลงตรงนี้
        };
      });

      //ดึง Banner ตามจังหวัดที่เลือก
      for (const item of trip_planner_data) {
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

      //ดึงข้อมูลรายละเอียดของ Trip
      let [trip_planner_detail_data] = await pool.query(
        `
                      SELECT trip_planner_list.trip_planner_list_id, trip_planner_list.trip_planner_id, trip_planner_list.province_trip_id, province_trip.province_trip_name, country.country_code, trip_planner_list.start_date, trip_planner_list.end_date, trip_planner_list.day AS total_days 
                      FROM trip_planner_list 
                      JOIN province_trip ON
                          province_trip.province_trip_id = trip_planner_list.province_trip_id
                      JOIN country ON
                          country.country_id = province_trip.country_id
                      WHERE trip_planner_id = ? 
                      ORDER BY trip_planner_list_id ASC
                  `,
        [trip_planner_data[0].trip_planner_id]
      );

      for (const item of trip_planner_detail_data) {
        let [trip_detail_lists] = await pool.query(
          `SELECT * FROM trip_planner_list_detail WHERE trip_planner_list_id = ? ORDER BY day ASC`,
          [item.trip_planner_list_id]
        );
        trip_detail_lists = await Promise.all(
          trip_detail_lists.map(async (item2) => {
            let detail_more = {};
            const queries = [];
            if (item2.tourism_trip_id) {
              queries.push(
                pool
                  .query(
                    `SELECT * FROM tourism_trip WHERE tourism_trip_id = ?`,
                    [item2.tourism_trip_id]
                  )
                  .then(([rows]) => {
                    if (rows.length > 0) Object.assign(detail_more, rows[0]);
                  })
              );
            }
            if (item2.hotel_trip_id) {
              queries.push(
                pool
                  .query(`SELECT * FROM hotel_trip WHERE hotel_trip_id = ?`, [
                    item2.hotel_trip_id,
                  ])
                  .then(([rows]) => {
                    if (rows.length > 0) Object.assign(detail_more, rows[0]);
                  })
              );
            }
            if (item2.transport_trip_id) {
              queries.push(
                pool
                  .query(
                    `SELECT * FROM transport_trip WHERE transport_trip_id = ?`,
                    [item2.transport_trip_id]
                  )
                  .then(([rows]) => {
                    if (rows.length > 0) Object.assign(detail_more, rows[0]);
                  })
              );
            }
            await Promise.all(queries);

            const startTimeForCheckingTimeline =
              item2.transport_trip_start_time ||
              item2.tourism_trip_start_time ||
              item2.hotel_start_time ||
              "00:00:00";

            return { ...item2, ...detail_more, startTimeForCheckingTimeline };
          })
        );
        //ทำการเรียงเวลาจาก 00:00:00 ถึง 23:59:00 (Timeline Ordering)
        trip_detail_lists = trip_detail_lists.sort((a, b) => {
          return a.startTimeForCheckingTimeline.localeCompare(
            b.startTimeForCheckingTimeline
          );
        });
        //เอา startTimeForCheckingTimeline ออกไปจาก Object
        trip_detail_lists = trip_detail_lists.map(
          ({ startTimeForCheckingTimeline, ...rest }) => rest
        );
        item.trip_detail_lists = groupDataByDay(trip_detail_lists);
      }

      trip_planner_detail_data = trip_planner_detail_data
        .flatMap((item) => {
          return item.trip_detail_lists.map((dayDetails) => {
            return {
              trip_planner_list_id: item.trip_planner_list_id,
              trip_planner_id: item.trip_planner_id,
              province_trip_id: item.province_trip_id,
              province_trip_name: item.province_trip_name,
              country_code: item.country_code,
              start_date: item.start_date,
              end_date: item.end_date,
              total_days: item.total_days,
              day: dayDetails[0].day, // Assign day 1, day 2, etc.
              trip_detail_lists: dayDetails,
            };
          });
        })
        .sort((a, b) => a.day - b.day);

      //ดึงสินค้ายอดนิยม
      let [trip_planner_jr_popular] = await pool.query(
        `
                    SELECT * FROM trip_planner_popular_product 
                    JOIN products ON
                            products.products_id = trip_planner_popular_product.products_id
                    WHERE trip_planner_id = ?
                    `,
        [trip_planner_data[0].trip_planner_id]
      );
      for (const item of trip_planner_jr_popular) {
        const [existing_selected_image] = await pool.query(
          "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
          [item.products_id]
        );
        if (existing_selected_image.length > 0) {
          item.product_cover_img_id =
            existing_selected_image[0].product_cover_img_id;
          item.url_img = existing_selected_image[0].url_img;
        } else {
          const [result] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ?",
            [item.products_id]
          );
          item.product_cover_img_id = result[0].product_cover_img_id;
          item.url_img = result[0].url_img;
        }
      }
      trip_planner_jr_popular = await getProductDetailDataMore(
        trip_planner_jr_popular
      );
      // ดึงสินค้าทั่วไป
      let [trip_planner_product] = await pool.query(
        `
                    SELECT * FROM trip_planner_product 
                    JOIN products ON
                            products.products_id = trip_planner_product.products_id
                    WHERE trip_planner_id = ?
                    `,
        [trip_planner_data[0].trip_planner_id]
      );
      for (const item of trip_planner_product) {
        const [existing_selected_image] = await pool.query(
          "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
          [item.products_id]
        );
        if (existing_selected_image.length > 0) {
          item.product_cover_img_id =
            existing_selected_image[0].product_cover_img_id;
          item.url_img = existing_selected_image[0].url_img;
        } else {
          const [result] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ?",
            [item.products_id]
          );
          item.product_cover_img_id = result[0].product_cover_img_id;
          item.url_img = result[0].url_img;
        }
      }
      trip_planner_product = await getProductDetailDataMore(
        trip_planner_product
      );
      // ดึงสินค้าอื่นๆ
      let [trip_planner_product_other] = await pool.query(
        `
                    SELECT * FROM trip_planner_product_other 
                        JOIN products ON
                            products.products_id = trip_planner_product_other.products_id
                        JOIN trip_planner ON
                            trip_planner.trip_planner_id = trip_planner_product_other.trip_planner_id
                    WHERE trip_planner_product_other.trip_planner_id = ?
                `,
        [trip_planner_data[0].trip_planner_id]
      );
      for (const item of trip_planner_product_other) {
        const [existing_selected_image] = await pool.query(
          "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
          [item.products_id]
        );
        if (existing_selected_image.length > 0) {
          item.product_cover_img_id =
            existing_selected_image[0].product_cover_img_id;
          item.url_img = existing_selected_image[0].url_img;
        } else {
          const [result] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ?",
            [item.products_id]
          );
          item.product_cover_img_id = result[0].product_cover_img_id;
          item.url_img = result[0].url_img;
        }
      }
      trip_planner_product_other = await getProductDetailDataMore(
        trip_planner_product_other
      );

      // ดึง Piechart data ของทริป
      const [currency_jp_get] = await pool.query(
        "SELECT * FROM currency_uob WHERE currency_id = 1"
      );
      const yen_per_bath = currency_jp_get[0].price_thb;
      const tourism_sum =
        trip_planner_detail_data
          .flatMap((e) => e.trip_detail_lists)
          .filter((e) => e.tourism_trip_id).length > 0
          ? trip_planner_detail_data
              .flatMap((e) => e.trip_detail_lists)
              .filter((e) => e.tourism_trip_id)
              .map((e) => parseFloat(e.minPrice) * parseFloat(yen_per_bath))
              .reduce((a, b) => parseFloat(a) + parseFloat(b), [0])
          : 0;
      const accommodation_sum =
        trip_planner_detail_data
          .flatMap((e) => e.trip_detail_lists)
          .filter((e) => e.hotel_trip_id).length > 0
          ? trip_planner_detail_data
              .flatMap((e) => e.trip_detail_lists)
              .filter((e) => e.hotel_trip_id)
              .map((e) => parseFloat(e.minPrice) * parseFloat(yen_per_bath))
              .reduce((a, b) => parseFloat(a) + parseFloat(b), [0])
          : 0;
      const products_and_the_others_sum = [
        ...trip_planner_jr_popular,
        ...trip_planner_product,
        ...trip_planner_product_other,
      ]
        .map((e) => e.product_price)
        .filter((price) => price)
        .reduce((a, b) => parseFloat(a) + parseFloat(b), [0]);

      const trip_planner_piechart_data = {
        total: {
          label: "รวม",
          value: parseFloat(
            parseFloat(accommodation_sum) +
              parseFloat(tourism_sum) +
              parseFloat(products_and_the_others_sum)
          )
            .toFixed(2)
            .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
        },
        accommodation: {
          label: "่ค่าที่พัก",
          value: parseFloat(accommodation_sum)
            .toFixed(2)
            .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
        },
        tourism: {
          label: "ค่าเข้าสถานที่เที่ยว",
          value: parseFloat(tourism_sum)
            .toFixed(2)
            .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
        },
        products_and_the_others: {
          label: "ค่าสินค้าและอื่นๆ",
          value: parseFloat(products_and_the_others_sum)
            .toFixed(2)
            .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
        },
      };

      trip_planner_data = trip_planner_data.map((trip) => {
        return {
          ...trip,
          products_price: parseFloat(products_and_the_others_sum)
            .toFixed(2)
            .replace(/\d(?=(\d{3})+\.)/g, "$&,"),
        };
      });

      res.json({
        trip_planner_data: trip_planner_data[0],
        trip_planner_detail_data: trip_planner_detail_data,
        trip_planner_jr_popular: trip_planner_jr_popular,
        trip_planner_product: trip_planner_product,
        trip_planner_product_other: trip_planner_product_other,
        trip_planner_piechart_data: trip_planner_piechart_data,
      });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  GetTripPlannerDetailForUserMobile: async (req, res) => {
    try {
      const { id } = req.params;
      const [tripPlanners] = await pool.query(
        "SELECT * FROM trip_planner WHERE trip_planner_id = ?",
        [id]
      );
      const [currency_uob] = await pool.query(
        "SELECT * FROM currency_uob WHERE currency_id = 1"
      );
      const price_thb = currency_uob[0]["price_thb"];
      // If no trip planners are found, return early
      if (tripPlanners.length === 0) {
        return res.json({ rows: [] });
      }
      const tripPlannerIds = tripPlanners.map((tp) => tp.trip_planner_id);
      // Fetch all related trip_planner_list, trip_planner_list_detail, and trip_planner_product in parallel
      let [tripPlannerLists, tripPlannerListDetails] = await Promise.all([
        pool.query(
          "SELECT * FROM trip_planner_list WHERE trip_planner_id IN (?)",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT DISTINCT * FROM trip_planner_list_detail WHERE trip_planner_list_id IN (SELECT trip_planner_list_id FROM trip_planner_list WHERE trip_planner_id IN (?)) AND tourism_trip_id IS NOT NULL",
          [tripPlannerIds]
        ),
      ]);
      tripPlannerListDetails = await Promise.all(
        tripPlannerListDetails[0]
          .map(async (value) => {
            let result = value;
            if (value.tourism_trip_id) {
              const [tourism_trip] = await pool.query(
                "SELECT * FROM tourism_trip WHERE tourism_trip_id = ?",
                [value.tourism_trip_id]
              );

              const tourism_trip_convert_add_thb = tourism_trip.map((item) => ({
                ...item,
                min_thb: item.minPrice * price_thb,
                max_thb: item.maxPrice * price_thb,
              }));

              result = { ...value, tourism_trip: tourism_trip_convert_add_thb };
            }

            // Return the value unmodified if no conditions match
            return result;
          })
          .reverse()
      );
      // Fetch all relevant province_trip records
      const provinceTripIds = [
        ...new Set(tripPlannerLists[0].map((list) => list.province_trip_id)),
      ];
      const [provinceTrips] = await pool.query(
        "SELECT * FROM province_trip WHERE province_trip_id IN (?)",
        [provinceTripIds]
      );
      tripPlannerLists[0].forEach((list) => {
        list.trip_planner_list_province = provinceTrips.find(
          (province) => province.province_trip_id === list.province_trip_id
        );
      });

      // Map related data to the main trip planners
      tripPlanners.forEach((tripPlanner) => {
        tripPlanner.trip_planner_list = tripPlannerLists[0].filter(
          (list) => list.trip_planner_id === tripPlanner.trip_planner_id
        );

        tripPlanner.trip_planner_list.forEach((list) => {
          list.trip_planner_list_detail = tripPlannerListDetails;
        });
      });

      //Fetching country Image
      const japan = 113;
      const [japanImagePath] = await pool.query(
        "SELECT * FROM country WHERE country_id = ?",
        [japan]
      );
      const trip_planner_list = tripPlanners.map((value) => {
        const checkProvince =
          value.trip_planner_list
            .map((list) => list.province_trip_id)
            .filter(
              (province_id) =>
                province_id === value.trip_planner_list[0].province_trip_id
            ).length === value.trip_planner_list.length;

        const bannerImage = checkProvince
          ? `https://api.japanallpass.com/images2/${value.trip_planner_list[0].trip_planner_list_province.image_path}`
          : `https://api.japanallpass.com/images2/${japanImagePath[0].country_image}`;

        return { ...value, bannerImage };
      });
      const trip_planner_list_result = trip_planner_list.map((prev) => {
        const list_detail = prev.trip_planner_list.map(
          (e) => e.trip_planner_list_detail
        );
        return {
          ...prev,
          trip_planner_list: list_detail.flat().reduce((acc, current) => {
            if (
              !acc.some(
                (item) =>
                  item.trip_planner_list_detail_id ===
                  current.trip_planner_list_detail_id
              )
            ) {
              acc.push(current);
            }
            return acc;
          }, []),
        };
      });

      res.json({ rows: trip_planner_list_result });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  addTripPlannerPlanHotel: async (req, res) => {
    try {
      const {
        basket_trip_planner_id,
        basket_trip_planner_list_id,
        day,
        hotel_trip_id,
      } = req.body;

      if (
        !basket_trip_planner_id ||
        !basket_trip_planner_list_id ||
        !day ||
        !hotel_trip_id
      ) {
        return res
          .status(400)
          .json({ message: "You have sent the wrong value" });
      }

      const currentDate = new Date();

      const [result] = await pool.query(
        `INSERT INTO basket_trip_planner_list_detail 
            (basket_trip_planner_id, basket_trip_planner_list_id, day, hotel_trip_id, created_at, updated_at) 
            VALUES (?, ?, ?, ?, ?, ?)`,
        [
          basket_trip_planner_id,
          basket_trip_planner_list_id,
          day,
          hotel_trip_id,
          currentDate,
          currentDate,
        ]
      );

      if (result.affectedRows > 0) {
        res.status(200).json({ message: "Hotel plan added successfully!" });
      } else {
        res.status(400).json({ message: "Failed to add hotel plan." });
      }
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  addTripPlannerPlanToursim: async (req, res) => {
    try {
      const {
        basket_trip_planner_id,
        basket_trip_planner_list_id,
        day,
        tourism_trip_id,
      } = req.body;

      if (
        !basket_trip_planner_id ||
        !basket_trip_planner_list_id ||
        !day ||
        !tourism_trip_id
      ) {
        return res
          .status(400)
          .json({ message: "You have sent the wrong value" });
      }

      const currentDate = new Date();

      const [result] = await pool.query(
        `INSERT INTO basket_trip_planner_list_detail 
            (basket_trip_planner_id, basket_trip_planner_list_id, day, tourism_trip_id, created_at, updated_at) 
            VALUES (?, ?, ?, ?, ?, ?)`,
        [
          basket_trip_planner_id,
          basket_trip_planner_list_id,
          day,
          tourism_trip_id,
          currentDate,
          currentDate,
        ]
      );

      if (result.affectedRows > 0) {
        res.status(201).json({ message: "Tourism plan added successfully!" });
      } else {
        res.status(400).json({ message: "Failed to add hotel plan." });
      }
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  addTripPlannerPlanTransport: async (req, res) => {
    try {
      const {
        basket_trip_planner_id,
        basket_trip_planner_list_id,
        day,
        transport_trip_id,
      } = req.body;

      if (
        !basket_trip_planner_id ||
        !basket_trip_planner_list_id ||
        !day ||
        !transport_trip_id
      ) {
        return res
          .status(400)
          .json({ message: "You have sent the wrong value" });
      }

      const currentDate = new Date();

      const [result] = await pool.query(
        `INSERT INTO basket_trip_planner_list_detail 
            (basket_trip_planner_id, basket_trip_planner_list_id, day, transport_trip_id, created_at, updated_at) 
            VALUES (?, ?, ?, ?, ?, ?)`,
        [
          basket_trip_planner_id,
          basket_trip_planner_list_id,
          day,
          transport_trip_id,
          currentDate,
          currentDate,
        ]
      );

      if (result.affectedRows > 0) {
        res.status(201).json({ message: "Transport plan added successfully!" });
      } else {
        res.status(400).json({ message: "Failed to add hotel plan." });
      }
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  reqTransferPointToMoney: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const user_id = sessionData.profile_id;
        const { pointInput, withdraw_no } = req.body;

        const [rate_point] = await pool.query(`
                    SELECT * FROM rate_point WHERE rate_point_id = 1`);

        // console.log(rate_point[0])

        if (pointInput < rate_point[0].mini_withdrawal) {
          return res.status(400).json({
            error: `The minimum transfer amount is at least ${rate_point[0].mini_withdrawal} points`,
          });
        }

        if (pointInput > rate_point[0].max_withdrawal) {
          return res.status(400).json({
            error: `The minimum transfer amount is at least ${rate_point[0].mini_withdrawal} points`,
          });
        }

        const [rows] = await pool.query(
          `
                    SELECT point FROM users_applications WHERE users_applications_id = ?`,
          [user_id]
        );

        if (rows.length === 0) {
          return res.status(500).json({ error: "Server interval error" });
        }

        const [rows1] = await pool.query(
          `
                    SELECT users_applications_transfers_id FROM users_applications_transfers WHERE users_applications_id = ?`,
          [user_id]
        );

        if (rows1.length === 0) {
          return res
            .status(400)
            .json({ error: "You have not input your bank transfer form" });
        }

        if (rows[0].point < pointInput) {
          return res
            .status(400)
            .json({ error: "Insufficient points for this transaction" });
        }

        const currentDate = new Date();
        const point_left = rows[0].point - pointInput;
        const status = "pending";
        const note = null;
        const [result1] = await pool.query(
          `
                    INSERT INTO withdrawals 
                    (user_id, users_applications_transfers_id, number_withdrawals, amount, status, withdrawal_date, note, created_at, updated_at ) 
                    VALUE  (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            user_id,
            rows1[0].users_applications_transfers_id,
            withdraw_no,
            pointInput,
            status,
            currentDate,
            note,
            currentDate,
            currentDate,
          ]
        );

        const [result2] = await pool.query(
          "UPDATE users_applications SET point = ? WHERE users_applications_id = ?",
          [point_left, user_id]
        );

        if (result1.affectedRows === 0 || result2.affectedRows === 0) {
          // console.log("error :", result)
          return res.status(404).json({
            message:
              "No records updated, possibly invalid insert the Transferring process",
          });
        }

        res.json({ status: "success" });
      });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  getwithdrawals: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
        const limit = parseInt(req.query.limit) || null; // Default to 10 items per page if not provided
        const offset = (page - 1) * limit;

        const user_id = sessionData.profile_id;
        let rows;
        if (page && limit) {
          [rows] = await pool.query(
            `
                    SELECT * FROM withdrawals WHERE user_id = ? 
                    ORDER BY withdrawal_date DESC
                    LIMIT ? OFFSET ?
                    `,
            [user_id, limit, offset]
          );
        } else {
          [rows] = await pool.query(
            `
                    SELECT * FROM withdrawals WHERE user_id = ? 
                    ORDER BY withdrawal_date DESC
                    `,
            [user_id]
          );
        }

        if (rows.length === 0) {
          return res.json({ data: [] });
        }
        //Group according to number_withdrawals
        let groupedWithdrawals = rows.reduce((acc, withdrawal) => {
          const key = withdrawal.number_withdrawals;
          if (!acc[key]) {
            acc[key] = [];
          }
          acc[key].push(withdrawal);
          return acc;
        }, {});

        groupedWithdrawals = Object.keys(groupedWithdrawals).map((key) => ({
          value: groupedWithdrawals[key].sort(
            (a, b) => new Date(a.withdrawal_date) - new Date(b.withdrawal_date)
          ),
        }));

        res.json({ data: groupedWithdrawals });
      });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  getwithdrawalsCount: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const user_id = sessionData.profile_id;

        const [rows] = await pool.query(
          `
                    SELECT COUNT(*) AS withdrawals_count 
                    FROM withdrawals 
                    WHERE user_id = ?;`,
          [user_id]
        );

        res.json({ data: rows });
      });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  getPopularProvince: async (req, res) => {
    try {
      const [rows] = await pool.query(
        `
                    SELECT * FROM province_trip 
                    WHERE 	status_popular = ?;`,
        [1]
      );

      res.json({ data: rows });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  increaseView: async (req, res) => {
    try {
      const { trip_planner_id } = req.body;

      const [trip_planner] = await pool.query(
        `
            SELECT * FROM trip_planner 
            WHERE trip_planner_id = ?;`,
        [trip_planner_id]
      );

      if (trip_planner.length === 0) {
        return res.status(404).json({ error: "Trip planner not found" });
      }

      //หา Client IP
      const ip =
        req.headers["x-forwarded-for"]?.split(",")[0] ||
        req.connection.remoteAddress ||
        req.socket.remoteAddress ||
        req.connection.socket?.remoteAddress;

      //Select หาว่า IP นี้ Stamp ไปรึยัง
      //Check ว่า IP ใน Tripplanner นี้ถูก stamp ไปแล้วรียัง หรือ ผ่านไปแล้ว 10 นาทีรึยัง ถ้ายังให้เสร็จสิ้น
      const [rows] = await pool.query(
        `
            SELECT * FROM trip_planner_view_log
            WHERE xForwardedFor = ? AND trip_planner_id = ?`,
        [ip, trip_planner_id]
      );

      //กรณีที่มี IP นี้ที่ Tripplanner นี้ Stamp ไว้แล้ว
      if (rows.length > 0) {
        const lastViewTime = new Date(rows[0].time_stamp);
        const currentTime = new Date();
        const timeDiff = (currentTime - lastViewTime) / 60000; // ต่างกันกี่นาที

        // เช็คว่าผ่านไปแล้ว 10 นาทีรึยัง
        if (timeDiff > 10) {
          // ถ้าผ่านไปแล้วให้อัพเดตเวลาเป็นปัจจุบัน
          const [result] = await pool.query(
            `
                    UPDATE trip_planner_view_log 
                    SET time_stamp = ?,  updated_at= ?
                    WHERE xForwardedFor = ? AND trip_planner_id = ?`,
            [currentTime, currentTime, ip, trip_planner_id]
          );

          //อัพเดตไปที่ Tripplanner นั้นๆ ให้เพิ่มยอดวิว ++1
          //เขียนฟังชั่นตรงนี้
          if (result.affectedRows > 0) {
            let new_view = parseInt(trip_planner[0].view) + 1;
            await pool.query(
              `
                        UPDATE trip_planner
                        SET view = ?
                        WHERE trip_planner_id = ?`,
              [new_view, trip_planner[0].trip_planner_id]
            );
          }
        }
      }
      //กรณีที่ IP นี้ที่ Tripplanner นี้ยังไม่ได้บันทึกไว้เลย
      else {
        //ทำการ Insert เข้าไปในตาราง
        await pool.query(
          `
                INSERT INTO trip_planner_view_log (xForwardedFor, trip_planner_id, time_stamp, created_at, updated_at) 
                VALUES (?, ?, ?, ?, ?)`,
          [ip, trip_planner_id, new Date(), new Date(), new Date()]
        );

        //อัพเดตไปที่ Tripplanner นั้นๆ ให้เพิ่มยอดวิว ++1
        //เขียนฟังชั่นตรงนี้
        let new_view = parseInt(trip_planner[0].view) + 1;
        await pool.query(
          `
                UPDATE trip_planner
                SET view = ?
                WHERE trip_planner_id = ?`,
          [new_view, trip_planner[0].trip_planner_id]
        );
      }

      res.json({ status: "success" });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  getShareTripsForCategoryProvince: async (req, res) => {
    try {
      const province = req.query.province;
      const page = parseInt(req.query.page) || null;
      const limit = parseInt(req.query.limit) || null;
      const offset = (page - 1) * limit;

      let [count] = await pool.query(
        `
        SELECT COUNT(*) total_trips FROM trip_planner 
        WHERE trip_planner.status_share = ? 
        AND trip_planner.status_buy = ? 
        AND EXISTS (
              SELECT 1 FROM trip_planner_list 
              WHERE 
                trip_planner_list.trip_planner_id = trip_planner.trip_planner_id 
                AND trip_planner_list.province_trip_id = ?
        )`,
        [1, 1, province]
      );
      count = count[0].total_trips;

      let shared_trips = [];
      if (page && limit) {
        [shared_trips] = await pool.query(
          `SELECT trip_planner.* FROM trip_planner 
          WHERE trip_planner.status_share = ? 
          AND trip_planner.status_buy = ? 
          AND EXISTS (
              SELECT 1 FROM trip_planner_list 
              WHERE 
                trip_planner_list.trip_planner_id = trip_planner.trip_planner_id 
                AND trip_planner_list.province_trip_id = ?
          )
          ORDER BY updated_at DESC 
          LIMIT ? OFFSET ?`,
          [1, 1, province, limit, offset]
        );
      } else {
        [shared_trips] = await pool.query(
          `SELECT trip_planner.* FROM trip_planner 
          WHERE trip_planner.status_share = ? 
          AND trip_planner.status_buy = ? 
          AND EXISTS (
              SELECT 1 FROM trip_planner_list 
              WHERE 
                trip_planner_list.trip_planner_id = trip_planner.trip_planner_id 
                AND trip_planner_list.province_trip_id = ?
          )
          ORDER BY updated_at DESC 
          `,
          [1, 1, province]
        );
      }

      if (shared_trips.length === 0) {
        return res.json({ rows: [] });
      }

      //ดึง Banner ตามจังหวัดที่เลือก
      for (const item of shared_trips) {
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
      shared_trips = await Promise.all(
        shared_trips.map(async (item) => {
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

      res.json({ count, shared_trips });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  getwithdrawalsHistory: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
        const limit = parseInt(req.query.limit) || null; // Default to 10 items per page if not provided
        const offset = (page - 1) * limit;

        const user_id = sessionData.profile_id;

        let rows = [];
        if (page && limit) {
          [rows] = await pool.query(
            `
                    SELECT * FROM withdrawals WHERE user_id = ? 
                    AND (status = 'completed' OR status = 'failed') 
                    ORDER BY withdrawal_date DESC
                    LIMIT ? OFFSET ?
                    `,
            [user_id, limit, offset]
          );
        } else {
          [rows] = await pool.query(
            `
                    SELECT * FROM withdrawals WHERE user_id = ? 
                    AND (status = 'completed' OR status = 'failed') 
                    ORDER BY withdrawal_date DESC
                    `,
            [user_id]
          );
        }

        if (rows.length === 0) {
          return res.json({ data: [] });
        }
        //Group according to number_withdrawals
        let groupedWithdrawals = rows.reduce((acc, withdrawal) => {
          const key = withdrawal.number_withdrawals;
          if (!acc[key]) {
            acc[key] = [];
          }
          acc[key].push(withdrawal);
          return acc;
        }, {});

        groupedWithdrawals = Object.keys(groupedWithdrawals).map((key) => ({
          value: groupedWithdrawals[key]
            .sort(
              (a, b) =>
                new Date(b.withdrawal_date) - new Date(a.withdrawal_date)
            )
            .filter((e, i) => i === 0),
        }));

        res.json({ data: groupedWithdrawals });
      });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  getwithdrawalHistorysCount: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const user_id = sessionData.profile_id;

        const [rows] = await pool.query(
          `
                    SELECT COUNT(DISTINCT number_withdrawals) AS withdrawals_count 
                    FROM withdrawals 
                    WHERE user_id = ?
                    AND (status = 'completed' OR status = 'failed')
                    `,
          [user_id]
        );

        res.json({ data: rows });
      });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  img: async (req, res) => {
    try {
      const { id } = req.params;
      const image = path.join(
        __dirname,
        "..",
        "..",
        "formmail",
        "tripplanner",
        "images",
        id
      );
      res.sendFile(image);
    } catch (error) {
      console.error("Error generating image path:", error);
      res
        .status(500)
        .send({ status: "failed", message: "Error generating image path" });
    }
  },
  getTripplannerTypeGroup: async (req, res) => {
    try {
      const [rows] = await pool.query(`
                SELECT * FROM popular_trip GROUP BY type_name
            `);
      res.json({
        data: rows,
      });
    } catch (error) {
      console.error("Error getting popular trip group:", error);
      res.status(500).json({ error: "Failed to fetch popular trip group." });
    }
  },
  getPopularTrip: async (req, res) => {
    try {
      const { month, type_name } = req.body;
      const page = req.query.page ? parseInt(req.query.page) : null;
      const limit = req.query.limit ? parseInt(req.query.limit) : null;

      // Check if limit and page are provided
      let tripPlanners;
      if (limit && page) {
        const offset = (page - 1) * limit;
        if (type_name === "ทั้งหมด") {
          [tripPlanners] = await pool.query(
            `SELECT * FROM popular_trip 
                             JOIN trip_planner ON
                                trip_planner.trip_planner_id = popular_trip.trip_planner_id
                             WHERE popular_trip.month = ?
                             ORDER BY popular_trip.updated_at 
                             DESC LIMIT ? OFFSET ?`,
            [month, limit, offset]
          );
        } else {
          [tripPlanners] = await pool.query(
            `SELECT * FROM popular_trip 
                             JOIN trip_planner ON
                                trip_planner.trip_planner_id = popular_trip.trip_planner_id
                            WHERE popular_trip.month = ? AND popular_trip.type_name = ? 
                            ORDER BY popular_trip.updated_at 
                            DESC LIMIT ? OFFSET ?`,
            [month, type_name, limit, offset]
          );
        }
      } else {
        // No limit and page, fetch all records
        if (type_name === "ทั้งหมด") {
          [tripPlanners] = await pool.query(
            `SELECT * FROM popular_trip 
                             JOIN trip_planner ON
                                trip_planner.trip_planner_id = popular_trip.trip_planner_id
                            WHERE popular_trip.month = ? 
                            ORDER BY popular_trip.updated_at DESC`,
            [month]
          );
        } else {
          [tripPlanners] = await pool.query(
            `SELECT * FROM popular_trip 
                             JOIN trip_planner ON
                                trip_planner.trip_planner_id = popular_trip.trip_planner_id
                            WHERE popular_trip.month = ? AND popular_trip.type_name = ? 
                            ORDER BY popular_trip.updated_at DESC`,
            [month, type_name]
          );
        }
      }

      // If no trip planners are found, return early
      if (tripPlanners.length === 0) {
        return res.json({ rows: [] });
      }

      const tripPlannerIds = tripPlanners.map((tp) => tp.trip_planner_id);

      // Fetch all related trip_planner_list, trip_planner_list_detail, and trip_planner_product in parallel
      let [
        tripPlannerLists,
        tripPlannerListDetails,
        tripPlannerPopularProducts,
        tripPlannerProducts,
        tripPlannerProductOther,
      ] = await Promise.all([
        pool.query(
          "SELECT * FROM trip_planner_list WHERE trip_planner_id IN (?)",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_list_detail WHERE trip_planner_list_id IN (SELECT trip_planner_list_id FROM trip_planner_list WHERE trip_planner_id IN (?))",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_popular_product WHERE trip_planner_id IN (?)",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_product WHERE trip_planner_list_id IN (SELECT trip_planner_list_id FROM trip_planner_list WHERE trip_planner_id IN (?))",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_product_other WHERE trip_planner_id IN (?)",
          [tripPlannerIds]
        ),
      ]);

      // console.log(tripPlannerProductOther)

      // Fetch all relevant province_trip records
      const provinceTripIds = [
        ...new Set(tripPlannerLists[0].map((list) => list.province_trip_id)),
      ];
      const [provinceTrips] = await pool.query(
        "SELECT * FROM province_trip WHERE province_trip_id IN (?)",
        [provinceTripIds]
      );
      tripPlannerLists[0].forEach((list) => {
        list.trip_planner_list_province = provinceTrips.find(
          (province) => province.province_trip_id === list.province_trip_id
        );
      });

      // Fetch associated products and plans in parallel
      const productIds = [
        ...new Set(
          tripPlannerProducts[0].map((product) => product.products_id)
        ),
      ];
      const productsPlansIds = [
        ...new Set(
          tripPlannerProducts[0].map((product) => product.products_plans_id)
        ),
      ];

      let products, productsPlans;
      if (productIds.length > 0 && productsPlansIds.length > 0) {
        [products, productsPlans] = await Promise.all([
          pool.query(
            "SELECT products.*, product_cover_img.*, popular_products.popular_product_id AS popular_product_id FROM products JOIN product_cover_img ON product_cover_img.products_id = products.products_id LEFT JOIN popular_products ON popular_products.products_id = products.products_id WHERE products.products_id IN (?)",
            [productIds]
          ),
          pool.query(
            "SELECT * FROM products_plans WHERE products_plans_id IN (?)",
            [productsPlansIds]
          ),
        ]);
      }

      // Fetch associated popular products and plans in parallel
      const popularProductIds = [
        ...new Set(
          tripPlannerPopularProducts[0].map((product) => product.products_id)
        ),
      ];
      const popularProductsPlansIds = [
        ...new Set(
          tripPlannerPopularProducts[0].map(
            (product) => product.products_plans_id
          )
        ),
      ];

      let popularProducts, popularProductsPlans;
      if (popularProductIds.length > 0 && popularProductsPlansIds.length > 0) {
        [popularProducts, popularProductsPlans] = await Promise.all([
          pool.query(
            "SELECT products.*, product_cover_img.*, popular_products.popular_product_id AS popular_product_id FROM products JOIN product_cover_img ON product_cover_img.products_id = products.products_id LEFT JOIN popular_products ON popular_products.products_id = products.products_id WHERE products.products_id IN (?)",
            [popularProductIds]
          ),
          pool.query(
            "SELECT * FROM products_plans WHERE products_plans_id IN (?)",
            [popularProductsPlansIds]
          ),
        ]);
      }

      // Fetch associated products other and plans in parallel
      const productOtherIds = [
        ...new Set(
          tripPlannerProductOther[0].map(
            (product_other) => product_other.products_id
          )
        ),
      ];
      const productsPlansOtherIds = [
        ...new Set(
          tripPlannerProductOther[0].map(
            (product_other) => product_other.products_plans_id
          )
        ),
      ];

      let products_other, productsPlans_other;
      if (productOtherIds.length > 0 && productsPlansOtherIds.length > 0) {
        [products_other, productsPlans_other] = await Promise.all([
          pool.query("SELECT * FROM products WHERE products_id IN (?)", [
            productOtherIds,
          ]),

          pool.query(
            "SELECT * FROM products_plans WHERE products_plans_id IN (?)",
            [productsPlansOtherIds]
          ),
        ]);

        products_other = await Promise.all(
          products_other.map(async (array, index) => {
            let result = array;
            if (index === 0) {
              result = await Promise.all(
                array.map(async (product_other) => {
                  let products;
                  if (product_other.source === "vacay") {
                    const [vacayProducts] = await pool.query(
                      `SELECT * FROM products 
                                    JOIN product_cover_img ON product_cover_img.products_id = products.products_id
                                    WHERE products.products_id = ?`,
                      [product_other.products_id]
                    );
                    products = vacayProducts[0];
                  } else if (product_other.source === "airalo") {
                    const [airaloProducts] = await pool.query(
                      `SELECT products.*, arl_operators.*, arl_countries.title AS country_name 
                                    FROM products 
                                    JOIN arl_countries ON arl_countries.id = products.id_api  
                                    JOIN arl_operators ON arl_operators.id = products.id_api  
                                    WHERE products.products_id = ?`,
                      [product_other.products_id]
                    );
                    products = airaloProducts[0];
                  }

                  return products;
                })
              );
            }

            return result;
          })
        );

        productsPlans_other = await Promise.all(
          productsPlans_other.map(async (array, index) => {
            let result = array;
            if (index === 0) {
              result = await Promise.all(
                array.map(async (product_plan_other) => {
                  let products_plans;
                  if (product_plan_other.vacay_plans_id) {
                    const [vacayProductPlan] = await pool.query(
                      ` SELECT products_plans.*, vc_packages.supported_countries AS supported_countries, vc_packages.data_details AS data_details FROM products_plans
                                    JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                                    WHERE products_plans_id = ?`,
                      [product_plan_other.products_plans_id]
                    );
                    products_plans = vacayProductPlan[0];
                  } else if (product_plan_other.airalo_plans_id === "airalo") {
                    const [airaloProductPlan] = await pool.query(
                      ` SELECT products_plans.*, arl_packages.day AS package_day, arl_packages.data AS package_data  
                                    FROM products_plans
                                    JOIN arl_packages ON arl_packages.pk_id = products_plans.airalo_plans_id
                                    WHERE products_plans_id = ?`,
                      [product_plan_other.products_plans_id]
                    );
                    products_plans = airaloProductPlan[0];
                  }

                  return products_plans;
                })
              );
            }

            return result;
          })
        );
      }

      // Map related data to the main trip planners
      tripPlanners = await Promise.all(
        tripPlanners.map(async (tripPlanner) => {
          tripPlanner.trip_planner_list = tripPlannerLists[0].filter(
            (list) => list.trip_planner_id === tripPlanner.trip_planner_id
          );

          tripPlanner.trip_planner_list.forEach((list, index) => {
            list.trip_planner_list_detail = tripPlannerListDetails.filter(
              (detail) =>
                detail.trip_planner_list_id === list.trip_planner_list_id
            );
            list.trip_planner_product = tripPlannerProducts[0].filter(
              (product) =>
                product.trip_planner_list_id === list.trip_planner_list_id
            );
            list.trip_planner_product_other = tripPlannerProductOther[0].filter(
              (product_other) =>
                product_other.trip_planner_id === list.trip_planner_id
            );

            // Add only for the first list
            if (index === 0) {
              list.trip_planner_popular_product =
                tripPlannerPopularProducts[0].filter(
                  (product) => product.trip_planner_id === list.trip_planner_id
                );
            } else {
              list.trip_planner_popular_product = [];
            }

            // Map related product data
            list.trip_planner_product.forEach((product) => {
              product.product = products[0].find(
                (p) => parseInt(p.products_id) === parseInt(product.products_id)
              );
              product.products_plans = productsPlans[0].find(
                (plan) =>
                  parseInt(plan.products_plans_id) ===
                  parseInt(product.products_plans_id)
              );
            });

            // Map related popular product data
            list.trip_planner_popular_product.forEach((product) => {
              product.product = popularProducts[0].find(
                (p) => parseInt(p.products_id) === parseInt(product.products_id)
              );
              product.products_plans = popularProductsPlans[0].find(
                (plan) =>
                  parseInt(plan.products_plans_id) ===
                  parseInt(product.products_plans_id)
              );
            });

            // Map related other products data
            list.trip_planner_product_other.forEach((product_other) => {
              product_other.product = products_other[0].find(
                (p) =>
                  parseInt(p.products_id) ===
                  parseInt(product_other.products_id)
              );
              product_other.products_plans = productsPlans_other[0].find(
                (plan) =>
                  parseInt(plan.products_plans_id) ===
                  parseInt(product_other.products_plans_id)
              );
            });
          });

          // Update products and popular products for "jtr"
          const result = await Promise.all(
            tripPlanner.trip_planner_list.map(async (e) => {
              const updatedProducts = await Promise.all(
                e.trip_planner_product.map(async (product) => {
                  let products_plans = product.products_plans;
                  if (product.products_plans_id === "jtr") {
                    const [rows] = await pool.query(
                      `SELECT * FROM products_plans WHERE products_id = ? AND day = CURDATE()`,
                      [product.products_id]
                    );
                    products_plans = rows[0];
                  }
                  return { ...product, products_plans };
                })
              );

              const updatedPopularProducts = await Promise.all(
                e.trip_planner_popular_product.map(async (product) => {
                  let products_plans = product.products_plans;
                  if (product.products_plans_id === "jtr") {
                    const [rows] = await pool.query(
                      `SELECT * FROM products_plans WHERE products_id = ? AND day = CURDATE()`,
                      [product.products_id]
                    );
                    products_plans = rows[0];
                  }
                  return { ...product, products_plans };
                })
              );

              return {
                ...e,
                trip_planner_product: updatedProducts,
                trip_planner_popular_product: updatedPopularProducts,
              };
            })
          );

          // Group and reverse data
          const groupedData = result.reduce((acc, item) => {
            if (!acc[item.province_trip_id]) {
              acc[item.province_trip_id] = [];
            }
            acc[item.province_trip_id].push(item);
            return acc;
          }, {});

          tripPlanner.trip_planner_list = Object.values(groupedData).flatMap(
            (group) => group.reverse()
          );

          return tripPlanner;
        })
      );

      //Fetching country Image
      const japan = 113;
      const [japanImagePath] = await pool.query(
        "SELECT * FROM country WHERE country_id = ?",
        [japan]
      );

      //Managing the data
      const trip_planner_list = tripPlanners.map((value, index) => {
        const detailSum = value.trip_planner_list
          .map((value) => {
            const detailSum = value.trip_planner_list_detail
              .map((detail) => {
                let product_price;
                if (detail.tourism_trip) {
                  product_price = detail.tourism_trip.price;
                } else if (value.hotel_trip) {
                  product_price = value.hotel_trip.price_end;
                } else {
                  product_price = 0;
                }
                return parseFloat(product_price);
              })
              .reduce((acc, curr) => acc + curr, 0);

            return detailSum;
          })
          .reduce((acc, curr) => acc + curr, 0);

        const products_sum = value.trip_planner_list
          .map((value) => value.trip_planner_product)
          .flat()
          .map((value) => {
            let result;
            if (value.product) {
              if (
                value.product.promotion_start_date &&
                value.product.promotion_start_time &&
                value.product.promotion_end_date &&
                value.product.promotion_end_time &&
                isPromotionActive(
                  value.product.promotion_start_date,
                  value.product.promotion_start_time,
                  value.product.promotion_end_date,
                  value.product.promotion_end_time
                )
              ) {
                result = value;
              } else {
                result = {
                  ...value,
                  products_plans: {
                    ...value.products_plans,
                    flash_sale_price: 0.0,
                  },
                };
              }
            } else {
              result = value;
            }

            return result;
          })
          .map((value) => {
            let product_price = 0;
            if (value.products_plans) {
              if (parseFloat(value.products_plans.flash_sale_price) > 0) {
                product_price = value.products_plans.flash_sale_price;
              } else if (parseFloat(value.products_plans.price) > 0) {
                product_price = value.products_plans.price;
              } else {
                product_price = value.products_plans.initial_price;
              }
            }
            return parseFloat(product_price);
          })
          .reduce((acc, curr) => acc + curr, 0);

        const popular_products_sum = value.trip_planner_list
          .map((value) => value.trip_planner_popular_product)
          .flat()
          .map((value) => {
            let result;
            if (value.product) {
              if (
                value.product.promotion_start_date &&
                value.product.promotion_start_time &&
                value.product.promotion_end_date &&
                value.product.promotion_end_time &&
                isPromotionActive(
                  value.product.promotion_start_date,
                  value.product.promotion_start_time,
                  value.product.promotion_end_date,
                  value.product.promotion_end_time
                )
              ) {
                result = value;
              } else {
                result = {
                  ...value,
                  products_plans: {
                    ...value.products_plans,
                    flash_sale_price: 0.0,
                  },
                };
              }
            } else {
              result = value;
            }

            return result;
          })
          .map((value) => {
            let product_price = 0;
            if (value.products_plans) {
              if (parseFloat(value.products_plans.flash_sale_price) > 0) {
                product_price = value.products_plans.flash_sale_price;
              } else if (parseFloat(value.products_plans.price) > 0) {
                product_price = value.products_plans.price;
              } else {
                product_price = value.products_plans.initial_price;
              }
            }
            return parseFloat(product_price);
          })
          .reduce((acc, curr) => acc + curr, 0);

        const productSum = products_sum + popular_products_sum;

        const productOtherSum = value.trip_planner_list
          .map((value) => value.trip_planner_product_other)
          .flat()
          .reduce((acc, current) => {
            const isAlreadyAdded = acc.find(
              (item) =>
                item.trip_planner_product_other_id ===
                current.trip_planner_product_other_id
            );
            if (!isAlreadyAdded) {
              acc.push(current);
            }
            return acc;
          }, [])
          .map((value) => {
            let product_price = 0;
            if (value.products_plans) {
              if (parseFloat(value.products_plans.flash_sale_price) > 0) {
                product_price = value.products_plans.flash_sale_price;
              } else if (parseFloat(value.products_plans.price) > 0) {
                product_price = value.products_plans.price;
              } else {
                product_price = value.products_plans.initial_price;
              }
            }
            return parseFloat(product_price);
          })
          .reduce((acc, curr) => acc + curr, 0);

        // console.log("product sum :", productSum)

        const listsum = { detailSum, productSum: productSum + productOtherSum };

        const checkProvince =
          value.trip_planner_list
            .map((list) => list.province_trip_id)
            .filter(
              (province_id) =>
                province_id === value.trip_planner_list[0].province_trip_id
            ).length === value.trip_planner_list.length;

        const bannerImage = checkProvince
          ? `https://api.japanallpass.com/images2/${value.trip_planner_list[0].trip_planner_list_province.image_path}`
          : `https://api.japanallpass.com/images2/${japanImagePath[0].country_image}`;

        return { ...value, sum_price: listsum, bannerImage };
      });

      // Send the result back in JSON format
      res.json({ rows: trip_planner_list });
    } catch (error) {
      console.error("Error getting popular trips:", error);
      res.status(500).json({ error: "Failed to fetch popular trips" });
    }
  },
  getPopularRecommendedTrip: async (req, res) => {
    try {
      const { type_name } = req.body;
      const page = req.query.page ? parseInt(req.query.page) : null;
      const limit = req.query.limit ? parseInt(req.query.limit) : null;

      // Check if limit and page are provided
      let tripPlanners;
      if (limit && page) {
        const offset = (page - 1) * limit;
        [tripPlanners] = await pool.query(
          `SELECT * FROM popular_recommend_trip 
                             JOIN trip_planner ON
                                trip_planner.trip_planner_id = popular_recommend_trip.trip_planner_id
                            WHERE popular_recommend_trip.type_name = ? 
                            ORDER BY popular_recommend_trip.updated_at 
                            DESC LIMIT ? OFFSET ?`,
          [type_name, limit, offset]
        );
      } else {
        [tripPlanners] = await pool.query(
          `SELECT * FROM popular_recommend_trip 
                             JOIN trip_planner ON
                                trip_planner.trip_planner_id = popular_recommend_trip.trip_planner_id
                            WHERE popular_recommend_trip.type_name = ? 
                            ORDER BY popular_recommend_trip.updated_at DESC`,
          [type_name]
        );
      }

      // If no trip planners are found, return early
      if (tripPlanners.length === 0) {
        return res.json({ rows: [] });
      }

      const tripPlannerIds = tripPlanners.map((tp) => tp.trip_planner_id);

      // Fetch all related trip_planner_list, trip_planner_list_detail, and trip_planner_product in parallel
      let [
        tripPlannerLists,
        tripPlannerListDetails,
        tripPlannerPopularProducts,
        tripPlannerProducts,
        tripPlannerProductOther,
      ] = await Promise.all([
        pool.query(
          "SELECT * FROM trip_planner_list WHERE trip_planner_id IN (?)",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_list_detail WHERE trip_planner_list_id IN (SELECT trip_planner_list_id FROM trip_planner_list WHERE trip_planner_id IN (?))",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_popular_product WHERE trip_planner_id IN (?)",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_product WHERE trip_planner_list_id IN (SELECT trip_planner_list_id FROM trip_planner_list WHERE trip_planner_id IN (?))",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_product_other WHERE trip_planner_id IN (?)",
          [tripPlannerIds]
        ),
      ]);

      // console.log(tripPlannerProductOther)

      // Fetch all relevant province_trip records
      const provinceTripIds = [
        ...new Set(tripPlannerLists[0].map((list) => list.province_trip_id)),
      ];
      const [provinceTrips] = await pool.query(
        "SELECT * FROM province_trip WHERE province_trip_id IN (?)",
        [provinceTripIds]
      );
      tripPlannerLists[0].forEach((list) => {
        list.trip_planner_list_province = provinceTrips.find(
          (province) => province.province_trip_id === list.province_trip_id
        );
      });

      // Fetch associated products and plans in parallel
      const productIds = [
        ...new Set(
          tripPlannerProducts[0].map((product) => product.products_id)
        ),
      ];
      const productsPlansIds = [
        ...new Set(
          tripPlannerProducts[0].map((product) => product.products_plans_id)
        ),
      ];

      let products, productsPlans;
      if (productIds.length > 0 && productsPlansIds.length > 0) {
        [products, productsPlans] = await Promise.all([
          pool.query(
            "SELECT products.*, product_cover_img.*, popular_products.popular_product_id AS popular_product_id FROM products JOIN product_cover_img ON product_cover_img.products_id = products.products_id LEFT JOIN popular_products ON popular_products.products_id = products.products_id WHERE products.products_id IN (?)",
            [productIds]
          ),
          pool.query(
            "SELECT * FROM products_plans WHERE products_plans_id IN (?)",
            [productsPlansIds]
          ),
        ]);
      }

      // Fetch associated popular products and plans in parallel
      const popularProductIds = [
        ...new Set(
          tripPlannerPopularProducts[0].map((product) => product.products_id)
        ),
      ];
      const popularProductsPlansIds = [
        ...new Set(
          tripPlannerPopularProducts[0].map(
            (product) => product.products_plans_id
          )
        ),
      ];

      let popularProducts, popularProductsPlans;
      if (popularProductIds.length > 0 && popularProductsPlansIds.length > 0) {
        [popularProducts, popularProductsPlans] = await Promise.all([
          pool.query(
            "SELECT products.*, product_cover_img.*, popular_products.popular_product_id AS popular_product_id FROM products JOIN product_cover_img ON product_cover_img.products_id = products.products_id LEFT JOIN popular_products ON popular_products.products_id = products.products_id WHERE products.products_id IN (?)",
            [popularProductIds]
          ),
          pool.query(
            "SELECT * FROM products_plans WHERE products_plans_id IN (?)",
            [popularProductsPlansIds]
          ),
        ]);
      }

      // Fetch associated products other and plans in parallel
      const productOtherIds = [
        ...new Set(
          tripPlannerProductOther[0].map(
            (product_other) => product_other.products_id
          )
        ),
      ];
      const productsPlansOtherIds = [
        ...new Set(
          tripPlannerProductOther[0].map(
            (product_other) => product_other.products_plans_id
          )
        ),
      ];

      let products_other, productsPlans_other;
      if (productOtherIds.length > 0 && productsPlansOtherIds.length > 0) {
        [products_other, productsPlans_other] = await Promise.all([
          pool.query("SELECT * FROM products WHERE products_id IN (?)", [
            productOtherIds,
          ]),

          pool.query(
            "SELECT * FROM products_plans WHERE products_plans_id IN (?)",
            [productsPlansOtherIds]
          ),
        ]);

        products_other = await Promise.all(
          products_other.map(async (array, index) => {
            let result = array;
            if (index === 0) {
              result = await Promise.all(
                array.map(async (product_other) => {
                  let products;
                  if (product_other.source === "vacay") {
                    const [vacayProducts] = await pool.query(
                      `SELECT * FROM products 
                                    JOIN product_cover_img ON product_cover_img.products_id = products.products_id
                                    WHERE products.products_id = ?`,
                      [product_other.products_id]
                    );
                    products = vacayProducts[0];
                  } else if (product_other.source === "airalo") {
                    const [airaloProducts] = await pool.query(
                      `SELECT products.*, arl_operators.*, arl_countries.title AS country_name 
                                    FROM products 
                                    JOIN arl_countries ON arl_countries.id = products.id_api  
                                    JOIN arl_operators ON arl_operators.id = products.id_api  
                                    WHERE products.products_id = ?`,
                      [product_other.products_id]
                    );
                    products = airaloProducts[0];
                  }

                  return products;
                })
              );
            }

            return result;
          })
        );

        productsPlans_other = await Promise.all(
          productsPlans_other.map(async (array, index) => {
            let result = array;
            if (index === 0) {
              result = await Promise.all(
                array.map(async (product_plan_other) => {
                  let products_plans;
                  if (product_plan_other.vacay_plans_id) {
                    const [vacayProductPlan] = await pool.query(
                      ` SELECT products_plans.*, vc_packages.supported_countries AS supported_countries, vc_packages.data_details AS data_details FROM products_plans
                                    JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                                    WHERE products_plans_id = ?`,
                      [product_plan_other.products_plans_id]
                    );
                    products_plans = vacayProductPlan[0];
                  } else if (product_plan_other.airalo_plans_id === "airalo") {
                    const [airaloProductPlan] = await pool.query(
                      ` SELECT products_plans.*, arl_packages.day AS package_day, arl_packages.data AS package_data  
                                    FROM products_plans
                                    JOIN arl_packages ON arl_packages.pk_id = products_plans.airalo_plans_id
                                    WHERE products_plans_id = ?`,
                      [product_plan_other.products_plans_id]
                    );
                    products_plans = airaloProductPlan[0];
                  }

                  return products_plans;
                })
              );
            }

            return result;
          })
        );
      }

      // Map related data to the main trip planners
      tripPlanners = await Promise.all(
        tripPlanners.map(async (tripPlanner) => {
          tripPlanner.trip_planner_list = tripPlannerLists[0].filter(
            (list) => list.trip_planner_id === tripPlanner.trip_planner_id
          );

          tripPlanner.trip_planner_list.forEach((list, index) => {
            list.trip_planner_list_detail = tripPlannerListDetails.filter(
              (detail) =>
                detail.trip_planner_list_id === list.trip_planner_list_id
            );
            list.trip_planner_product = tripPlannerProducts[0].filter(
              (product) =>
                product.trip_planner_list_id === list.trip_planner_list_id
            );
            list.trip_planner_product_other = tripPlannerProductOther[0].filter(
              (product_other) =>
                product_other.trip_planner_id === list.trip_planner_id
            );

            // Add only for the first list
            if (index === 0) {
              list.trip_planner_popular_product =
                tripPlannerPopularProducts[0].filter(
                  (product) => product.trip_planner_id === list.trip_planner_id
                );
            } else {
              list.trip_planner_popular_product = [];
            }

            // Map related product data
            list.trip_planner_product.forEach((product) => {
              product.product = products[0].find(
                (p) => parseInt(p.products_id) === parseInt(product.products_id)
              );
              product.products_plans = productsPlans[0].find(
                (plan) =>
                  parseInt(plan.products_plans_id) ===
                  parseInt(product.products_plans_id)
              );
            });

            // Map related popular product data
            list.trip_planner_popular_product.forEach((product) => {
              product.product = popularProducts[0].find(
                (p) => parseInt(p.products_id) === parseInt(product.products_id)
              );
              product.products_plans = popularProductsPlans[0].find(
                (plan) =>
                  parseInt(plan.products_plans_id) ===
                  parseInt(product.products_plans_id)
              );
            });

            // Map related other products data
            list.trip_planner_product_other.forEach((product_other) => {
              product_other.product = products_other[0].find(
                (p) =>
                  parseInt(p.products_id) ===
                  parseInt(product_other.products_id)
              );
              product_other.products_plans = productsPlans_other[0].find(
                (plan) =>
                  parseInt(plan.products_plans_id) ===
                  parseInt(product_other.products_plans_id)
              );
            });
          });

          // Update products and popular products for "jtr"
          const result = await Promise.all(
            tripPlanner.trip_planner_list.map(async (e) => {
              const updatedProducts = await Promise.all(
                e.trip_planner_product.map(async (product) => {
                  let products_plans = product.products_plans;
                  if (product.products_plans_id === "jtr") {
                    const [rows] = await pool.query(
                      `SELECT * FROM products_plans WHERE products_id = ? AND day = CURDATE()`,
                      [product.products_id]
                    );
                    products_plans = rows[0];
                  }
                  return { ...product, products_plans };
                })
              );

              const updatedPopularProducts = await Promise.all(
                e.trip_planner_popular_product.map(async (product) => {
                  let products_plans = product.products_plans;
                  if (product.products_plans_id === "jtr") {
                    const [rows] = await pool.query(
                      `SELECT * FROM products_plans WHERE products_id = ? AND day = CURDATE()`,
                      [product.products_id]
                    );
                    products_plans = rows[0];
                  }
                  return { ...product, products_plans };
                })
              );

              return {
                ...e,
                trip_planner_product: updatedProducts,
                trip_planner_popular_product: updatedPopularProducts,
              };
            })
          );

          // Group and reverse data
          const groupedData = result.reduce((acc, item) => {
            if (!acc[item.province_trip_id]) {
              acc[item.province_trip_id] = [];
            }
            acc[item.province_trip_id].push(item);
            return acc;
          }, {});

          tripPlanner.trip_planner_list = Object.values(groupedData).flatMap(
            (group) => group.reverse()
          );

          return tripPlanner;
        })
      );

      //Fetching country Image
      const japan = 113;
      const [japanImagePath] = await pool.query(
        "SELECT * FROM country WHERE country_id = ?",
        [japan]
      );

      //Managing the data
      const trip_planner_list = tripPlanners.map((value, index) => {
        const detailSum = value.trip_planner_list
          .map((value) => {
            const detailSum = value.trip_planner_list_detail
              .map((detail) => {
                let product_price;
                if (detail.tourism_trip) {
                  product_price = detail.tourism_trip.price;
                } else if (value.hotel_trip) {
                  product_price = value.hotel_trip.price_end;
                } else {
                  product_price = 0;
                }
                return parseFloat(product_price);
              })
              .reduce((acc, curr) => acc + curr, 0);

            return detailSum;
          })
          .reduce((acc, curr) => acc + curr, 0);

        const products_sum = value.trip_planner_list
          .map((value) => value.trip_planner_product)
          .flat()
          .map((value) => {
            let result;
            if (value.product) {
              if (
                value.product.promotion_start_date &&
                value.product.promotion_start_time &&
                value.product.promotion_end_date &&
                value.product.promotion_end_time &&
                isPromotionActive(
                  value.product.promotion_start_date,
                  value.product.promotion_start_time,
                  value.product.promotion_end_date,
                  value.product.promotion_end_time
                )
              ) {
                result = value;
              } else {
                result = {
                  ...value,
                  products_plans: {
                    ...value.products_plans,
                    flash_sale_price: 0.0,
                  },
                };
              }
            } else {
              result = value;
            }

            return result;
          })
          .map((value) => {
            let product_price = 0;
            if (value.products_plans) {
              if (parseFloat(value.products_plans.flash_sale_price) > 0) {
                product_price = value.products_plans.flash_sale_price;
              } else if (parseFloat(value.products_plans.price) > 0) {
                product_price = value.products_plans.price;
              } else {
                product_price = value.products_plans.initial_price;
              }
            }
            return parseFloat(product_price);
          })
          .reduce((acc, curr) => acc + curr, 0);

        const popular_products_sum = value.trip_planner_list
          .map((value) => value.trip_planner_popular_product)
          .flat()
          .map((value) => {
            let result;
            if (value.product) {
              if (
                value.product.promotion_start_date &&
                value.product.promotion_start_time &&
                value.product.promotion_end_date &&
                value.product.promotion_end_time &&
                isPromotionActive(
                  value.product.promotion_start_date,
                  value.product.promotion_start_time,
                  value.product.promotion_end_date,
                  value.product.promotion_end_time
                )
              ) {
                result = value;
              } else {
                result = {
                  ...value,
                  products_plans: {
                    ...value.products_plans,
                    flash_sale_price: 0.0,
                  },
                };
              }
            } else {
              result = value;
            }

            return result;
          })
          .map((value) => {
            let product_price = 0;
            if (value.products_plans) {
              if (parseFloat(value.products_plans.flash_sale_price) > 0) {
                product_price = value.products_plans.flash_sale_price;
              } else if (parseFloat(value.products_plans.price) > 0) {
                product_price = value.products_plans.price;
              } else {
                product_price = value.products_plans.initial_price;
              }
            }
            return parseFloat(product_price);
          })
          .reduce((acc, curr) => acc + curr, 0);

        const productSum = products_sum + popular_products_sum;

        const productOtherSum = value.trip_planner_list
          .map((value) => value.trip_planner_product_other)
          .flat()
          .reduce((acc, current) => {
            const isAlreadyAdded = acc.find(
              (item) =>
                item.trip_planner_product_other_id ===
                current.trip_planner_product_other_id
            );
            if (!isAlreadyAdded) {
              acc.push(current);
            }
            return acc;
          }, [])
          .map((value) => {
            let product_price = 0;
            if (value.products_plans) {
              if (parseFloat(value.products_plans.flash_sale_price) > 0) {
                product_price = value.products_plans.flash_sale_price;
              } else if (parseFloat(value.products_plans.price) > 0) {
                product_price = value.products_plans.price;
              } else {
                product_price = value.products_plans.initial_price;
              }
            }
            return parseFloat(product_price);
          })
          .reduce((acc, curr) => acc + curr, 0);

        // console.log("product sum :", productSum)

        const listsum = { detailSum, productSum: productSum + productOtherSum };

        const checkProvince =
          value.trip_planner_list
            .map((list) => list.province_trip_id)
            .filter(
              (province_id) =>
                province_id === value.trip_planner_list[0].province_trip_id
            ).length === value.trip_planner_list.length;

        const bannerImage = checkProvince
          ? `https://api.japanallpass.com/images2/${value.trip_planner_list[0].trip_planner_list_province.image_path}`
          : `https://api.japanallpass.com/images2/${japanImagePath[0].country_image}`;

        return { ...value, sum_price: listsum, bannerImage };
      });

      // Send the result back in JSON format
      res.json({ rows: trip_planner_list });
    } catch (error) {
      console.error("Error getting popular recommended trips:", error);
      res
        .status(500)
        .json({ error: "Failed to fetch popular recommended trips." });
    }
  },
  uploadTripImage: async (req, res) => {
    try {
      // Check if a file was uploaded
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const id = req.params.id; // Extract the ID from the request parameters

      // Fetch the current image URL from the database
      const [existingImageResult] = await pool.query(
        `SELECT banner_image FROM trip_planner WHERE trip_planner_id = ?`,
        [id]
      );

      if (existingImageResult.length === 0) {
        return res.status(404).json({ message: "Trip planner not found" });
      }

      const existingImageUrl = existingImageResult[0].banner_image;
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
      const imageUrl = `/public-images/trip-banner/${modDri(id)}/${
        req.file.filename
      }`;

      // Save or update the new image URL in the database
      const [result] = await pool.query(
        `UPDATE trip_planner SET banner_image = ? WHERE trip_planner_id = ?`,
        [imageUrl, id]
      );

      // Check if the update was successful
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: "Trip planner not found" });
      }

      // Respond with success and the new image URL
      res.status(200).json({
        message:
          "Image uploaded, old image deleted, and new image saved successfully",
        imageUrl: imageUrl,
      });
    } catch (error) {
      console.error("Error uploading image:", error);
      res
        .status(500)
        .json({ message: "Failed to upload image", error: error.message });
    }
  },
  allTripplannerProductsFilter: async (req, res) => {
    try {
      const { month, tripplanner_type, filter1, filter2 } = req.query;
      const page = req.query.page ? parseInt(req.query.page) : null;
      const limit = req.query.limit ? parseInt(req.query.limit) : 12;

      //WHERE process according to the filter data
      let condition = [];
      let conditionsJoin = null;
      if (month || tripplanner_type) {
        if (month && !tripplanner_type) {
          let monthArray = month.split(",");
          monthArray = await Promise.all(
            monthArray.map(async (item) => `popular_trip.month = ${item}`)
          );
          monthArray = monthArray.join(" OR ");
          condition.push(monthArray);
        } else if (!month && tripplanner_type) {
          let tripplannerTypeArray = tripplanner_type.split(",");
          tripplannerTypeArray = await Promise.all(
            tripplannerTypeArray.map(
              async (item) => `popular_trip.type_name = '${item}'`
            )
          );
          tripplannerTypeArray = tripplannerTypeArray.join(" OR ");
          condition.push(tripplannerTypeArray);
        } else {
          let monthArray = month.split(",");
          monthArray = await Promise.all(
            monthArray.map(async (item) => `popular_trip.month = ${item}`)
          );
          monthArray = monthArray.join(" OR ");

          let tripplannerTypeArray = tripplanner_type.split(",");
          tripplannerTypeArray = await Promise.all(
            tripplannerTypeArray.map(
              async (item) => `popular_trip.type_name = '${item}'`
            )
          );
          tripplannerTypeArray = tripplannerTypeArray.join(" OR ");
          condition.push(`(${monthArray}) AND (${tripplannerTypeArray})`);
        }
      }

      if (filter2 && (filter2 === "1" || filter2 === "2" || filter2 === "3")) {
        let data = [
          {
            id: "1",
            label: "แผนทริป JAPANALLPASS แนะนำ",
          },
          {
            id: "2",
            label: "แผนทริป JAPANALLPASS ยอดนิยม",
          },
          {
            id: "3",
            label: "แผนทริปเที่ยวรอบฟูจิ",
          },
        ];
        data = data.filter((item) => item.id === filter2);
        if (data && data.length > 0) {
          condition.push(
            `popular_recommend_trip.type_name = '${data[0].label}'`
          );
        }
      }

      if (condition && condition.length > 0) {
        conditionsJoin = condition.join(" AND ");
      }

      // Check if limit and page are provided
      let tripPlanners;
      if (limit && page) {
        const offset = (page - 1) * limit;
        [tripPlanners] = await pool.query(
          `SELECT * FROM trip_planner 
                            ${
                              filter2 &&
                              (filter2 === "1" ||
                                filter2 === "2" ||
                                filter2 === "3")
                                ? `LEFT JOIN popular_recommend_trip ON
                                popular_recommend_trip.trip_planner_id = trip_planner.trip_planner_id
                            `
                                : ""
                            }
                            ${
                              month || tripplanner_type
                                ? `LEFT JOIN popular_trip ON
                                popular_trip.trip_planner_id = trip_planner.trip_planner_id
                            `
                                : ""
                            }
                            ${conditionsJoin ? `WHERE ${conditionsJoin} ` : ""}
                            LIMIT ? OFFSET ?`,
          [limit, offset]
        );
      } else {
        [tripPlanners] = await pool.query(
          `SELECT * FROM trip_planner 
                        ${
                          filter2 &&
                          (filter2 === "1" ||
                            filter2 === "2" ||
                            filter2 === "3")
                            ? `LEFT JOIN popular_recommend_trip ON
                            popular_recommend_trip.trip_planner_id = trip_planner.trip_planner_id
                        `
                            : ""
                        }
                        ${
                          month || tripplanner_type
                            ? `LEFT JOIN popular_trip ON
                            popular_trip.trip_planner_id = trip_planner.trip_planner_id
                        `
                            : ""
                        }
                        ${conditionsJoin ? `WHERE ${conditionsJoin} ` : ""}
                        `
        );
      }

      // If no trip planners are found, return early
      if (tripPlanners.length === 0) {
        return res.json({ rows: [] });
      }

      const tripPlannerIds = tripPlanners.map((tp) => tp.trip_planner_id);

      // Fetch all related trip_planner_list, trip_planner_list_detail, and trip_planner_product in parallel
      let [
        tripPlannerLists,
        tripPlannerListDetails,
        tripPlannerPopularProducts,
        tripPlannerProducts,
        tripPlannerProductOther,
      ] = await Promise.all([
        pool.query(
          "SELECT * FROM trip_planner_list WHERE trip_planner_id IN (?)",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_list_detail WHERE trip_planner_list_id IN (SELECT trip_planner_list_id FROM trip_planner_list WHERE trip_planner_id IN (?))",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_popular_product WHERE trip_planner_id IN (?)",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_product WHERE trip_planner_list_id IN (SELECT trip_planner_list_id FROM trip_planner_list WHERE trip_planner_id IN (?))",
          [tripPlannerIds]
        ),
        pool.query(
          "SELECT * FROM trip_planner_product_other WHERE trip_planner_id IN (?)",
          [tripPlannerIds]
        ),
      ]);

      // console.log(tripPlannerProductOther)

      // Fetch all relevant province_trip records
      const provinceTripIds = [
        ...new Set(tripPlannerLists[0].map((list) => list.province_trip_id)),
      ];
      const [provinceTrips] = await pool.query(
        "SELECT * FROM province_trip WHERE province_trip_id IN (?)",
        [provinceTripIds]
      );
      tripPlannerLists[0].forEach((list) => {
        list.trip_planner_list_province = provinceTrips.find(
          (province) => province.province_trip_id === list.province_trip_id
        );
      });

      // Fetch associated products and plans in parallel
      const productIds = [
        ...new Set(
          tripPlannerProducts[0].map((product) => product.products_id)
        ),
      ];
      const productsPlansIds = [
        ...new Set(
          tripPlannerProducts[0].map((product) => product.products_plans_id)
        ),
      ];

      let products, productsPlans;
      if (productIds.length > 0 && productsPlansIds.length > 0) {
        [products, productsPlans] = await Promise.all([
          pool.query(
            "SELECT products.*, product_cover_img.*, popular_products.popular_product_id AS popular_product_id FROM products JOIN product_cover_img ON product_cover_img.products_id = products.products_id LEFT JOIN popular_products ON popular_products.products_id = products.products_id WHERE products.products_id IN (?)",
            [productIds]
          ),
          pool.query(
            "SELECT * FROM products_plans WHERE products_plans_id IN (?)",
            [productsPlansIds]
          ),
        ]);
      }

      // Fetch associated popular products and plans in parallel
      const popularProductIds = [
        ...new Set(
          tripPlannerPopularProducts[0].map((product) => product.products_id)
        ),
      ];
      const popularProductsPlansIds = [
        ...new Set(
          tripPlannerPopularProducts[0].map(
            (product) => product.products_plans_id
          )
        ),
      ];

      let popularProducts, popularProductsPlans;
      if (popularProductIds.length > 0 && popularProductsPlansIds.length > 0) {
        [popularProducts, popularProductsPlans] = await Promise.all([
          pool.query(
            "SELECT products.*, product_cover_img.*, popular_products.popular_product_id AS popular_product_id FROM products JOIN product_cover_img ON product_cover_img.products_id = products.products_id LEFT JOIN popular_products ON popular_products.products_id = products.products_id WHERE products.products_id IN (?)",
            [popularProductIds]
          ),
          pool.query(
            "SELECT * FROM products_plans WHERE products_plans_id IN (?)",
            [popularProductsPlansIds]
          ),
        ]);
      }

      // Fetch associated products other and plans in parallel
      const productOtherIds = [
        ...new Set(
          tripPlannerProductOther[0].map(
            (product_other) => product_other.products_id
          )
        ),
      ];
      const productsPlansOtherIds = [
        ...new Set(
          tripPlannerProductOther[0].map(
            (product_other) => product_other.products_plans_id
          )
        ),
      ];

      let products_other, productsPlans_other;
      if (productOtherIds.length > 0 && productsPlansOtherIds.length > 0) {
        [products_other, productsPlans_other] = await Promise.all([
          pool.query("SELECT * FROM products WHERE products_id IN (?)", [
            productOtherIds,
          ]),

          pool.query(
            "SELECT * FROM products_plans WHERE products_plans_id IN (?)",
            [productsPlansOtherIds]
          ),
        ]);

        products_other = await Promise.all(
          products_other.map(async (array, index) => {
            let result = array;
            if (index === 0) {
              result = await Promise.all(
                array.map(async (product_other) => {
                  let products;
                  if (product_other.source === "vacay") {
                    const [vacayProducts] = await pool.query(
                      `SELECT * FROM products 
                                    JOIN product_cover_img ON product_cover_img.products_id = products.products_id
                                    WHERE products.products_id = ?`,
                      [product_other.products_id]
                    );
                    products = vacayProducts[0];
                  } else if (product_other.source === "airalo") {
                    const [airaloProducts] = await pool.query(
                      `SELECT products.*, arl_operators.*, arl_countries.title AS country_name 
                                    FROM products 
                                    JOIN arl_countries ON arl_countries.id = products.id_api  
                                    JOIN arl_operators ON arl_operators.id = products.id_api  
                                    WHERE products.products_id = ?`,
                      [product_other.products_id]
                    );
                    products = airaloProducts[0];
                  }

                  return products;
                })
              );
            }

            return result;
          })
        );

        productsPlans_other = await Promise.all(
          productsPlans_other.map(async (array, index) => {
            let result = array;
            if (index === 0) {
              result = await Promise.all(
                array.map(async (product_plan_other) => {
                  let products_plans;
                  if (product_plan_other.vacay_plans_id) {
                    const [vacayProductPlan] = await pool.query(
                      ` SELECT products_plans.*, vc_packages.supported_countries AS supported_countries, vc_packages.data_details AS data_details FROM products_plans
                                    JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                                    WHERE products_plans_id = ?`,
                      [product_plan_other.products_plans_id]
                    );
                    products_plans = vacayProductPlan[0];
                  } else if (product_plan_other.airalo_plans_id === "airalo") {
                    const [airaloProductPlan] = await pool.query(
                      ` SELECT products_plans.*, arl_packages.day AS package_day, arl_packages.data AS package_data  
                                    FROM products_plans
                                    JOIN arl_packages ON arl_packages.pk_id = products_plans.airalo_plans_id
                                    WHERE products_plans_id = ?`,
                      [product_plan_other.products_plans_id]
                    );
                    products_plans = airaloProductPlan[0];
                  }

                  return products_plans;
                })
              );
            }

            return result;
          })
        );
      }

      // Map related data to the main trip planners
      tripPlanners = await Promise.all(
        tripPlanners.map(async (tripPlanner) => {
          tripPlanner.trip_planner_list = tripPlannerLists[0].filter(
            (list) => list.trip_planner_id === tripPlanner.trip_planner_id
          );

          tripPlanner.trip_planner_list.forEach((list, index) => {
            list.trip_planner_list_detail = tripPlannerListDetails.filter(
              (detail) =>
                detail.trip_planner_list_id === list.trip_planner_list_id
            );
            list.trip_planner_product = tripPlannerProducts[0].filter(
              (product) =>
                product.trip_planner_list_id === list.trip_planner_list_id
            );
            list.trip_planner_product_other = tripPlannerProductOther[0].filter(
              (product_other) =>
                product_other.trip_planner_id === list.trip_planner_id
            );

            // Add only for the first list
            if (index === 0) {
              list.trip_planner_popular_product =
                tripPlannerPopularProducts[0].filter(
                  (product) => product.trip_planner_id === list.trip_planner_id
                );
            } else {
              list.trip_planner_popular_product = [];
            }

            // Map related product data
            list.trip_planner_product.forEach((product) => {
              product.product = products[0].find(
                (p) => parseInt(p.products_id) === parseInt(product.products_id)
              );
              product.products_plans = productsPlans[0].find(
                (plan) =>
                  parseInt(plan.products_plans_id) ===
                  parseInt(product.products_plans_id)
              );
            });

            // Map related popular product data
            list.trip_planner_popular_product.forEach((product) => {
              product.product = popularProducts[0].find(
                (p) => parseInt(p.products_id) === parseInt(product.products_id)
              );
              product.products_plans = popularProductsPlans[0].find(
                (plan) =>
                  parseInt(plan.products_plans_id) ===
                  parseInt(product.products_plans_id)
              );
            });

            // Map related other products data
            list.trip_planner_product_other.forEach((product_other) => {
              product_other.product = products_other[0].find(
                (p) =>
                  parseInt(p.products_id) ===
                  parseInt(product_other.products_id)
              );
              product_other.products_plans = productsPlans_other[0].find(
                (plan) =>
                  parseInt(plan.products_plans_id) ===
                  parseInt(product_other.products_plans_id)
              );
            });
          });

          // Update products and popular products for "jtr"
          const result = await Promise.all(
            tripPlanner.trip_planner_list.map(async (e) => {
              const updatedProducts = await Promise.all(
                e.trip_planner_product.map(async (product) => {
                  let products_plans = product.products_plans;
                  if (product.products_plans_id === "jtr") {
                    const [rows] = await pool.query(
                      `SELECT * FROM products_plans WHERE products_id = ? AND day = CURDATE()`,
                      [product.products_id]
                    );
                    products_plans = rows[0];
                  }
                  return { ...product, products_plans };
                })
              );

              const updatedPopularProducts = await Promise.all(
                e.trip_planner_popular_product.map(async (product) => {
                  let products_plans = product.products_plans;
                  if (product.products_plans_id === "jtr") {
                    const [rows] = await pool.query(
                      `SELECT * FROM products_plans WHERE products_id = ? AND day = CURDATE()`,
                      [product.products_id]
                    );
                    products_plans = rows[0];
                  }
                  return { ...product, products_plans };
                })
              );

              return {
                ...e,
                trip_planner_product: updatedProducts,
                trip_planner_popular_product: updatedPopularProducts,
              };
            })
          );

          // Group and reverse data
          const groupedData = result.reduce((acc, item) => {
            if (!acc[item.province_trip_id]) {
              acc[item.province_trip_id] = [];
            }
            acc[item.province_trip_id].push(item);
            return acc;
          }, {});

          tripPlanner.trip_planner_list = Object.values(groupedData).flatMap(
            (group) => group.reverse()
          );

          return tripPlanner;
        })
      );

      //Fetching country Image
      const japan = 113;
      const [japanImagePath] = await pool.query(
        "SELECT * FROM country WHERE country_id = ?",
        [japan]
      );

      //Managing the data
      const trip_planner_list = tripPlanners.map((value, index) => {
        const detailSum = value.trip_planner_list
          .map((value) => {
            const detailSum = value.trip_planner_list_detail
              .map((detail) => {
                let product_price;
                if (detail.tourism_trip) {
                  product_price = detail.tourism_trip.price;
                } else if (value.hotel_trip) {
                  product_price = value.hotel_trip.price_end;
                } else {
                  product_price = 0;
                }
                return parseFloat(product_price);
              })
              .reduce((acc, curr) => acc + curr, 0);

            return detailSum;
          })
          .reduce((acc, curr) => acc + curr, 0);

        const products_sum = value.trip_planner_list
          .map((value) => value.trip_planner_product)
          .flat()
          .map((value) => {
            let result;
            if (value.product) {
              if (
                value.product.promotion_start_date &&
                value.product.promotion_start_time &&
                value.product.promotion_end_date &&
                value.product.promotion_end_time &&
                isPromotionActive(
                  value.product.promotion_start_date,
                  value.product.promotion_start_time,
                  value.product.promotion_end_date,
                  value.product.promotion_end_time
                )
              ) {
                result = value;
              } else {
                result = {
                  ...value,
                  products_plans: {
                    ...value.products_plans,
                    flash_sale_price: 0.0,
                  },
                };
              }
            } else {
              result = value;
            }

            return result;
          })
          .map((value) => {
            let product_price = 0;
            if (value.products_plans) {
              if (parseFloat(value.products_plans.flash_sale_price) > 0) {
                product_price = value.products_plans.flash_sale_price;
              } else if (parseFloat(value.products_plans.price) > 0) {
                product_price = value.products_plans.price;
              } else {
                product_price = value.products_plans.initial_price;
              }
            }
            return parseFloat(product_price);
          })
          .reduce((acc, curr) => acc + curr, 0);

        const popular_products_sum = value.trip_planner_list
          .map((value) => value.trip_planner_popular_product)
          .flat()
          .map((value) => {
            let result;
            if (value.product) {
              if (
                value.product.promotion_start_date &&
                value.product.promotion_start_time &&
                value.product.promotion_end_date &&
                value.product.promotion_end_time &&
                isPromotionActive(
                  value.product.promotion_start_date,
                  value.product.promotion_start_time,
                  value.product.promotion_end_date,
                  value.product.promotion_end_time
                )
              ) {
                result = value;
              } else {
                result = {
                  ...value,
                  products_plans: {
                    ...value.products_plans,
                    flash_sale_price: 0.0,
                  },
                };
              }
            } else {
              result = value;
            }

            return result;
          })
          .map((value) => {
            let product_price = 0;
            if (value.products_plans) {
              if (parseFloat(value.products_plans.flash_sale_price) > 0) {
                product_price = value.products_plans.flash_sale_price;
              } else if (parseFloat(value.products_plans.price) > 0) {
                product_price = value.products_plans.price;
              } else {
                product_price = value.products_plans.initial_price;
              }
            }
            return parseFloat(product_price);
          })
          .reduce((acc, curr) => acc + curr, 0);

        const productSum = products_sum + popular_products_sum;

        const productOtherSum = value.trip_planner_list
          .map((value) => value.trip_planner_product_other)
          .flat()
          .reduce((acc, current) => {
            const isAlreadyAdded = acc.find(
              (item) =>
                item.trip_planner_product_other_id ===
                current.trip_planner_product_other_id
            );
            if (!isAlreadyAdded) {
              acc.push(current);
            }
            return acc;
          }, [])
          .map((value) => {
            let product_price = 0;
            if (value.products_plans) {
              if (parseFloat(value.products_plans.flash_sale_price) > 0) {
                product_price = value.products_plans.flash_sale_price;
              } else if (parseFloat(value.products_plans.price) > 0) {
                product_price = value.products_plans.price;
              } else {
                product_price = value.products_plans.initial_price;
              }
            }
            return parseFloat(product_price);
          })
          .reduce((acc, curr) => acc + curr, 0);

        // console.log("product sum :", productSum)

        const listsum = { detailSum, productSum: productSum + productOtherSum };

        const checkProvince =
          value.trip_planner_list
            .map((list) => list.province_trip_id)
            .filter(
              (province_id) =>
                province_id === value.trip_planner_list[0].province_trip_id
            ).length === value.trip_planner_list.length;

        const bannerImage = checkProvince
          ? `https://api.japanallpass.com/images2/${value.trip_planner_list[0]?.trip_planner_list_province?.image_path}`
          : `https://api.japanallpass.com/images2/${japanImagePath[0].country_image}`;

        return { ...value, sum_price: listsum, bannerImage };
      });

      // Send the result back in JSON format
      res.json({ rows: trip_planner_list });
    } catch (error) {
      console.error("Error getting recommended trips:", error);
      res.status(500).json({ error: "Failed to fetch recommended trips." });
    }
  },
  allTripplannerProductsFilterCount: async (req, res) => {
    try {
      const { month, tripplanner_type, filter1, filter2 } = req.query;

      //WHERE process according to the filter data
      let condition = [];
      let conditionsJoin = null;
      if (month || tripplanner_type) {
        if (month && !tripplanner_type) {
          let monthArray = month.split(",");
          monthArray = await Promise.all(
            monthArray.map(async (item) => `popular_trip.month = ${item}`)
          );
          monthArray = monthArray.join(" OR ");
          condition.push(monthArray);
        } else if (!month && tripplanner_type) {
          let tripplannerTypeArray = tripplanner_type.split(",");
          tripplannerTypeArray = await Promise.all(
            tripplannerTypeArray.map(
              async (item) => `popular_trip.type_name = '${item}'`
            )
          );
          tripplannerTypeArray = tripplannerTypeArray.join(" OR ");
          condition.push(tripplannerTypeArray);
        } else {
          let monthArray = month.split(",");
          monthArray = await Promise.all(
            monthArray.map(async (item) => `popular_trip.month = ${item}`)
          );
          monthArray = monthArray.join(" OR ");

          let tripplannerTypeArray = tripplanner_type.split(",");
          tripplannerTypeArray = await Promise.all(
            tripplannerTypeArray.map(
              async (item) => `popular_trip.type_name = '${item}'`
            )
          );
          tripplannerTypeArray = tripplannerTypeArray.join(" OR ");
          condition.push(`(${monthArray}) AND (${tripplannerTypeArray})`);
        }
      }

      if (filter2 && (filter2 === "1" || filter2 === "2" || filter2 === "3")) {
        let data = [
          {
            id: "1",
            label: "แผนทริป JAPANALLPASS แนะนำ",
          },
          {
            id: "2",
            label: "แผนทริป JAPANALLPASS ยอดนิยม",
          },
          {
            id: "3",
            label: "แผนทริปเที่ยวรอบฟูจิ",
          },
        ];
        data = data.filter((item) => item.id === filter2);
        if (data && data.length > 0) {
          condition.push(
            `popular_recommend_trip.type_name = '${data[0].label}'`
          );
        }
      }

      if (condition && condition.length > 0) {
        conditionsJoin = condition.join(" AND ");
      }

      // Check if limit and page are provided
      const [tripPlanners_count] = await pool.query(
        `SELECT COUNT(*) AS total_number FROM trip_planner 
                        ${
                          filter2 &&
                          (filter2 === "1" ||
                            filter2 === "2" ||
                            filter2 === "3")
                            ? `LEFT JOIN popular_recommend_trip ON
                            popular_recommend_trip.trip_planner_id = trip_planner.trip_planner_id
                        `
                            : ""
                        }
                        ${
                          month || tripplanner_type
                            ? `LEFT JOIN popular_trip ON
                            popular_trip.trip_planner_id = trip_planner.trip_planner_id
                        `
                            : ""
                        }
                        ${conditionsJoin ? `WHERE ${conditionsJoin} ` : ""}
                        `
      );

      res.json({
        products: tripPlanners_count,
      });
    } catch (error) {}
  },
  getTripUserItineraryById: async (req, res) => {
    try {
      // ดึงค่า trip_user_itinerary_id จาก URL parameters
      const trip_user_itinerary_id = parseInt(req.params.id, 10); // แปลงให้เป็นตัวเลข (INT)
  
      // ตรวจสอบว่าได้ค่าหรือไม่
      // console.log('Received trip_user_itinerary_id:', trip_user_itinerary_id);
  
      if (isNaN(trip_user_itinerary_id)) {
        return res.status(400).json({ message: 'Invalid ID format' });
      }
  
      const tripQuery = `
          SELECT * FROM trip_user_itineraries
          WHERE trip_user_itinerary_id = ?
      `;
      const tripValues = [trip_user_itinerary_id]; // ค่าที่จะถูกใส่ใน query
  
      // ใช้ pool.query ในการดึงข้อมูล
      const [tripDetails] = await pool.query(tripQuery, tripValues);
  
      // ตรวจสอบว่ามีข้อมูลหรือไม่
      if (tripDetails.length === 0) {
        return res.status(404).json({ message: 'Trip user itinerary not found' });
      }
  
      // ส่งข้อมูล trip user itinerary ที่ดึงมา
      return res.status(200).json(tripDetails);
    } catch (error) {
      console.error("Error fetching trip user itinerary:", error);
      return res.status(500).json({ message: 'Internal Server Error', error: error.message });
    }
  }
  
  
  
};


module.exports = tripplannerController;
