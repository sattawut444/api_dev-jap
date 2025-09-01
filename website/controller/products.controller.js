const pool = require("../../database/index");
const moment = require("moment");
const xml2js = require("xml2js");
const axios = require("axios");
const slugify = require("slugify");
const removeDiacritics = require("diacritics").remove;

function createSlug(productName) {
  // Remove diacritics and convert to lower case
  let slug = removeDiacritics(productName).toLowerCase();

  // Replace spaces and invalid characters with hyphens
  slug = slug
    .replace(/[^a-z0-9ก-๙\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

  return slug;
}
const convertString = (value) => {
  if (typeof value !== "string") return value;
  let StrignHtmlValue = value;
  StrignHtmlValue = StrignHtmlValue.replaceAll("https://api.nooxs.com", "https://api.japanallpass.com");
  StrignHtmlValue = StrignHtmlValue.replaceAll("https://backoffice.nooxs.com", "https://backoffice.japanallpass.com")
  const backofficePath = StrignHtmlValue.includes("https://backoffice.japanallpass.com") ? "https://backoffice.japanallpass.com" : "https://backofficedev.japanallpass.com";
  const imageBackOffice = backofficePath === "https://backoffice.japanallpass.com" ? "https://api.japanallpass.com/images2" : "https://apidev.japanallpass.com/images";
  if (!backofficePath || !StrignHtmlValue.includes(backofficePath)) return value;
  const regex = new RegExp(backofficePath, "g");
  const updatedValue = StrignHtmlValue.replace(regex, imageBackOffice);
  return updatedValue;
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
        : "0.00";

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
          "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
          [first_product_in_combo_JTR[0].products_id]
        );
      } else {
        [rows6] = await pool.query(
          "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
          [row.products_id]
        );
      }
    } else {
      [rows6] = await pool.query(
        "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
        [row.products_id]
      );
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
        //console.log(startDate)
        //console.log(endDate)
        //console.log(currentDate)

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
    row.scores = scores;
  }

  return rows;
};
const getProductDetailDataMoreFlashsale = async (value) => {
  const productInFlashsale = value;
  for (const row of productInFlashsale) {
    let rows6;
    if (row.source === "comboJTR") {
      const [first_product_in_combo_JTR] = await pool.query(
        `SELECT products_id FROM products_group_combo_list WHERE list_products_id = ?`,
        [row.products_id]
      );
      if (first_product_in_combo_JTR[0]) {
        [rows6] = await pool.query(
          "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
          [first_product_in_combo_JTR[0].products_id]
        );
      } else {
        [rows6] = await pool.query(
          "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
          [row.products_id]
        );
      }
    } else {
      [rows6] = await pool.query(
        "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
        [row.products_id]
      );
    }

    row.product_params = row.product_params;
    // Safely check if `rows6` has results before accessing fields
    if (rows6.length > 0) {
      let diffDay = moment(new Date()).diff(
        moment(rows6[0].updated_at),
        "days"
      );
      if (rows6[0].price === "0.00" || rows6[0].price === "0" || diffDay > 7) {
        row.product_price = rows6[0].initial_price;
      } else {
        row.product_price = rows6[0].price;
      }

      row.flash_sale_price = [];
      if (rows6.length > 1) {
        rows6.map((rowForRows6, index) => {
          row.flash_sale_price[index] = rowForRows6.flash_sale_price;
        });

        let prices = row.flash_sale_price.map((price) => parseFloat(price)); // Convert strings to numbers
        prices = prices.filter((price) => price !== 0);
        if (prices.length > 0) {
          let minPrice = Math.min(...prices);
          row.flash_sale_min_price = minPrice;

          const flash_sale_min_price_product_plan = rows6.filter((product) => {
            return (
              parseFloat(product.flash_sale_price) ===
              parseFloat(row.flash_sale_min_price)
            );
          });
          if (
            (flash_sale_min_price_product_plan.length > 0 &&
              flash_sale_min_price_product_plan[0].price === "0.00") ||
            flash_sale_min_price_product_plan[0].price === "0" ||
            diffDay > 7
          ) {
            row.product_price =
              flash_sale_min_price_product_plan[0].initial_price;
          } else {
            row.product_price = flash_sale_min_price_product_plan[0].price;
          }
        } else {
          row.flash_sale_min_price = 0;
        }
      } else {
        row.flash_sale_price[0] = rows6[0].flash_sale_price;
        row.flash_sale_min_price = rows6[0].flash_sale_price;
      }
    } else {
      // Set to null if no matching plan found
      row.initial_price = null;
      row.price = null;
    }

    //Check no of each product that got sold out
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

    // Original timestamps (assuming they are already Date objects)
    const promotionStartDate = new Date(row.promotion_start_date);
    const promotionEndDate = new Date(row.promotion_end_date);

    function formatToThaiDDMMYYYY(date) {
      const thaiOptions = {
        timeZone: "Asia/Bangkok",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      };
      return new Intl.DateTimeFormat("th-TH", thaiOptions).format(date);
    }

    // Convert dates to Thai timezone and format
    const thaiTimezoneStart = formatToThaiDDMMYYYY(promotionStartDate);
    const thaiTimezoneEnd = formatToThaiDDMMYYYY(promotionEndDate);
    row.formattedStartdate = thaiTimezoneStart;
    row.formattedEnddate = thaiTimezoneEnd;

    const originalStarttime = row.promotion_start_time;
    const starttimeParts = originalStarttime.split(":");
    const formattedStarttime = `${starttimeParts[0]}:${starttimeParts[1]}`;
    row.formattedStarttime = formattedStarttime;

    const originalEndtime = row.promotion_end_time;
    const endtimeParts = originalEndtime.split(":");
    const formattedEndtime = `${endtimeParts[0]}:${endtimeParts[1]}`;
    row.formattedEndtime = formattedEndtime;

    //Check Product Popular
    const [rowsCheckPopupar] = await pool.query(
      "SELECT * FROM popular_products WHERE products_id = ?",
      [row.products_id]
    );
    if (rowsCheckPopupar[0]) {
      row.status_popular = 1;
    }

    //ตรวจสอบว่าสินค้าได้กี่คะแนน
    const scores = await getProductScores(row.products_id);
    if (scores) {
      row.scores = scores;
    }
  }

  return productInFlashsale;
};

const productController = {
  getProducsAll: async (req, res) => {
    try {
      const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
      const limit = parseInt(req.query.limit) || null; // Default to 10 items per page if not provided
      const offset = (page - 1) * limit;

      let rows = [];
      if (page && limit) {
        [rows] = await pool.query(
          `SELECT * FROM products 
                    WHERE products.status = 1 
                    AND products.status_confirm = 1 
                    AND products.source NOT IN (?, ?)
                    LIMIT ? OFFSET ?`,
          ["airalo", "vacay", limit, offset]
        );
      } else {
        [rows] = await pool.query(
          `SELECT * FROM products 
                    WHERE products.status = 1 
                    AND products.status_confirm = 1 
                    AND products.source NOT IN (?, ?)
                    `,
          ["airalo", "vacay"]
        );
      }

      for (const item of rows) {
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
      const sum_rows = await getProductDetailDataMore(rows);

      res.json({
        data: sum_rows,
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  getProductsAllCount: async (req, res) => {
    try {
      let [rows] = await pool.query(
        `SELECT * FROM products 
                WHERE products.status = 1 AND products.status_confirm = 1 AND products.source != ? AND products.source != ? `,
        ["airalo", "vacay"]
      );
      const count = [...rows];
      const data = [{ product_count: count.length }];

      res.json({
        data: data,
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  getProductsSlug: async (req, res) => {
    try {
      if (!req.params.slug) {
        console.error("Slug is undefined");
        return res.status(400).send("Bad Request: Slug parameter is missing");
      }
      const attractionList =[]
      let slug = req.params.slug;

      let [rows] = await pool.query(
        "SELECT * FROM products WHERE product_params = ? AND status = 1 AND status_confirm = 1",
        [slug]
      );

      if(rows[0].source === 'attraction'){
        const [rows1] = await pool.query(
          "SELECT location FROM attraction WHERE attraction_id = ?",
          [rows[0].id_api]
        );

        if(rows1[0].location){
          rows[0].location = rows1[0].location;
        }else{
          rows[0].location = null;
        }
      }
      if (rows.length === 0) {
        return res.status(404).send("Product not found");
      }

      const promotionStartDate = moment(rows[0].promotion_start_date).format(
        "YYYY-MM-DD"
      );
      const promotionStartTime = rows[0].promotion_start_time;

      const promotionEndDate = moment(rows[0].promotion_end_date).format(
        "YYYY-MM-DD"
      );
      const promotionEndTime = rows[0].promotion_end_time;

      if (promotionStartDate && promotionStartTime) {
        const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
        rows[0].promotion_start_datetime = moment(
          startDateTime,
          moment.ISO_8601
        ).format("YYYY-MM-DDTHH:mm:ss");
      } else {
        rows[0].promotion_start_datetime = null;
      }

      if (promotionEndDate && promotionEndTime) {
        const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
        rows[0].promotion_end_datetime = moment(
          endDateTime,
          moment.ISO_8601
        ).format("YYYY-MM-DDTHH:mm:ss");
      } else {
        rows[0].promotion_end_datetime = null;
      }

      const productId = rows[0].products_id;
      const type_form = rows[0].type_form_linktivity;

      const [rows2] = await pool.query(
        "SELECT * FROM products_about_us WHERE products_id = ?",
        [productId]
      );
      const [rows3] = await pool.query(
        "SELECT * FROM products_desciptionimg WHERE products_id = ?",
        [productId]
      );
      const [rows4] = await pool.query(
        "SELECT * FROM products_contact WHERE products_id = ?",
        [productId]
      );
      const [rows5] = await pool.query(
        "SELECT * FROM products_highlightimg WHERE products_id = ?",
        [productId]
      );

      const [rows6] = await pool.query(
        `SELECT products_plans_id, products_id, linktivity_plans_id, nta_plans_id, product_no, day, name, json_data, 
        initial_price, price, flash_sale_price,promotion_type,status,usage_limit
        FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC`,
        [productId]
      );
      const [rows7] = await pool.query(
        "SELECT * FROM products_special_offer WHERE products_id = ?",
        [productId]
      );
      const [rows8] = await pool.query(
        "SELECT * FROM products_voucher_note WHERE products_id = ?",
        [productId]
      );
      const [rows9] = await pool.query(
        "SELECT * FROM product_cover_img WHERE products_id = ?",
        [productId]
      );
      const [rows10] = await pool.query(
        "SELECT * FROM form_product WHERE form_product_id = ?",
        [type_form]
      );
      // เพิ่ม Status ของ Promotion ที่จะใช้งาน
        const [rows11] = await pool.query(
          `SELECT 
            p.products_id AS products_id,
            COALESCE(
                NULLIF(pp.promotion_type, 'none'),  
                NULLIF(p.promotion_type, 'none'),
                'none'
            ) AS final_promotion,
            CASE
                WHEN pp.promotion_type != 'none' THEN 'plan'
                WHEN pp.promotion_type = 'none' AND p.promotion_type != 'none' THEN 'product'
                ELSE 'none'
            END AS promotion_source
          FROM products p
          LEFT JOIN products_plans pp ON p.products_id = pp.products_id
          WHERE p.products_id = ?
          GROUP BY p.products_id`,
          [productId]
        );

      if (rows6.length > 0) {
        rows[0].price_start = rows6[0].price;
        for (const item of rows6) {
          const [row12] = await pool.query(
            `SELECT * FROM attraction_list WHERE 	products_plans_id = ?`,
            [item.products_plans_id]
          );
          if (row12.length > 0) {
            attractionList.push(row12);
          }
        }
        rows6.forEach((item, idx) => {
          item.attraction_list = attractionList[idx] || [];
        });
      } else {
        rows[0].price_start = null; // Or some default value
      }
      // คำนวนราคา Product Price ----------
      const now = moment();
      for (let i = 0; i < rows6.length; i++) {
        let product = rows6[i];
        let diffDay = moment(new Date()).diff(
          moment(product.updated_at),
          "days"
        );
        let isPromotionPeriod =
          rows[0].promotion_start_datetime &&
          rows[0].promotion_end_datetime &&
          now.isBetween(
            rows[0].promotion_start_datetime,
            rows[0].promotion_end_datetime
          );

        if (isPromotionPeriod && product.flash_sale_price > 0) {
          product.product_price = product.flash_sale_price;
        } else {
          if (
            product.price === "0.00" ||
            product.price === "0" ||
            diffDay > 7
          ) {
            product.product_price = product.initial_price;
          } else {
            product.product_price = product.price;
          }
        }
      }
      
      const data = {
        products: rows.map((item)=>(
          {...item, 
            desciption_name: convertString(item.desciption_name), 
            highlight_name: convertString(item.highlight_name),
            about_us_name: convertString(item.about_us_name),
            special_offer_name: convertString(item.special_offer_name),
            voucher_note_name: convertString(item.voucher_note_name),
            contact_name: convertString(item.contact_name),
            product_return_name: convertString(item.product_return_name),
            product_return_policy_name: convertString(item.product_return_policy_name),
          }
        )),
        products_about_us: rows2,
        products_desciptionimg: rows3,
        products_contact: rows4,
        products_highlightimg: rows5,
        products_plans: rows6,
        products_special_offer: rows7,
        products_voucher_note: rows8,
        product_cover_img: rows9,
        form: rows10,
        promotion_source: rows11,
     
      }

      res.json({
        data: data
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  getProductsId: async (req, res) => {
    try {
      if (!req.params.id) {
        console.error("Product id is undefined");
        return res.status(400).send("Bad Request: id parameter is missing");
      }

      let id = req.params.id;

      let [rows] = await pool.query(
        "SELECT * FROM products WHERE products_id = ?",
        [id]
      );
      if (rows.length === 0) {
        return res.status(404).send("Product not found");
      }

      const promotionStartDate = moment(rows[0].promotion_start_date).format(
        "YYYY-MM-DD"
      );
      const promotionStartTime = rows[0].promotion_start_time;

      const promotionEndDate = moment(rows[0].promotion_end_date).format(
        "YYYY-MM-DD"
      );
      const promotionEndTime = rows[0].promotion_end_time;

      if (promotionStartDate && promotionStartTime) {
        const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
        rows[0].promotion_start_datetime = moment(
          startDateTime,
          moment.ISO_8601
        ).format("YYYY-MM-DDTHH:mm:ss");
      } else {
        rows[0].promotion_start_datetime = null;
      }

      if (promotionEndDate && promotionEndTime) {
        const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
        rows[0].promotion_end_datetime = moment(
          endDateTime,
          moment.ISO_8601
        ).format("YYYY-MM-DDTHH:mm:ss");
      } else {
        rows[0].promotion_end_datetime = null;
      }

      const productId = rows[0].products_id;
      const type_form = rows[0].type_form_linktivity;

      const [rows2] = await pool.query(
        "SELECT * FROM products_about_us WHERE products_id = ?",
        [productId]
      );
      const [rows3] = await pool.query(
        "SELECT * FROM products_desciptionimg WHERE products_id = ?",
        [productId]
      );
      const [rows4] = await pool.query(
        "SELECT * FROM products_contact WHERE products_id = ?",
        [productId]
      );
      const [rows5] = await pool.query(
        "SELECT * FROM products_highlightimg WHERE products_id = ?",
        [productId]
      );
      const [rows6] = await pool.query(
        "SELECT products_plans_id, products_id, linktivity_plans_id, nta_plans_id, product_no, day, name, json_data, initial_price, price, flash_sale_price FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
        [productId]
      );
      const [rows7] = await pool.query(
        "SELECT * FROM products_special_offer WHERE products_id = ?",
        [productId]
      );
      const [rows8] = await pool.query(
        "SELECT * FROM products_voucher_note WHERE products_id = ?",
        [productId]
      );
      const [rows9] = await pool.query(
        "SELECT * FROM product_cover_img WHERE products_id = ?",
        [productId]
      );
      const [rows10] = await pool.query(
        "SELECT * FROM form_product WHERE form_product_id = ?",
        [type_form]
      );

      if (rows6.length > 0) {
        rows[0].price_start = rows6[0].price;
      } else {
        rows[0].price_start = null; // Or some default value
      }
      // คำนวนราคา Product Price ----------
      const now = moment();
      for (let i = 0; i < rows6.length; i++) {
        let product = rows6[i];
        let diffDay = moment(new Date()).diff(
          moment(product.updated_at),
          "days"
        );
        let isPromotionPeriod =
          rows[0].promotion_start_datetime &&
          rows[0].promotion_end_datetime &&
          now.isBetween(
            rows[0].promotion_start_datetime,
            rows[0].promotion_end_datetime
          );

        if (isPromotionPeriod && product.flash_sale_price > 0) {
          product.product_price = product.flash_sale_price;
        } else {
          if (
            product.price === "0.00" ||
            product.price === "0" ||
            diffDay > 7
          ) {
            product.product_price = product.initial_price;
          } else {
            product.product_price = product.price;
          }
        }
      }
  
      res.json({
        data: {
          products: rows,
          products_about_us: rows2,
          products_desciptionimg: rows3,
          products_contact: rows4,
          products_highlightimg: rows5,
          products_plans: rows6,
          products_special_offer: rows7,
          products_voucher_note: rows8,
          product_cover_img: rows9,
          form: rows10,
        },
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  ProductsView: async (req, res) => {
    try {
      if (!req.params.id) {
        console.error("req.params.id is undefined");
        return res.status(400).send("Bad Request: id parameter is missing");
      }

      let id = req.params.id;

      let [rows] = await pool.query(
        "SELECT * FROM products WHERE product_params = ?",
        [id]
      );

      if (rows.length === 0) {
        return res.status(404).send("Product not found");
      }

      const promotionStartDate = moment(rows[0].promotion_start_date).format(
        "YYYY-MM-DD"
      );
      const promotionStartTime = rows[0].promotion_start_time;

      const promotionEndDate = moment(rows[0].promotion_end_date).format(
        "YYYY-MM-DD"
      );
      const promotionEndTime = rows[0].promotion_end_time;

      if (promotionStartDate && promotionStartTime) {
        const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
        rows[0].promotion_start_datetime = moment(
          startDateTime,
          moment.ISO_8601
        ).format("YYYY-MM-DDTHH:mm:ss");
      } else {
        rows[0].promotion_start_datetime = null;
      }

      if (promotionEndDate && promotionEndTime) {
        const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
        rows[0].promotion_end_datetime = moment(
          endDateTime,
          moment.ISO_8601
        ).format("YYYY-MM-DDTHH:mm:ss");
      } else {
        rows[0].promotion_end_datetime = null;
      }

      const productId = rows[0].products_id;
      const type_form = rows[0].type_form_linktivity;

      const [rows2] = await pool.query(
        "SELECT * FROM products_about_us WHERE products_id = ?",
        [productId]
      );
      const [rows3] = await pool.query(
        "SELECT * FROM products_desciptionimg WHERE products_id = ?",
        [productId]
      );
      const [rows4] = await pool.query(
        "SELECT * FROM products_contact WHERE products_id = ?",
        [productId]
      );
      const [rows5] = await pool.query(
        "SELECT * FROM products_highlightimg WHERE products_id = ?",
        [productId]
      );
      const [rows6] = await pool.query(
        "SELECT products_plans_id, products_id, linktivity_plans_id, nta_plans_id, product_no, day, name, json_data, initial_price, price, flash_sale_price FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
        [productId]
      );
      const [rows7] = await pool.query(
        "SELECT * FROM products_special_offer WHERE products_id = ?",
        [productId]
      );
      const [rows8] = await pool.query(
        "SELECT * FROM products_voucher_note WHERE products_id = ?",
        [productId]
      );
      const [rows9] = await pool.query(
        "SELECT * FROM product_cover_img WHERE products_id = ?",
        [productId]
      );
      const [rows10] = await pool.query(
        "SELECT * FROM form_product WHERE form_product_id = ?",
        [type_form]
      );

      if (rows6.length > 0) {
        rows[0].price_start = rows6[0].price;
      } else {
        rows[0].price_start = null; // Or some default value
      }
      // คำนวนราคา Product Price ----------
      const now = moment();
      for (let i = 0; i < rows6.length; i++) {
        let product = rows6[i];
        let diffDay = moment(new Date()).diff(
          moment(product.updated_at),
          "days"
        );
        let isPromotionPeriod =
          rows[0].promotion_start_datetime &&
          rows[0].promotion_end_datetime &&
          now.isBetween(
            rows[0].promotion_start_datetime,
            rows[0].promotion_end_datetime
          );

        if (isPromotionPeriod && product.flash_sale_price > 0) {
          product.product_price = product.flash_sale_price;
        } else {
          if (
            product.price === "0.00" ||
            product.price === "0" ||
            diffDay > 7
          ) {
            product.product_price = product.initial_price;
          } else {
            product.product_price = product.price;
          }
        }
      }

      res.json({
        data: {
          products: rows,
          products_about_us: rows2,
          products_desciptionimg: rows3,
          products_contact: rows4,
          products_highlightimg: rows5,
          products_plans: rows6,
          products_special_offer: rows7,
          products_voucher_note: rows8,
          product_cover_img: rows9,
          form: rows10,
        },
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  getPopular: async (req, res) => {
    try {
      let [rows] = await pool.query(`
                SELECT 
                  popular_products.popular_product_id, 
                  products.*
                FROM 
                  popular_products 
                INNER JOIN 
                  products ON popular_products.products_id = products.products_id 
                WHERE
                  products.status = 1 AND products.status_confirm = 1
                ORDER BY popular_products.updated_at DESC
            `);
      if (!rows.length) {
        res
          .status(500)
          .json({ error: "Internal server error", details: error.message });
      } else {
        for (const item of rows) {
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

        rows = await getProductDetailDataMore(rows);

        const rowsParams = rows.map((row) => ({
          product: row,
          params: row.product_params,
        }));

        res.send({ data: rowsParams });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error", details: error.message });
    }
  },
  productFlashsale: async (req, res) => {
    const currentDate = new Date();
 
    const updateQuery =
      "SELECT * FROM products WHERE promotion_start_date IS NOT NULL AND status = 1 AND status_confirm = 1";
    let [rows1] = await pool.query(updateQuery);
    for (const item of rows1) {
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
    let productInFlashsale = rows1.filter((product) => {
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
    });

    productInFlashsale = await getProductDetailDataMoreFlashsale(
      productInFlashsale
    );

    res.json({
      data: productInFlashsale,
    });
  },
  getJtr_price: async (req, res) => {
    const { product_no } = req.body;

    const currentDate = moment();
    const twoMonthsLaterDate = moment().add(2, "months");
    const allDatesArray = [];

    let tempDate = currentDate.clone().startOf("month"); // เริ่มต้นจากวันที่ 1 ของเดือนปัจจุบัน

    while (tempDate <= twoMonthsLaterDate) {
      allDatesArray.push(tempDate.format("YYYY-MM-DD"));
      tempDate.add(1, "month"); // เพิ่มเดือนเพื่อให้ได้วันที่ 1 ของเดือนถัดไป
    }

    const fetchPriceForDate = async (date) => {
      const config = {
        method: "get",
        maxBodyLength: Infinity,
        url: `http://overseas.jtrchina.com/api/price.jsp?custId=6697211&apikey=180378FDA253AFD140D2C8B92AA7BE59&productNo=${product_no}&travelDate=${date}`,
        headers: {
          Cookie: "JSESSIONID=B245F45F3F746089410F0E0C288E26D0",
        },

        // url: `http://yanshi.zowoyoo.com/api/price.jsp?custId=6950301&apikey=716270C273C0E43E4AA069A7983C8FFD&productNo=11923324&travelDate=${date}`,
        // headers: {
        //     'Cookie': 'JSESSIONID=7491FD8E7CE3F3BE5E27C99FB48FE865'
        // }
      };

      try {
        const response = await axios.request(config);
        const xmlData = response.data;

        return new Promise((resolve, reject) => {
          xml2js.parseString(
            xmlData,
            { explicitArray: false },
            (err, result) => {
              if (err) {
                reject({ error: "Failed to parse XML", details: err.message });
              } else {
                if (
                  result.result &&
                  result.result.prices &&
                  Array.isArray(result.result.prices.price)
                ) {
                  const priceData = result.result.prices.price.map((price) => ({
                    date: price.date,
                    marketPrice: parseFloat(price.marketPrice),
                    remainNum: parseInt(price.remainNum._ || price.remainNum), // Handle CDATA case
                  }));
                  resolve(priceData);
                } else {
                  resolve([]);
                }
              }
            }
          );
        });
      } catch (error) {
        return {
          error: "Failed to fetch product price",
          details: error.message,
        };
      }
    };

    try {
      const pricesArray = await Promise.all(
        allDatesArray.map(fetchPriceForDate)
      );

      // Flatten the pricesArray since it's an array of arrays
      const flattenedPricesArray = [].concat(...pricesArray);
      res.send({ data: flattenedPricesArray });
    } catch (error) {
      res
        .status(500)
        .send({
          error: "Failed to fetch product prices",
          details: error.message,
        });
    }
  },
  getJtr_price_date: async (req, res) => {
    const { product_no, date } = req.body;
    let tempDate = moment(date).clone().startOf("month");
    tempDate = tempDate.format("YYYY-MM-DD");

    let url = `http://overseas.jtrchina.com/api/price.jsp?custId=6697211&apikey=180378FDA253AFD140D2C8B92AA7BE59&productNo=${product_no}&travelDate=${tempDate}`;
    if (!date) {
      url = `http://overseas.jtrchina.com/api/price.jsp?custId=6697211&apikey=180378FDA253AFD140D2C8B92AA7BE59&productNo=${product_no}`;
    }
    const config = {
      method: "get",
      maxBodyLength: Infinity,
      url: url,
      headers: {
        Cookie: "JSESSIONID=B245F45F3F746089410F0E0C288E26D0",
      },

      // url: `http://yanshi.zowoyoo.com/api/price.jsp?custId=6950301&apikey=716270C273C0E43E4AA069A7983C8FFD&productNo=11923324&travelDate=${date}`,
      // headers: {
      //     'Cookie': 'JSESSIONID=7491FD8E7CE3F3BE5E27C99FB48FE865'
      // }
    };

    try {
      const response = await axios.request(config);
      const xmlData = response.data;

      xml2js.parseString(xmlData, { explicitArray: false }, (err, result) => {
        if (err) {
          res
            .status(500)
            .send({ error: "Failed to parse XML", details: err.message });
        } else {
          if (
            result.result &&
            result.result.prices &&
            Array.isArray(result.result.prices.price)
          ) {
            const priceData = result.result.prices.price.map((price) => ({
              date: price.date,
              marketPrice: parseFloat(price.salePrice),
              remainNum: parseInt(price.remainNum._ || price.remainNum), // Handle CDATA case
            }));
            res.send({ product_no, date, priceData });
          } else {
            res.send({ product_no, date, priceData: [] });
          }
        }
      });
    } catch (error) {
      res
        .status(500)
        .send({
          error: "Failed to fetch product price",
          details: error.message,
        });
    }
  },
  getlinktivitycalendar: async (req, res) => {
    try {
      const { products_plans_id, date } = req.body;

      // Log the incoming request body to verify data
      // console.log("Request Body:", req.body);

      // Check if products_plans_id is an array and if date is provided
      if (!Array.isArray(products_plans_id) || products_plans_id.length === 0) {
        // console.log("Invalid or missing products_plans_id");
        return res.send({ data: [] }); // Send empty data instead of an error
      }
      if (!date) {
        // console.log("Date is required");
        return res.send({ data: [] }); // Send empty data instead of an error
      }

      // สร้างคำสั่ง SQL และการร้องขอแบบ Promise.all สำหรับแต่ละ products_plans_id
      const productPlansPromises = products_plans_id.map(async (plan_id) => {
        let [rows] = await pool.query(
          "SELECT * FROM products_plans WHERE products_plans_id = ?",
          [plan_id]
        );
        let [rows2] = await pool.query(
          "SELECT * FROM products WHERE products_id = ?",
          [rows[0].products_id]
        );
        let [rows3] = await pool.query(
          "SELECT * FROM linktivity_plans WHERE linktivity_plans_id = ?",
          [rows[0].linktivity_plans_id]
        );
        return { rows, rows2, rows3 };
      });

      const productPlansResults = await Promise.all(productPlansPromises);

      // กำหนดวันที่ถัดไป
      const dateObj = new Date(date);
      dateObj.setDate(dateObj.getDate() + 1);
      const nextdate = dateObj.toISOString().split("T")[0];

      // เรียก API ครั้งแรก
      let initialConfig = {
        method: "get",
        maxBodyLength: Infinity,
        url: "https://backoffice.japanallpass.com/api/timestamplinktivity/v1/get-availabilities-calendar",
        headers: {
          Cookie: "XSRF-TOKEN=...; laravel_session=...",
        },
      };

      const initialResponse = await axios.request(initialConfig);
      const { signature, timestamp } = initialResponse.data;

      let dataplane = [];

      // สำหรับแต่ละ products_plans_id เรียก API ครั้งที่สอง
      for (const result of productPlansResults) {
        const { rows, rows2, rows3 } = result;

        let data = JSON.stringify({
          language_code: "EN",
          activity_id: rows2[0].id_api,
          target_date_from: date,
          target_date_to: nextdate,
          plan_start_time_from: "",
          plan_start_time_to: "",
        });

        let detailedConfig = {
          method: "post",
          maxBodyLength: Infinity,
          url: "https://api.linktivity.io/v1/get-availabilities-calendar",
          headers: {
            "grpc-metadata-timestamp": timestamp,
            "grpc-metadata-ota-id": "JAP",
            "grpc-metadata-group-id": "411",
            "grpc-metadata-api-key-id": "gUN8oWQXiQ1A10qZ",
            "grpc-metadata-signature-key": signature,
            "Content-Type": "application/json",
          },
          data: data,
        };

        const detailedResponse = await axios.request(detailedConfig);

        for (const plans of detailedResponse.data.plans) {
          if (plans.id == rows3[0].id) {
            dataplane.push(plans);
          }
        }
      }

      res.send({
        signature: signature,
        timestamp: timestamp,
        data: dataplane,
      });
    } catch (error) {
      console.error(error);
      res.status(500).send({ error: "Server error", error });
    }
  },
  GetJtrOrder: async (req, res) => {
    try {
      const { travel_date, info_id, firstname, lastname, email } = req.body;

      const data = `<?xml version="1.0" encoding="utf-8"?> 
                    <order> 
                    <travel_date>${travel_date}</travel_date> 
                    <info_id>${info_id}</info_id> 
                    <user_id></user_id> 
                    <cust_id>6697211</cust_id> 
                    <get_type></get_type> 
                    <order_source_id></order_source_id> 
                    <order_memo></order_memo> 
                    <seat></seat> 
                    <num>1</num> 
                    <link_man>${firstname} ${lastname}</link_man> 
                    <link_phone></link_phone> 
                    <link_email>${email}</link_email> 
                    <peoples> 
                    <people> 
                    <link_man>Poom Poom</link_man> 
                    <link_email>poomzaza123@hotmail.com</link_email> 
                    </people> 
                    </peoples> 
                    <conds/> 
                    </order>`;

      const encodedXmlPayload = encodeURIComponent(data);

      let config = {
        method: "get",
        maxBodyLength: Infinity,
        url: `http://overseas.jtrchina.com/api/order.jsp?custId=6697211&apikey=180378FDA253AFD140D2C8B92AA7BE59&param=${encodedXmlPayload}`,
        headers: {
          Cookie: "JSESSIONID=DB6A5E6CA958F2DA62F61FB676350FE0",
        },
      };

      const response = await axios.request(config);

      xml2js.parseString(
        response.data,
        { explicitArray: false },
        (err, result) => {
          if (err) {
            return res
              .status(500)
              .send({ error: "Failed to parse XML", details: err.message });
          }
          if (result) {
            res.send({
              data: result,
            });
          }
        }
      );
    } catch (error) {
      console.error(error);
      res.status(500).send({ error: "Server error", details: error.message });
    }
  },
  getCategoriesList: async (req, res) => {
    try {
      let [rows] = await pool.query(
        "SELECT * FROM main_categories WHERE deleted_at IS NULL AND name != ?",
        ["sim"]
      );

      for (const row of rows) {
        const [provinces] = await pool.query(
          "SELECT * FROM main_sub_categories0 WHERE deleted_at IS NULL AND main_categories_id = ?",
          [row.main_categories_id]
        );
        row.provinces = provinces;
      }

      res.send({ data: rows });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).send({ status: "failed", message: error.message });
    }
  },
  getCategoriesListProduct: async (req, res) => {
    try {
      const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
      const limit = parseInt(req.query.limit) || null; // Default to 20 items per page if not provided
      const offset = (page - 1) * limit;

      if (!req.params.id) {
        console.error("req.params.id is undefined");
        return res.status(400).send("Bad Request: id parameter is missing");
      }

      let id = req.params.id;
      const [rows, fields] = await pool.query(
        "SELECT * FROM main_categories WHERE name = ?",
        [id]
      );

      if (rows.length > 0) {
        const mainCategoryId = rows[0].main_categories_id;
        let rows2 = [];
        if (page && limit) {
          [rows2] = await pool.query(
            "SELECT * FROM products_main_categories JOIN products ON products.products_id = products_main_categories.products_id WHERE main_categories_id = ? AND products.status = 1 AND products.status_confirm = 1 LIMIT ? OFFSET ?",
            [mainCategoryId, limit, offset]
          );
        } else {
          [rows2] = await pool.query(
            "SELECT * FROM products_main_categories JOIN products ON products.products_id = products_main_categories.products_id WHERE main_categories_id = ? AND products.status = 1 AND products.status_confirm = 1",
            [mainCategoryId]
          );
        }

        for (const item of rows2) {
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

        rows2 = await getProductDetailDataMore(rows2);

        res.json({
          products: rows2,
        });
      } else {
        res
          .status(400)
          .send("Bad Request: No categories found with the provided name");
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).send({ status: "failed", message: error.message });
    }
  },
  getCategoriesListProductMobile: async (req, res) => {
    try {
      if (!req.params.id) {
        console.error("req.params.id is undefined");
        return res.status(400).send("Bad Request: id parameter is missing");
      }

      let id = req.params.id;
      const [rows] = await pool.query(
        "SELECT * FROM main_categories WHERE name = ?",
        [id]
      );

      if (rows.length > 0) {
        const mainCategoryId = rows[0].main_categories_id;
        let [rows2] = await pool.query(
          "SELECT * FROM products_main_categories JOIN products ON products.products_id = products_main_categories.products_id WHERE main_categories_id = ? AND products.status = 1 AND products.status_confirm = 1",
          [mainCategoryId]
        );

        for (const item of rows2) {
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
            item.product_cover_img_id = result.length > 0 ? result[0].product_cover_img_id : "";
            item.url_img = result.length > 0 ? result[0].url_img : "";
          }
        }

        rows2 = await getProductDetailDataMore(rows2);

        res.json({
          products: rows2,
        });
      } else {
        res
          .status(400)
          .send("Bad Request: No categories found with the provided name");
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).send({ status: "failed", message: error.message });
    }
  },
  getTotalCategoriesListProductNo: async (req, res) => {
    if (!req.params.id) {
      console.error("req.params.id is undefined");
      return res.status(400).send("Bad Request: id parameter is missing");
    }

    let id = req.params.id;
    const [rows, fields] = await pool.query(
      "SELECT * FROM main_categories WHERE name = ?",
      [id]
    );

    if (rows.length > 0) {
      const mainCategoryId = rows[0].main_categories_id;
      const [rows2, fields2] = await pool.query(
        "SELECT COUNT(*) AS total_number FROM products_main_categories JOIN products ON products.products_id = products_main_categories.products_id WHERE products_main_categories.main_categories_id = ? AND products.status = 1 AND products.status_confirm = 1",
        [mainCategoryId]
      );

      if (rows2.length === 0) {
        res.send({ status: "failed", message: "Data not found" });
      } else {
        res.status(200).json(rows2);
      }
    }
  },
  GetSlug: async (req, res) => {
    try {
      const { product_name } = req.body;

      if (!product_name) {
        return res
          .status(400)
          .send({ status: "failed", message: "product_name is required" });
      }

      const product_params = createSlug(product_name);

      res.json({ product_params: product_params });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).send({ status: "failed", message: error.message });
    }
  },
  getSubCategoriesList: async (req, res) => {
    try {
      let [rows] = await pool.query("SELECT name FROM main_sub_categories1");
      res.send({ data: rows });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).send({ status: "failed", message: error.message });
    }
  },
  getSubCategoriesListProduct: async (req, res) => {
    try {
      const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
      const limit = parseInt(req.query.limit) || null; // Default to 20 items per page if not provided
      const offset = (page - 1) * limit;

      if (!req.params.id) {
        console.error("req.params.id is undefined");
        return res.status(400).send("Bad Request: id parameter is missing");
      }

      let id = req.params.id;
      const [rows, fields] = await pool.query(
        "SELECT * FROM main_sub_categories1 WHERE name = ?",
        [id]
      );

      if (rows.length > 0) {
        const mainCategoryId = rows[0].main_sub_categories1_id;

        let rows2 = [];
        if (page && limit) {
          [rows2] = await pool.query(
            "SELECT * FROM products_main_sub_categories1 JOIN products ON products.products_id = products_main_sub_categories1.products_id WHERE main_sub_categories1_id  = ? AND products.status = 1 AND products.status_confirm = 1 LIMIT ? OFFSET ?",
            [mainCategoryId, limit, offset]
          );
        } else {
          [rows2] = await pool.query(
            "SELECT * FROM products_main_sub_categories1 JOIN products ON products.products_id = products_main_sub_categories1.products_id WHERE main_sub_categories1_id  = ? AND products.status = 1 AND products.status_confirm = 1",
            [mainCategoryId]
          );
        }

        for (let row of rows2) {
          const promotionStartDate = moment(row.promotion_start_date).format(
            "YYYY-MM-DD"
          );
          const promotionStartTime = row.promotion_start_time;

          const promotionEndDate = moment(row.promotion_end_date).format(
            "YYYY-MM-DD"
          );
          const promotionEndTime = row.promotion_end_time;

          if (promotionStartDate && promotionStartTime) {
            const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
            row.promotion_start_datetime = moment(
              startDateTime,
              moment.ISO_8601
            ).format("YYYY-MM-DDTHH:mm:ss");
          } else {
            row.promotion_start_datetime = null;
          }

          if (promotionEndDate && promotionEndTime) {
            const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
            row.promotion_end_datetime = moment(
              endDateTime,
              moment.ISO_8601
            ).format("YYYY-MM-DDTHH:mm:ss");
          } else {
            row.promotion_end_datetime = null;
          }

          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [row.products_id]
          );
          if (existing_selected_image.length > 0) {
            row.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            row.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [row.products_id]
            );
            row.product_cover_img_id = result[0].product_cover_img_id;
            row.url_img = result[0].url_img;
          }

          const [rows6] = await pool.query(
            "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
            [row.products_id]
          );

          row.product_params = row.product_params;
          if (rows6.length > 0) {
            let diffDay = moment(new Date()).diff(
              moment(rows6[0].updated_at),
              "days"
            );
            if (
              rows6[0].price === "0.00" ||
              rows6[0].price === "0" ||
              diffDay > 7
            ) {
              row.product_price = rows6[0].initial_price;
            } else {
              row.product_price = rows6[0].price;
            }

            const now = moment();
            row.flash_sale_price = [];
            if (row.promotion_start_datetime && row.promotion_end_datetime) {
              if (
                now.isBetween(
                  row.promotion_start_datetime,
                  row.promotion_end_datetime
                )
              ) {
                rows6.map((rowForRows6, index) => {
                  row.flash_sale_price[index] = rowForRows6.flash_sale_price;
                });
                let prices = row.flash_sale_price.map((price) =>
                  parseFloat(price)
                );
                prices = prices.filter((price) => price !== 0);
                if (prices.length > 0) {
                  let minPrice = Math.min(...prices);
                  row.flash_sale_min_price = minPrice;

                  const flash_sale_min_price_product_plan = rows6.filter(
                    (product) => {
                      return (
                        parseFloat(product.flash_sale_price) ===
                        parseFloat(row.flash_sale_min_price)
                      );
                    }
                  );

                  if (flash_sale_min_price_product_plan.length > 0) {
                    row.product_price = minPrice;
                  }
                }
              } else {
                const proPriceExiting = rows6.filter(
                  (item) => parseFloat(item.price) > 0
                );
                if (proPriceExiting && proPriceExiting.length > 0) {
                  row.product_price = proPriceExiting[0].price;
                } else if (parseFloat(rows6[0].price) <= 0) {
                  row.product_price = rows6[0].initial_price;
                } else {
                  row.product_price = rows6[0].price;
                }
              }
            }
          }

          const [rows7] = await pool.query(
            "SELECT o.status AS status, o.status_mail AS status_mail, op.products_id AS product_id, op.adult_count AS adult_count, op.child_count AS child_count FROM order_product op INNER JOIN `order` o ON op.order_id = o.order_id WHERE op.products_id = ?",
            [row.products_id]
          );

          if (rows7.length > 0) {
            // Order needed to be status === 4 which is finished buying process completely
            const filteredSoldProducts = rows7.filter(
              (value) => value.status === 4 && value.status_mail === 1
            );

            // This is for order_product count
            const allCount = filteredSoldProducts.map((element) => {
              return (element.adult_count || 0) + (element.child_count || 0);
            });

            row.sold_product_count =
              allCount.length > 0
                ? allCount.reduce((acc, value) => acc + value, 0)
                : 0;
          } else {
            row.sold_product_count = 0;
          }

          if (row.promotion_start_datetime && row.promotion_end_datetime) {
            //Adding Start time and End times
            const promotionStartDate1 = new Date(row.promotion_start_date);
            const promotionEndDate1 = new Date(row.promotion_end_date);

            function formatToThaiDDMMYYYY(date) {
              const thaiOptions = {
                timeZone: "Asia/Bangkok",
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              };
              return new Intl.DateTimeFormat("th-TH", thaiOptions).format(date);
            }

            // Convert dates to Thai timezone and format
            const thaiTimezoneStart = formatToThaiDDMMYYYY(promotionStartDate1);
            const thaiTimezoneEnd = formatToThaiDDMMYYYY(promotionEndDate1);
            row.formattedStartdate = thaiTimezoneStart;
            row.formattedEnddate = thaiTimezoneEnd;

            const originalStarttime = row.promotion_start_time;
            const starttimeParts = originalStarttime.split(":");
            const formattedStarttime = `${starttimeParts[0]}:${starttimeParts[1]}`;
            row.formattedStarttime = formattedStarttime;

            const originalEndtime = row.promotion_end_time;
            const endtimeParts = originalEndtime.split(":");
            const formattedEndtime = `${endtimeParts[0]}:${endtimeParts[1]}`;
            row.formattedEndtime = formattedEndtime;
          }

          //Check Product Popular
          const [rowsCheckPopupar] = await pool.query(
            "SELECT * FROM popular_products WHERE products_id = ?",
            [row.products_id]
          );
          if (rowsCheckPopupar[0]) {
            row.status_popular = 1;
          }

          //ตรวจสอบว่าสินค้าได้กี่คะแนน
          const scores = await getProductScores(row.products_id);
          if (scores) {
            row.scores = scores;
          }
        }

        res.json({
          products: rows2,
        });
      } else {
        res
          .status(400)
          .send("Bad Request: No categories found with the provided name");
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).send({ status: "failed", message: error.message });
    }
  },
  getTotalSubCategoriesListProductNo: async (req, res) => {
    if (!req.params.id) {
      console.error("req.params.id is undefined");
      return res.status(400).send("Bad Request: id parameter is missing");
    }

    let id = req.params.id;
    const [rows, fields] = await pool.query(
      "SELECT * FROM main_sub_categories1 WHERE name = ?",
      [id]
    );

    if (rows.length > 0) {
      const mainCategoryId = rows[0].main_sub_categories1_id;

      const [rows2, fields2] = await pool.query(
        "SELECT COUNT(*) AS total_number FROM products_main_sub_categories1 JOIN products ON products.products_id = products_main_sub_categories1.products_id WHERE main_sub_categories1_id  = ? AND products.status = 1 AND products.status_confirm = 1",
        [mainCategoryId]
      );

      if (rows2.length === 0) {
        res.send({ status: "failed", message: "Data not found" });
      } else {
        res.status(200).json(rows2);
      }
    }
  },
  getSubCategoriesListProductFilter: async (req, res) => {
    try {
      const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
      const limit = parseInt(req.query.limit) || null; // Default to 20 items per page if not provided
      const offset = (page - 1) * limit;
      const region = req.query.region;
      const filter2 = req.query.filter2;
      const filter1 = req.query.filter1;
      const train = req.query.train;
      const trainticket = req.query.trainticket;
      const attrationType = req.query.attraction_type;

      if (!req.params.id) {
        console.error("req.params.id is undefined");
        return res.status(400).send("Bad Request: id parameter is missing");
      }

      let id = req.params.id;
      const [rows] = await pool.query(
        "SELECT * FROM main_sub_categories1 WHERE name = ?",
        [id]
      );

      if (rows.length > 0) {
        const mainCategoryId = rows[0].main_sub_categories1_id;
        let rows2;

        let conditions = [];
        let conditionsJoin = null;
        //region
        let regionArray;
        if (region) {
          regionArray = region.split(",");
          regionArray = await Promise.all(
            regionArray.map(async (region) => {
              const [rows] = await pool.query(
                "SELECT * FROM main_categories WHERE name = ?",
                [region]
              );
              return `main_categories_id = ${rows[0].main_categories_id}`;
            })
          );
          regionArray = regionArray.join(" OR ");
        } else {
          regionArray = null;
        }

        //train
        let trainArray;
        if (train) {
          trainArray = train.split(",");
          trainArray = await Promise.all(
            trainArray.map(async (train) => {
              const [rows] = await pool.query(
                "SELECT * FROM main_sub_categories2 WHERE name = ?",
                [train]
              );
              return `products_main_sub_categories2.main_sub_categories2_id  = ${rows[0].main_sub_categories2_id}`;
            })
          );
          trainArray = trainArray.join(" OR ");
          conditions.push(trainArray);
        } else {
          trainArray = null;
        }

        //trainticket
        let trainticketArray;
        if (trainticket) {
          trainticketArray = trainticket.split(",");
          trainticketArray = await Promise.all(
            trainticketArray.map(async (trainticket) => {
              const [rows] = await pool.query(
                "SELECT * FROM main_sub_categories3 WHERE name = ?",
                [trainticket]
              );
              return `products_main_sub_categories3.main_sub_categories3_id  = ${rows[0].main_sub_categories3_id}`;
            })
          );
          trainticketArray = trainticketArray.join(" OR ");
          conditions.push(trainticketArray);
        } else {
          trainticketArray = null;
        }

        //attraction type
        let attractionTypeArray;
        if (attrationType) {
          attractionTypeArray = attrationType.split(","); // Convert string to array
          attractionTypeArray = await Promise.all(
            attractionTypeArray.map(async (attraction_type) => {
              const [rows] = await pool.query(
                "SELECT * FROM main_sub_categories4 WHERE name = ?",
                [attraction_type]
              );
              // console.log(rows)
              return `products_main_sub_categories4.main_sub_categories4_id  = ${rows[0].main_sub_categories4_id}`;
            })
          );
          attractionTypeArray = attractionTypeArray.join(" OR ");
          conditions.push(attractionTypeArray);
        } else {
          attractionTypeArray = null;
        }

        //conditions join
        if (conditions.length > 0 && regionArray) {
          conditionsJoin = conditions.join(" OR ");
          conditionsJoin = `${conditionsJoin} AND (${regionArray})`;
        } else if (conditions.length === 0 && regionArray) {
          conditionsJoin = regionArray;
        } else if (conditions.length > 0) {
          conditionsJoin = conditions.join(" OR ");
        }

        //filter1
        let resultFilter1;
        if (filter1 && filter1 !== "null") {
          const parts = filter1.split(",");
          resultFilter1 = `AND products_plans.initial_price BETWEEN ${parts[0]} AND ${parts[1]}`;
        } else {
          resultFilter1 = null;
        }

        //filter2 => 1, 2, 3, 4
        if (page && limit) {
          [rows2] = await pool.query(
            `SELECT DISTINCT products_main_sub_categories1.products_id , products.* FROM products_main_sub_categories1 
                            LEFT JOIN products ON products.products_id = products_main_sub_categories1.products_id
                            LEFT JOIN products_plans ON products_plans.products_id = products_main_sub_categories1.products_id
                            LEFT JOIN products_main_categories ON products_main_categories.products_id = products.products_id
                            ${
                              train
                                ? `
                                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                                `
                                : `
                                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                                `
                            }
                            ${
                              trainticket
                                ? `
                                LEFT JOIN products_main_sub_categories3 ON products_main_sub_categories3.products_id = products.products_id
                                `
                                : ""
                            }
                            ${
                              attrationType
                                ? `
                                LEFT JOIN products_main_sub_categories4 ON products_main_sub_categories4.products_id = products.products_id
                                `
                                : ""
                            }
                            ${
                              filter2 && filter2 === "4"
                                ? `
                                RIGHT JOIN popular_products ON popular_products.products_id = products_main_sub_categories1.products_id
                                `
                                : ""
                            }
                            WHERE main_sub_categories1_id = ? 
                            AND products.status = 1 
                            AND products.status_confirm = 1
                            ${conditionsJoin ? `AND (${conditionsJoin}) ` : ""}
                            ${
                              filter2 && filter2 === "4"
                                ? "AND popular_products.popular_product_id IS NOT NULL"
                                : ""
                            }
                            ${
                              filter2 && filter2 === "3"
                                ? `
                                AND (
                                CONCAT(products.promotion_start_date,' ', products.promotion_start_time) <= NOW()
                                AND CONCAT(products.promotion_end_date,' ', products.promotion_end_time) >= NOW()
                                )
                                `
                                : ""
                            }
                            ${resultFilter1 ? resultFilter1 : ""}
                            ${
                              filter2 && filter2 === "1"
                                ? "ORDER BY products_plans.initial_price ASC"
                                : ""
                            }
                            ${
                              filter2 && filter2 === "2"
                                ? "ORDER BY products_plans.initial_price DESC"
                                : ""
                            }
                            LIMIT ? OFFSET ?`,
            [mainCategoryId, limit, offset]
          );
        } else {
          [rows2] = await pool.query(
            `SELECT DISTINCT products_main_sub_categories1.products_id , products.* FROM products_main_sub_categories1 
                            LEFT JOIN products ON products.products_id = products_main_sub_categories1.products_id
                            LEFT JOIN products_plans ON products_plans.products_id = products_main_sub_categories1.products_id
                            LEFT JOIN products_main_categories ON products_main_categories.products_id = products.products_id
                            ${
                              train
                                ? `
                                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                                `
                                : `
                                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                                `
                            }
                            ${
                              trainticket
                                ? `
                                LEFT JOIN products_main_sub_categories3 ON products_main_sub_categories3.products_id = products.products_id
                                `
                                : ""
                            }
                            ${
                              attrationType
                                ? `
                                LEFT JOIN products_main_sub_categories4 ON products_main_sub_categories4.products_id = products.products_id
                                `
                                : ""
                            }
                            ${
                              filter2 && filter2 === "4"
                                ? `
                                RIGHT JOIN popular_products ON popular_products.products_id = products_main_sub_categories1.products_id
                                `
                                : ""
                            }
                            WHERE main_sub_categories1_id = ? 
                            AND products.status = 1 
                            AND products.status_confirm = 1
                            ${conditionsJoin ? `AND (${conditionsJoin}) ` : ""}
                            ${
                              filter2 && filter2 === "4"
                                ? "AND popular_products.popular_product_id IS NOT NULL"
                                : ""
                            }
                            ${
                              filter2 && filter2 === "3"
                                ? `
                                AND (
                                CONCAT(products.promotion_start_date,' ', products.promotion_start_time) <= NOW()
                                AND CONCAT(products.promotion_end_date,' ', products.promotion_end_time) >= NOW()
                                )
                                `
                                : ""
                            }
                            ${resultFilter1 ? resultFilter1 : ""}
                            ${
                              filter2 && filter2 === "1"
                                ? "ORDER BY products_plans.initial_price ASC"
                                : ""
                            }
                            ${
                              filter2 && filter2 === "2"
                                ? "ORDER BY products_plans.initial_price DESC"
                                : ""
                            }
                            `,
            [mainCategoryId]
          );
        }

        const [count] = await pool.query(
          `SELECT COUNT(DISTINCT products_main_sub_categories1.products_id) AS count FROM products_main_sub_categories1 
                             LEFT JOIN products ON products.products_id = products_main_sub_categories1.products_id
                             LEFT JOIN products_plans ON products_plans.products_id = products_main_sub_categories1.products_id
                             LEFT JOIN products_main_categories ON products_main_categories.products_id = products.products_id
                             ${
                               train
                                 ? `
                                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                                `
                                 : `
                                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                                `
                             }
                             ${
                               trainticket
                                 ? `
                                LEFT JOIN products_main_sub_categories3 ON products_main_sub_categories3.products_id = products.products_id
                                `
                                 : ""
                             }
                             ${
                               attrationType
                                 ? `
                                LEFT JOIN products_main_sub_categories4 ON products_main_sub_categories4.products_id = products.products_id
                                `
                                 : ""
                             }
                             ${
                               filter2 && filter2 === "4"
                                 ? `
                                RIGHT JOIN popular_products ON popular_products.products_id = products_main_sub_categories1.products_id
                                `
                                 : ""
                             }
                             WHERE products_main_sub_categories1.main_sub_categories1_id = ? 
                             AND products.status = 1 
                             AND products.status_confirm = 1
                             ${conditionsJoin ? `AND (${conditionsJoin}) ` : ""}
                             ${
                               filter2 && filter2 === "4"
                                 ? "AND popular_products.popular_product_id IS NOT NULL"
                                 : ""
                             }
                             ${
                               filter2 && filter2 === "3"
                                 ? `
                                 AND (
                                 CONCAT(products.promotion_start_date,' ', products.promotion_start_time) <= NOW()
                                 AND CONCAT(products.promotion_end_date,' ', products.promotion_end_time) >= NOW()
                                )
                                `
                                 : ""
                             }
                             ${resultFilter1 ? resultFilter1 : ""}
                             ${
                               filter2 && filter2 === "1"
                                 ? "ORDER BY products_plans.initial_price ASC"
                                 : ""
                             }
                             ${
                               filter2 && filter2 === "2"
                                 ? "ORDER BY products_plans.initial_price DESC"
                                 : ""
                             }
                             `,
          [mainCategoryId]
        );

        for (const item of rows2) {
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
        rows2 = await getProductDetailDataMore(rows2);

        res.json({
          products: rows2,
          count: count[0].count,
        });
      } else {
        res
          .status(400)
          .send("Bad Request: No categories found with the provided name");
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).send({ status: "failed", message: error.message });
    }
  },
  getTotalSubCategoriesListProductNoFilter: async (req, res) => {
    const region = req.query.region;
    const filter2 = req.query.filter2;
    const filter1 = req.query.filter1;
    const train = req.query.train;
    const trainticket = req.query.trainticket;
    const attrationType = req.query.attraction_type;

    if (!req.params.id) {
      console.error("req.params.id is undefined");
      return res.status(400).send("Bad Request: id parameter is missing");
    }

    let id = req.params.id;
    const [rows, fields] = await pool.query(
      "SELECT * FROM main_sub_categories1 WHERE name = ?",
      [id]
    );

    if (rows.length > 0) {
      const mainCategoryId = rows[0].main_sub_categories1_id;
      let rows2;

      let conditions = [];
      let conditionsJoin = null;

      //region
      if (region) {
        regionArray = region.split(",");
        regionArray = await Promise.all(
          regionArray.map(async (region) => {
            const [rows] = await pool.query(
              "SELECT * FROM main_categories WHERE name = ?",
              [region]
            );
            return `main_categories_id = ${rows[0].main_categories_id}`;
          })
        );
        regionArray = regionArray.join(" OR ");
      } else {
        regionArray = null;
      }

      //train
      let trainArray;
      if (train) {
        trainArray = train.split(",");
        trainArray = await Promise.all(
          trainArray.map(async (train) => {
            const [rows] = await pool.query(
              "SELECT * FROM main_sub_categories2 WHERE name = ?",
              [train]
            );
            return `main_sub_categories2_id  = ${rows[0].main_sub_categories2_id}`;
          })
        );
        trainArray = trainArray.join(" OR ");
        conditions.push(trainArray);
      } else {
        trainArray = null;
      }

      //trainticket
      let trainticketArray;
      if (trainticket) {
        trainticketArray = trainticket.split(",");
        trainticketArray = await Promise.all(
          trainticketArray.map(async (trainticket) => {
            const [rows] = await pool.query(
              "SELECT * FROM main_sub_categories3 WHERE name = ?",
              [trainticket]
            );
            return `main_sub_categories3_id  = ${rows[0].main_sub_categories3_id}`;
          })
        );
        trainticketArray = trainticketArray.join(" OR ");
        conditions.push(trainticketArray);
      } else {
        trainticketArray = null;
      }

      //attraction type
      let attractionTypeArray;
      if (attrationType) {
        attractionTypeArray = await Promise.all(
          attractionTypeArray.map(async (attraction_type) => {
            const [rows] = await pool.query(
              "SELECT * FROM main_sub_categories4 WHERE name = ?",
              [attraction_type]
            );
            return `products_main_sub_categories4.main_sub_categories4_id  = ${rows[0].main_sub_categories4_id}`;
          })
        );
        attractionTypeArray = attractionTypeArray.join(" OR ");
        conditions.push(attractionTypeArray);
      } else {
        attractionTypeArray = null;
      }

      //conditions join
      if (conditions.length > 0 && regionArray) {
        conditionsJoin = conditions.join(" OR ");
        conditionsJoin = `${conditionsJoin} AND (${regionArray})`;
      } else if (conditions.length === 0 && regionArray) {
        conditionsJoin = regionArray;
      } else if (conditions.length > 0) {
        conditionsJoin = conditions.join(" OR ");
      }

      //filter1
      let resultFilter1;
      if (filter1 && filter1 !== "null") {
        const parts = filter1.split(",");
        resultFilter1 = `AND products_plans.initial_price BETWEEN ${parts[0]} AND ${parts[1]}`;
      } else {
        resultFilter1 = null;
      }

      [rows2] = await pool.query(
        `SELECT COUNT(DISTINCT products_main_sub_categories1.products_id) AS total_number FROM products_main_sub_categories1 
                         LEFT JOIN products ON products.products_id = products_main_sub_categories1.products_id
                         LEFT JOIN products_plans ON products_plans.products_id = products_main_sub_categories1.products_id
                         LEFT JOIN products_main_categories ON products_main_categories.products_id = products.products_id
                         ${
                           train
                             ? `
                            LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                            `
                             : `
                            LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                            `
                         }
                         ${
                           trainticket
                             ? `
                            LEFT JOIN products_main_sub_categories3 ON products_main_sub_categories3.products_id = products.products_id
                            `
                             : ""
                         }
                         ${
                           attrationType
                             ? `
                            LEFT JOIN products_main_sub_categories4 ON products_main_sub_categories4.products_id = products.products_id
                            `
                             : ""
                         }
                         ${
                           filter2 && filter2 === "4"
                             ? `
                            RIGHT JOIN popular_products ON popular_products.products_id = products_main_sub_categories1.products_id
                            `
                             : ""
                         }
                         WHERE products_main_sub_categories1.main_sub_categories1_id = ? 
                         AND products.status = 1 
                         AND products.status_confirm = 1                         
                         ${conditionsJoin ? `AND (${conditionsJoin}) ` : ""}
                         ${
                           filter2 && filter2 === "4"
                             ? "AND popular_products.popular_product_id IS NOT NULL"
                             : ""
                         }
                         ${
                           filter2 && filter2 === "3"
                             ? `
                             AND (
                             CONCAT(products.promotion_start_date,' ', products.promotion_start_time) <= NOW()
                             AND CONCAT(products.promotion_end_date,' ', products.promotion_end_time) >= NOW()
                            )
                            `
                             : ""
                         }
                         ${resultFilter1 ? resultFilter1 : ""}
                         ${
                           filter2 && filter2 === "1"
                             ? "ORDER BY products_plans.initial_price ASC"
                             : ""
                         }
                         ${
                           filter2 && filter2 === "2"
                             ? "ORDER BY products_plans.initial_price DESC"
                             : ""
                         }
                         `,
        [mainCategoryId]
      );

      if (rows2 && rows2.length === 0) {
        res.send({ status: "failed", message: "Data not found" });
      } else {
        res.status(200).json(rows2);
      }
    }
  },
  getProductNotImage: async (req, res) => {
    [rows] = await pool.query(
      `SELECT products.products_id, product_cover_img.url_img 
             FROM products
             LEFT JOIN product_cover_img ON product_cover_img.products_id = products.products_id
             WHERE product_cover_img.products_id IS NULL 
             AND products.status = 1 
             AND products.status_confirm = 1
             AND products.source != 'airalo'
             AND products.source != 'vacay'
            `
    );

    res.json({
      data: rows,
    });
  },
  getMainSubCategories2: async (req, res) => {
    const id = req.params.id;
    const [rows] = await pool.query(
      `SELECT *
             FROM main_sub_categories2
             WHERE main_sub_categories1_id = ?
            `,
      [id]
    );

    if (rows && rows.length === 0) {
      res.send({ status: "failed", message: "Data not found" });
    } else {
      res.status(200).json({
        data: rows,
      });
    }
  },
  getMainSubCategories3: async (req, res) => {
    const id = req.params.id;
    const [rows] = await pool.query(
      `SELECT * 
        FROM main_sub_categories3 
        WHERE main_sub_categories1_id = ?
        GROUP BY name
            `,
      [id]
    );

    if (rows && rows.length === 0) {
      res.send({ status: "failed", message: "Data not found" });
    } else {
      res.status(200).json({
        data: rows,
      });
    }
  },
  getMainSubCategories4: async (req, res) => {
    const id = req.params.id;
    const [rows] = await pool.query(
      `SELECT *
             FROM main_sub_categories4
             WHERE main_sub_categories1_id = ?
            `,
      [id]
    );

    if (rows && rows.length === 0) {
      res.send({ status: "failed", message: "Data not found" });
    } else {
      res.status(200).json({
        data: rows,
      });
    }
  },
  getRandom8Products: async (req, res) => {
    try {
      let [rows, fields] = await pool.query(
        "SELECT * FROM products  WHERE products.status = 1 AND products.status_confirm = 1 AND products.source != ? AND products.source != ? ORDER BY RAND() LIMIT 8",
        ["airalo", "vacay"]
      );
      for (const item of rows) {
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

      rows = await getProductDetailDataMore(rows);

      res.json({
        data: rows,
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  allProductsFilter: async (req, res) => {
    try {
      const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
      const limit = parseInt(req.query.limit) || null; // Default to 20 items per page if not provided
      const offset = (page - 1) * limit;
      const region = req.query.region;
      const filter2 = req.query.filter2;
      const filter1 = req.query.filter1;
      const train = req.query.train;
      const trainticket = req.query.trainticket;
      const attrationType = req.query.attraction_type;

      let rows2;

      let conditions = [];
      let conditionsJoin = null;
      //region
      let regionArray;
      if (region) {
        regionArray = region.split(",");
        regionArray = await Promise.all(
          regionArray.map(async (region) => {
            const [rows] = await pool.query(
              "SELECT * FROM main_categories WHERE name = ?",
              [region]
            );
            return `main_categories_id = ${rows[0].main_categories_id}`;
          })
        );
        regionArray = regionArray.join(" OR ");
      } else {
        regionArray = null;
      }

      //train
      let trainArray;
      if (train) {
        trainArray = train.split(",");
        trainArray = await Promise.all(
          trainArray.map(async (train) => {
            const [rows] = await pool.query(
              "SELECT * FROM main_sub_categories2 WHERE name = ?",
              [train]
            );
            return `products_main_sub_categories2.main_sub_categories2_id  = ${rows[0].main_sub_categories2_id}`;
          })
        );
        trainArray = trainArray.join(" OR ");
        conditions.push(trainArray);
      } else {
        trainArray = null;
      }

      //trainticket
      let trainticketArray;
      if (trainticket) {
        trainticketArray = trainticket.split(",");
        trainticketArray = await Promise.all(
          trainticketArray.map(async (trainticket) => {
            const [rows] = await pool.query(
              "SELECT * FROM main_sub_categories3 WHERE name = ?",
              [trainticket]
            );
            return `products_main_sub_categories3.main_sub_categories3_id  = ${rows[0].main_sub_categories3_id}`;
          })
        );
        trainticketArray = trainticketArray.join(" OR ");
        conditions.push(trainticketArray);
      } else {
        trainticketArray = null;
      }

      //attraction type
      let attractionTypeArray;
      if (attrationType) {
        attractionTypeArray = attrationType.split(",");
        attractionTypeArray = await Promise.all(
          attractionTypeArray.map(async (attraction_type) => {
            const [rows] = await pool.query(
              "SELECT * FROM main_sub_categories4 WHERE name = ?",
              [attraction_type]
            );
            return `products_main_sub_categories4.main_sub_categories4_id  = ${rows[0].main_sub_categories4_id}`;
          })
        );
        attractionTypeArray = attractionTypeArray.join(" OR ");
        conditions.push(attractionTypeArray);
      } else {
        attractionTypeArray = null;
      }

      //conditions join
      if (conditions.length > 0 && regionArray) {
        conditionsJoin = conditions.join(" OR ");
        conditionsJoin = `${conditionsJoin} AND (${regionArray})`;
      } else if (conditions.length === 0 && regionArray) {
        conditionsJoin = regionArray;
      } else if (conditions.length > 0) {
        conditionsJoin = conditions.join(" OR ");
      }

      //filter1
      let resultFilter1;
      if (filter1 && filter1 !== "null") {
        const parts = filter1.split(",");
        resultFilter1 = `AND products_plans.initial_price BETWEEN ${parts[0]} AND ${parts[1]}`;
      } else {
        resultFilter1 = null;
      }

      //filter2 => 1, 2, 3, 4
      if (page && limit) {
        [rows2] = await pool.query(
          `SELECT DISTINCT products.products_id , products.* FROM products 
                            LEFT JOIN products_plans ON products_plans.products_id = products.products_id
                            LEFT JOIN products_main_categories ON products_main_categories.products_id = products.products_id
                            ${
                              train
                                ? `
                                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                                `
                                : `
                                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                                `
                            }
                            ${
                              trainticket
                                ? `
                                LEFT JOIN products_main_sub_categories3 ON products_main_sub_categories3.products_id = products.products_id
                                `
                                : ""
                            }
                            ${
                              attrationType
                                ? `
                                LEFT JOIN products_main_sub_categories4 ON products_main_sub_categories4.products_id = products.products_id
                                `
                                : ""
                            }
                            ${
                              filter2 && filter2 === "4"
                                ? `
                                RIGHT JOIN popular_products ON popular_products.products_id = products.products_id
                                `
                                : ""
                            }
                            WHERE products.status = 1 AND products.status_confirm = 1 AND products.source != ? AND products.source != ?
                            ${conditionsJoin ? `AND (${conditionsJoin}) ` : ""}
                            ${
                              filter2 && filter2 === "4"
                                ? "AND popular_products.popular_product_id IS NOT NULL"
                                : ""
                            }
                            ${
                              filter2 && filter2 === "3"
                                ? `
                                AND (
                                CONCAT(products.promotion_start_date,' ', products.promotion_start_time) <= NOW()
                                AND CONCAT(products.promotion_end_date,' ', products.promotion_end_time) >= NOW()
                                )
                                `
                                : ""
                            }
                            ${resultFilter1 ? resultFilter1 : ""}
                            ${
                              filter2 && filter2 === "1"
                                ? "ORDER BY products_plans.initial_price ASC"
                                : ""
                            }
                            ${
                              filter2 && filter2 === "2"
                                ? "ORDER BY products_plans.initial_price DESC"
                                : ""
                            }
                            LIMIT ? OFFSET ?`,
          ["airalo", "vacay", limit, offset]
        );
      } else {
        [rows2] = await pool.query(
          `SELECT DISTINCT products.products_id , products.* FROM products 
                            LEFT JOIN products_plans ON products_plans.products_id = products.products_id
                            LEFT JOIN products_main_categories ON products_main_categories.products_id = products.products_id
                            ${
                              train
                                ? `
                                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                                `
                                : `
                                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                                `
                            }
                            ${
                              trainticket
                                ? `
                                LEFT JOIN products_main_sub_categories3 ON products_main_sub_categories3.products_id = products.products_id
                                `
                                : ""
                            }
                            ${
                              attrationType
                                ? `
                                LEFT JOIN products_main_sub_categories4 ON products_main_sub_categories4.products_id = products.products_id
                                `
                                : ""
                            }
                            ${
                              filter2 && filter2 === "4"
                                ? `
                                RIGHT JOIN popular_products ON popular_products.products_id = products.products_id
                                `
                                : ""
                            }
                            WHERE products.status = 1 AND products.status_confirm = 1 AND products.source != ? AND products.source != ?
                            ${conditionsJoin ? `AND (${conditionsJoin}) ` : ""}
                            ${
                              filter2 && filter2 === "4"
                                ? "AND popular_products.popular_product_id IS NOT NULL"
                                : ""
                            }
                            ${
                              filter2 && filter2 === "3"
                                ? `
                                AND (
                                CONCAT(products.promotion_start_date,' ', products.promotion_start_time) <= NOW()
                                AND CONCAT(products.promotion_end_date,' ', products.promotion_end_time) >= NOW()
                                )
                                `
                                : ""
                            }
                            ${resultFilter1 ? resultFilter1 : ""}
                            ${
                              filter2 && filter2 === "1"
                                ? "ORDER BY products_plans.initial_price ASC"
                                : ""
                            }
                            ${
                              filter2 && filter2 === "2"
                                ? "ORDER BY products_plans.initial_price DESC"
                                : ""
                            }
                            `,
          ["airalo", "vacay"]
        );
      }

      let [count] = await pool.query(
        `SELECT COUNT(DISTINCT products.products_id) AS count FROM products 
                            LEFT JOIN products_plans ON products_plans.products_id = products.products_id
                            LEFT JOIN products_main_categories ON products_main_categories.products_id = products.products_id
                            ${
                              train
                                ? `
                               LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                               `
                                : `
                               LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = products.products_id
                               `
                            }
                            ${
                              trainticket
                                ? `
                               LEFT JOIN products_main_sub_categories3 ON products_main_sub_categories3.products_id = products.products_id
                               `
                                : ""
                            }
                            ${
                              attrationType
                                ? `
                               LEFT JOIN products_main_sub_categories4 ON products_main_sub_categories4.products_id = products.products_id
                               `
                                : ""
                            }
                            ${
                              filter2 && filter2 === "4"
                                ? `
                               RIGHT JOIN popular_products ON popular_products.products_id = products.products_id
                               `
                                : ""
                            }
                            WHERE products.status = 1 AND products.status_confirm = 1 AND products.source != ? AND products.source != ?
                            ${conditionsJoin ? `AND (${conditionsJoin}) ` : ""}
                            ${
                              filter2 && filter2 === "4"
                                ? "AND popular_products.popular_product_id IS NOT NULL"
                                : ""
                            }
                            ${
                              filter2 && filter2 === "3"
                                ? `
                                AND (
                                CONCAT(products.promotion_start_date,' ', products.promotion_start_time) <= NOW()
                                AND CONCAT(products.promotion_end_date,' ', products.promotion_end_time) >= NOW()
                               )
                               `
                                : ""
                            }
                            ${resultFilter1 ? resultFilter1 : ""}
                            ${
                              filter2 && filter2 === "1"
                                ? "ORDER BY products_plans.initial_price ASC"
                                : ""
                            }
                            ${
                              filter2 && filter2 === "2"
                                ? "ORDER BY products_plans.initial_price DESC"
                                : ""
                            }
                            `,
        ["airalo", "vacay"]
      );

      for (const item of rows2) {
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
      if (count && count.length > 0) {
        count = count[0].count;
      } else {
        count = 0;
      }

      rows2 = await getProductDetailDataMore(rows2);

      res.json({
        products: rows2,
        count: count,
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).send({ status: "failed", message: error.message });
    }
  },
  getlinktivitycalendarall: async (req, res) => {
    try {
      const { products_plans_id, date, linktivity_plans_id } = req.body;

      // Log the incoming request body to verify data

      // Check if products_plans_id is an array and if date is provided
      if (!Array.isArray(products_plans_id) || products_plans_id.length === 0) {
        // console.log("Invalid or missing products_plans_id");
        return res.send({ data: [] }); // Send empty data instead of an error
      }
      if (!date) {
        // console.log("Date is required");
        return res.send({ data: [] }); // Send empty data instead of an error
      }

      // สร้างคำสั่ง SQL และการร้องขอแบบ Promise.all สำหรับแต่ละ products_plans_id
      const productPlansPromises = products_plans_id.map(async (plan_id) => {
        let [rows] = await pool.query(
          "SELECT * FROM products_plans WHERE products_plans_id = ?",
          [plan_id]
        );
        let [rows2] = await pool.query(
          "SELECT * FROM products WHERE products_id = ?",
          [rows[0].products_id]
        );
        let [rows3] = await pool.query(
          "SELECT * FROM linktivity_plans WHERE linktivity_plans_id = ?",
          [rows[0].linktivity_plans_id]
        );
        return { rows, rows2, rows3 };
      });

      const productPlansResults = await Promise.all(productPlansPromises);

      // กำหนดวันที่ถัดไป
      const dateObj = new Date(date);
      dateObj.setDate(dateObj.getDate() + 200);
      const nextdate = dateObj.toISOString().split("T")[0];
      // ค้นหาใน data
      // ใช้ Set เพื่อลบค่าซ้ำ
      const matchingIds = [
        ...new Set(
          productPlansResults.flatMap((entry) =>
            entry.rows3
              .filter((row) => row.linktivity_plans_id === linktivity_plans_id)
              .map((row) => row.id)
          )
        ),
      ];
      // เรียก API ครั้งแรก
      let initialConfig = {
        method: "get",
        maxBodyLength: Infinity,
        url: "https://backoffice.japanallpass.com/api/timestamplinktivity/v1/get-availabilities-calendar",
        headers: {
          Cookie: "XSRF-TOKEN=...; laravel_session=...",
        },
      };

      const initialResponse = await axios.request(initialConfig);
      const { signature, timestamp } = initialResponse.data;

      let dataplane = [];

      // สำหรับแต่ละ products_plans_id เรียก API ครั้งที่สอง
      // for (const result of productPlansResults) {
      // const { rows, rows2, rows3 } = productPlansResults;

      let data = JSON.stringify({
        language_code: "EN",
        activity_id: productPlansResults[0].rows2[0].id_api,
        // "activity_id": rows2[0].id_api,
        target_date_from: date,
        target_date_to: nextdate,
        plan_start_time_from: "",
        plan_start_time_to: "",
      });

      let detailedConfig = {
        method: "post",
        maxBodyLength: Infinity,
        url: "https://api.linktivity.io/v1/get-availabilities-calendar",
        headers: {
          "grpc-metadata-timestamp": timestamp,
          "grpc-metadata-ota-id": "JAP",
          "grpc-metadata-group-id": "411",
          "grpc-metadata-api-key-id": "gUN8oWQXiQ1A10qZ",
          "grpc-metadata-signature-key": signature,
          "Content-Type": "application/json",
        },
        data: data,
      };
      // ตรงนี้
      const detailedResponse = await axios.request(detailedConfig);

      const matchingPlans = detailedResponse.data.plans.filter((plan) =>
        matchingIds.includes(plan.id)
      );
      // dataplane.push(matchingPlans);

      for (const plans of matchingPlans) {
        plans.daily_availabilities.forEach((availability) => {
          // เช็คว่ามีวันที่นี้ใน dataplane แล้วหรือยัง
          if (
            !dataplane.some((existing) => existing.date === availability.date)
          ) {
            dataplane.push(availability);
          }
        });
      }
      // }

      res.send({
        signature: signature,
        timestamp: timestamp,
        data: dataplane,
      });
    } catch (error) {
      console.error(error);
      res.status(500).send({ error: "Server error", error });
    }
  },
  getAllProductParamsSitmap: async (req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT product_params FROM products 
                WHERE status = 1 AND status_confirm = 1 AND products.source != ? AND products.source != ?`,
        ["airalo", "vacay"]
      );
      const [rows2] = await pool.query(
        `SELECT value FROM search_history 
                WHERE search_type = 'keyword'
                `
      );
      const data = rows.map((data) => ({
        loc: `https://japanallpass.com/products/${data.product_params}`,
        lastmod: new Date().toISOString(),
        changefreq: "daily",
        priority: 0.7,
      }));
      const data2 = rows2.map((data) => ({
        loc: `https://japanallpass.com/search/result?query=${encodeURIComponent(
          data.value
        )}`,
        lastmod: new Date().toISOString(),
        changefreq: "daily",
        priority: 0.7,
      }));
      res.status(200).json({
        message: "fetching all available products' params successfully",
        data: [...data, ...data2],
      });
    } catch (error) {
      console.error(error);
      res.status(500).send({ error: "Server error", error });
    }
  },
  offlineAllJTR: async (req, res) => {
    try {
      const update = await pool.query(`
                UPDATE products SET status = 0, status_confirm = 0 WHERE source = 'jtr'
            `);

      res.status(200).send({ message: "Products updated successfully." });
    } catch (error) {
      console.error("Database Update Error:", error);
      res.status(500).send({ error: "Server error", details: error.message });
    }
  },
};

module.exports = productController;
