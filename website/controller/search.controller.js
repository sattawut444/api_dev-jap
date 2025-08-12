const pool = require("../../database/index");
const moment = require("moment");

function groupTravelersIntoOrderProducts(travelers) {
  // Create a Map to store grouped data
  const grouped = new Map();

  travelers.forEach((traveler) => {
    const {
      order_id,
      day,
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
      path_vouher2, // Destructure path_voucher from traveler object
    } = traveler;

    // Create a unique key for each combination of day and products_id
    const key = `${day}_${products_id}`;

    // If the key doesn't exist in the map, create an initial object
    if (!grouped.has(key)) {
      grouped.set(key, {
        order_id,
        form_product_id,
        product_name,
        image,
        day,
        products_id,
        count: [],
        total_price: {},
        sum_price: 0,
        status_download,
        order_traveler_names: [], // Initialize an empty array for traveler names
      });
    }

    // Get the existing object from the map
    const group = grouped.get(key);

    // Find if the type already exists in the count array
    let countItem = group.count.find((item) => item.name === type);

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
    });
  });

  // Convert the Map values to an array
  return Array.from(grouped.values());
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
        : "0.00";

    return avg;
  } catch (error) {
    console.error("Error get product's score:", error); // Log the error for debugging
    return error;
  }
};
const getProductDetailDataMore = async (value) => {
  const rows = await Promise.all(
    value.map(async (row) => {
      let rows6;
      if (row.source === "comboJTR") {
        const [first_product_in_combo_JTR] = await pool.query(
          `SELECT products_id FROM products_group_combo_list WHERE list_products_id = ?`,
          [row.products_id]
        );
        const comboProductId =
          first_product_in_combo_JTR[0]?.products_id || row.products_id;
        [rows6] = await pool.query(
          "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id ASC",
          [comboProductId]
        );
      } else {
        [rows6] = await pool.query(
          "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id ASC",
          [row.products_id]
        );
      }

      if (rows6.length > 0) {
        const diffDay = moment(new Date()).diff(
          moment(rows6[0].updated_at),
          "days"
        );
        row.initial_price = rows6[0].initial_price;

        const proPriceExiting = rows6.filter(
          (item) => parseFloat(item.price) > 0
        );

        if (proPriceExiting.length > 0) {
          row.product_price = proPriceExiting[0].price;
        } else if (
          ["0.00", "0"].includes(rows6[0].price) ||
          diffDay > 7
        ) {
          row.product_price = rows6[0].initial_price;
        } else {
          row.product_price = rows6[0].price;
        }
      } else {
        row.initial_price = null;
        row.price = null;
      }

      // Order product count
      const [rows7] = await pool.query(
        `SELECT o.status AS status, o.status_mail AS status_mail, 
                op.products_id AS product_id, op.adult_count, op.child_count 
         FROM order_product op 
         INNER JOIN \`order\` o ON op.order_id = o.order_id 
         WHERE op.products_id = ?`,
        [row.products_id]
      );

      if (rows7.length > 0) {
        const filtered = rows7.filter(
          (o) => o.status === 4 && o.status_mail === 1
        );

        const count = filtered.reduce((sum, cur) => {
          return (
            sum +
            (parseInt(cur.adult_count || 0) + parseInt(cur.child_count || 0))
          );
        }, 0);

        row.sold_product_count = count;
      } else {
        row.sold_product_count = 0;
      }

      // Flashsale filter
      if (
        row.promotion_start_date &&
        row.promotion_start_time &&
        row.promotion_end_date &&
        row.promotion_end_time
      ) {
        const currentDate = new Date();

        const [rows1] = await pool.query(
          `SELECT * FROM products 
           JOIN product_cover_img 
           ON products.products_id = product_cover_img.products_id 
           WHERE promotion_start_date IS NOT NULL AND products.products_id = ?`,
          [row.products_id]
        );

        const productInFlashsale = rows1.filter((product) => {
          const startDate = new Date(product.promotion_start_date);
          const endDate = new Date(product.promotion_end_date);

          const [sh, sm, ss] = product.promotion_start_time.split(":").map(Number);
          const [eh, em, es] = product.promotion_end_time.split(":").map(Number);

          startDate.setHours(sh, sm, ss);
          endDate.setHours(eh, em, es);

          return currentDate >= startDate && currentDate <= endDate;
        });

        if (productInFlashsale.length > 0) {
          for (const product of productInFlashsale) {
            const [plans] = await pool.query(
              "SELECT * FROM products_plans WHERE products_id = ?",
              [product.products_id]
            );

            row.flash_sale_price = [];
            if (plans.length > 1) {
              row.flash_sale_price = plans.map((p) => p.flash_sale_price);

              const prices = row.flash_sale_price
                .map(Number)
                .filter((n) => n !== 0);

              if (prices.length > 0) {
                row.flash_sale_min_price = Math.min(...prices);

                const matchingPlan = plans.find(
                  (p) =>
                    parseFloat(p.flash_sale_price) ===
                    parseFloat(row.flash_sale_min_price)
                );

                if (matchingPlan) {
                  row.product_price = matchingPlan.price;
                }
              } else {
                row.flash_sale_min_price = 0;
              }
            } else if (plans.length === 1) {
              row.flash_sale_price[0] = plans[0].flash_sale_price;
              row.flash_sale_min_price = plans[0].flash_sale_price;
            }

            // Date formatting
            const formatToThaiDDMMYYYY = (date) =>
              new Intl.DateTimeFormat("th-TH", {
                timeZone: "Asia/Bangkok",
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              }).format(date);

            row.startDate = product.promotion_start_date;
            row.startTime = product.promotion_start_time;
            row.endDate = product.promotion_end_date;
            row.endTime = product.promotion_end_time;

            row.formattedStartdate = formatToThaiDDMMYYYY(
              new Date(product.promotion_start_date)
            );
            row.formattedEnddate = formatToThaiDDMMYYYY(
              new Date(product.promotion_end_date)
            );

            const [stHr, stMin] = product.promotion_start_time.split(":");
            const [etHr, etMin] = product.promotion_end_time.split(":");

            row.formattedStarttime = `${stHr}:${stMin}`;
            row.formattedEndtime = `${etHr}:${etMin}`;
          }
        }
      }

      // Check popular status
      const [popular] = await pool.query(
        "SELECT * FROM popular_products WHERE products_id = ?",
        [row.products_id]
      );
      if (popular[0]) {
        row.status_popular = 1;
      }

      // Product scores
      const scores = await getProductScores(row.products_id);
      if (scores) {
        row.scores = scores;
      }

      return row;
    })
  );
  return rows;
};

async function getCategoryIds(values, table, column) {
  const placeholders = values.map(() => '?').join(',');
  const query = `SELECT ${column}, ${table}_id FROM ${table} WHERE ${column} IN (${placeholders})`;
  const [rows] = await pool.query(query, values);
  return rows.map(row => row[`${table}_id`]).join(',');
}

const searchController = {
  uploadSearchHistory: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        const {
          value,
          landing_page_url,
          banner_image,
          location_description,
          user_ip,
        } = req.body;

        let click_count = 1;
        let user_id = null;
        let xForwardedFor = null;
        let search_type = "keyword";

        if (sessionData) {
          user_id = sessionData.profile_id;
        } else {
          xForwardedFor = user_ip ? user_ip : req.headers["x-forwarded-for"];
        }

        // Check if an entry with the same value and user_id or public_ip already exists
        const checkQuery = `
                    SELECT search_id, click_count FROM search_history 
                    WHERE value = ? AND (user_id = ? OR public_ip = ?)
                `;
        const [existingRows] = await pool.query(checkQuery, [
          value,
          user_id,
          xForwardedFor,
        ]);

        if (existingRows.length > 0) {
          // If an entry exists, update the click_count and updated_at
          const updateQuery = `
                        UPDATE search_history 
                        SET click_count = click_count + 1, updated_at = NOW() 
                        WHERE search_id = ?
                    `;
          await pool.query(updateQuery, [existingRows[0].search_id]);
          res.status(200).json({
            message: "Search history updated successfully",
            search_id: existingRows[0].search_id,
          });
        } else {
          // If no entry exists, insert a new row
          const insertQuery = `
                        INSERT INTO search_history (user_id, public_ip, value, search_type, landing_page_url, banner_image, location_description, click_count, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
                    `;
          const [result] = await pool.query(insertQuery, [
            user_id,
            xForwardedFor,
            value,
            search_type,
            landing_page_url,
            banner_image,
            location_description,
            click_count,
          ]);

          res.status(201).json({
            message: "Search history uploaded successfully",
            search_id: result.insertId,
          });
        }
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error", details: error });
    }
  },
  getSearch: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        const { public_ip, page = 1, limit = 10 } = req.query;

        // Set up pagination
        const offset = (page - 1) * limit;
        let user_id = null;

        if (sessionData) {
          user_id = sessionData.profile_id;
        }

        // Basic query to select from search_history with optional filters
        let query = `
                SELECT search_id, user_id, public_ip, value, search_type, landing_page_url, banner_image, location_description, click_count, created_at, updated_at
                FROM search_history
            `;
        const params = [];

        // Filter by user_id or public_ip if provided
        if (user_id) {
          query += " WHERE user_id = ?";
          params.push(user_id);
        } else if (public_ip) {
          query += " WHERE public_ip = ?";
          params.push(public_ip);
        }

        // Add pagination
        query += " ORDER BY created_at DESC LIMIT ? OFFSET ?";
        params.push(parseInt(limit), parseInt(offset));

        // Execute query
        const [rows] = await pool.query(query, params);

        // Count total entries for pagination
        let countQuery = "SELECT COUNT(*) as total FROM search_history";
        if (user_id) {
          countQuery += " WHERE user_id = ?";
        } else if (public_ip) {
          countQuery += " WHERE public_ip = ?";
        }
        const [countRows] = await pool.query(
          countQuery,
          user_id ? [user_id] : public_ip ? [public_ip] : []
        );

        const total = countRows[0].total;

        // Query to get popular search terms by grouping `value` and summing `click_count`
        const popularQuery = `
                SELECT value, SUM(click_count) AS total_clicks
                FROM search_history
                GROUP BY value
                ORDER BY total_clicks DESC
                LIMIT 10
            `;
        const [popularSearches] = await pool.query(popularQuery);

        //Query popular province
        const popularLocationQuery = `
                SELECT * FROM search_history WHERE search_type = ? AND is_popular = ?
                `;
        const [popularLocation] = await pool.query(popularLocationQuery, [
          "province",
          1,
        ]);

        res.status(200).json({
          data: {
            historySearches: rows,
            popularSearches: popularSearches,
            areaPopulars: popularLocation,
          },
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total,
            totalPages: Math.ceil(total / limit),
          },
        });
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error", details: error });
    }
  },
  deleteSearchHistory: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        const { user_ip } = req.body;

        let user_id = null;
        let xForwardedFor = null;

        if (sessionData) {
          user_id = sessionData.profile_id;
        } else {
          xForwardedFor = user_ip ? user_ip : req.headers["x-forwarded-for"];
        }

        if (user_id) {
          const checkQuery = `
                    DELETE FROM search_history 
                    WHERE user_id = ? 
                `;
          await pool.query(checkQuery, [user_id]);
        } else {
          const checkQuery = `
                    DELETE FROM search_history 
                    WHERE public_ip = ?
                `;
          await pool.query(checkQuery, [xForwardedFor]);
        }

        res.status(201).json({ message: "Search history delete successfully" });
      });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error", details: error });
    }
  },
  product: async (req, res) => {
    try {
      const page = req.query.page ? parseInt(req.query.page) : null;
      const limit = req.query.limit ? parseInt(req.query.limit) : null;
      const offset = page && limit ? (page - 1) * limit : null;
      const search =
        typeof req.body.search === "string" ? req.body.search.trim() : "";
      const region = req.query.region;
      const filter2 = req.query.filter2;
      const filter1 = req.query.filter1;
      const train = req.query.train;
      const trainticket = req.query.trainticket;
      const attrationType = req.query.attraction_type;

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

      // Execute the query using the pool
      let query;
      let queryForPackage;
      let queryParams;
      let queryParamsPackage;

      if (page && limit) {
        query = `SELECT DISTINCT p.*
            FROM products p
            LEFT JOIN products_tage pt ON p.products_id = pt.products_id
            LEFT JOIN tags t ON t.tags_id = pt.tags_id
            LEFT JOIN (
                SELECT products_id, initial_price
                FROM products_plans pp
                    WHERE initial_price = (
                        SELECT MIN(initial_price)
                        FROM products_plans
                        WHERE products_id = pp.products_id
                    )
                    ORDER BY products_id, initial_price
                    LIMIT 1
            ) pp ON pp.products_id = p.products_id
            LEFT JOIN products_main_categories ON products_main_categories.products_id = p.products_id
            ${
              train
                ? `
                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = p.products_id
                `
                : `
                LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = p.products_id
                `
            }
            ${
              trainticket
                ? `
                LEFT JOIN products_main_sub_categories3 ON products_main_sub_categories3.products_id = p.products_id
                `
                : ""
            }
            ${
              attrationType
                ? `
                LEFT JOIN products_main_sub_categories4 ON products_main_sub_categories4.products_id = p.products_id
                `
                : ""
            }
            ${
              filter2 && filter2 === "4"
                ? `
                RIGHT JOIN popular_products ON popular_products.products_id = p.products_id
                `
                : ""
            }
            WHERE (p.product_name LIKE ? OR t.name LIKE ?)
            AND p.status = 1
            AND p.source NOT IN (?, ?)
            AND p.status_confirm = 1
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
                CONCAT(p.promotion_start_date,' ', p.promotion_start_time) <= NOW()
                AND CONCAT(p.promotion_end_date,' ', p.promotion_end_time) >= NOW()
                )
                `
                : ""
            }
            ${resultFilter1 ? resultFilter1 : ""}
            ${
              filter2 && filter2 === "1"
                ? "ORDER BY pp.initial_price ASC"
                : ""
            }
            ${
              filter2 && filter2 === "2"
                ? "ORDER BY pp.initial_price DESC"
                : ""
            }
            LIMIT ? OFFSET ? 
            `;
        queryForPackage = `SELECT DISTINCT pp.*             
                    FROM package_product pp               
                    WHERE (pp.name LIKE ? OR pp.tags LIKE ? )             
                    AND pp.status = 1             
                    AND pp.status_confirm = 1 
                    LIMIT ? OFFSET ? 
                    ;
            `;

        queryParams = [
          `%${search}%`,
          `%${search}%`,
          "airalo",
          "vacay",
          limit,
          offset,
        ];
        queryParamsPackage = [`%${search}%`, `%${search}%`, limit, offset];
      } else {
        query = `SELECT DISTINCT p.*
                FROM products p
                LEFT JOIN products_tage pt ON p.products_id = pt.products_id
                LEFT JOIN tags t ON t.tags_id = pt.tags_id
                LEFT JOIN (
                SELECT products_id, initial_price
                FROM products_plans pp
                    WHERE initial_price = (
                        SELECT MIN(initial_price)
                        FROM products_plans
                        WHERE products_id = pp.products_id
                    )
                    ORDER BY products_id, initial_price
                    LIMIT 1
                ) pp ON pp.products_id = p.products_id
                LEFT JOIN products_main_categories ON products_main_categories.products_id = p.products_id
                ${
                  train
                    ? `
                    LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = p.products_id
                    `
                    : `
                    LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = p.products_id
                    `
                }
                ${
                  trainticket
                    ? `
                    LEFT JOIN products_main_sub_categories3 ON products_main_sub_categories3.products_id = p.products_id
                    `
                    : ""
                }
                ${
                  attrationType
                    ? `
                    LEFT JOIN products_main_sub_categories4 ON products_main_sub_categories4.products_id = p.products_id
                    `
                    : ""
                }
                ${
                  filter2 && filter2 === "4"
                    ? `
                    RIGHT JOIN popular_products ON popular_products.products_id = p.products_id
                    `
                    : ""
                }
                WHERE (p.product_name LIKE ? OR t.name LIKE ?)
                AND p.status = 1
                AND p.source NOT IN (?, ?)
                AND p.status_confirm = 1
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
                    CONCAT(p.promotion_start_date,' ', p.promotion_start_time) <= NOW()
                    AND CONCAT(p.promotion_end_date,' ', p.promotion_end_time) >= NOW()
                    )
                    `
                    : ""
                }
                ${resultFilter1 ? resultFilter1 : ""}
                ${
                filter2 && filter2 === "1"
                    ? "ORDER BY pp.initial_price ASC"
                    : ""
                }
                ${
                filter2 && filter2 === "2"
                    ? "ORDER BY pp.initial_price DESC"
                    : ""
                }
                `;
        queryForPackage = `SELECT DISTINCT pp.*             
                        FROM package_product pp               
                        WHERE (pp.name LIKE ? OR pp.tags LIKE ? )             
                        AND pp.status = 1             
                        AND pp.status_confirm = 1 
                        ;
                `;

        queryParams = [`%${search}%`, `%${search}%`, "airalo", "vacay"];
        queryParamsPackage = [`%${search}%`, `%${search}%`];
      }

      let [sub_rows1] = await pool.query(query, queryParams);
      let [sub_rows2] = await pool.query(queryForPackage, queryParamsPackage);
      let rows = [...sub_rows1];
      let rows2 = [...sub_rows2];

      countQuery = `SELECT COUNT(DISTINCT p.products_id) AS total_searched_products
                FROM products p
                LEFT JOIN products_tage pt ON p.products_id = pt.products_id
                LEFT JOIN tags t ON t.tags_id = pt.tags_id
                LEFT JOIN (
                SELECT products_id, initial_price
                FROM products_plans pp
                    WHERE initial_price = (
                        SELECT MIN(initial_price)
                        FROM products_plans
                        WHERE products_id = pp.products_id
                    )
                    ORDER BY products_id, initial_price
                    LIMIT 1
                ) pp ON pp.products_id = p.products_id
                LEFT JOIN products_main_categories ON products_main_categories.products_id = p.products_id
                ${
                  train
                    ? `
                    LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = p.products_id
                    `
                    : `
                    LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = p.products_id
                    `
                }
                ${
                  trainticket
                    ? `
                    LEFT JOIN products_main_sub_categories3 ON products_main_sub_categories3.products_id = p.products_id
                    `
                    : ""
                }
                ${
                  attrationType
                    ? `
                    LEFT JOIN products_main_sub_categories4 ON products_main_sub_categories4.products_id = p.products_id
                    `
                    : ""
                }
                ${
                  filter2 && filter2 === "4"
                    ? `
                    RIGHT JOIN popular_products ON popular_products.products_id = p.products_id
                    `
                    : ""
                }
                WHERE (p.product_name LIKE ? OR t.name LIKE ?)
                AND p.status = 1
                AND p.source NOT IN (?, ?)
                AND p.status_confirm = 1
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
                    CONCAT(p.promotion_start_date,' ', p.promotion_start_time) <= NOW()
                    AND CONCAT(p.promotion_end_date,' ', p.promotion_end_time) >= NOW()
                    )
                    `
                    : ""
                }
                ${resultFilter1 ? resultFilter1 : ""}
                ${
                filter2 && filter2 === "1"
                    ? "ORDER BY pp.initial_price ASC"
                    : ""
                }
                ${
                filter2 && filter2 === "2"
                    ? "ORDER BY pp.initial_price DESC"
                    : ""
                }
                `;
      countParams = [`%${search}%`, `%${search}%`, "airalo", "vacay"];
      let [count] = await pool.query(countQuery, countParams);
      count = count[0]? count[0].total_searched_products : 0;

      if (rows.length === 0 && rows2.length === 0) {
        return res.json({
          data: [],
        });
      }
      if (rows.length > 0) {
        rows = await Promise.all(
          rows.map(async (item) => {
            const [existing_selected_image] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
              [item.products_id]
            );
        
            if (existing_selected_image.length > 0) {
              item.url_img = existing_selected_image[0].url_img;
            } else {
              const [result] = await pool.query(
                "SELECT * FROM product_cover_img WHERE products_id = ?",
                [item.products_id]
              );
              item.url_img = result[0]?.url_img || null;
            }
        
            return item;
          })
        );
      }
      if (rows2.length > 0) {
        rows2 = await Promise.all(
          rows2.map(async (item) => {
            const [existing_selected_image] = await pool.query(
              `SELECT * FROM package_product_cover_img 
               WHERE package_product_id = ? AND status_home = 1`,
              [item.package_product_id]
            );
        
            if (existing_selected_image.length > 0) {
              item.url_img = existing_selected_image[0].url_img;
            } else {
              const [result] = await pool.query(
                "SELECT * FROM package_product_cover_img WHERE package_product_id = ?",
                [item.package_product_id] // <-- Fixed to use correct ID key
              );
              item.url_img = result[0]?.url_img || null;
            }
        
            return item;
          })
        );
      }
      rows = await getProductDetailDataMore(rows);

      // Process and add product_params and product_url_img to each row
      const processedRows = rows.map((row) => ({
        ...row,
        product_url_img: `${process.env.API_WEB_ORIGIN}/images2` + row.url_img,
      }));

      const [search_history] = await pool.query(
        `SELECT value, value_en, value_zh_cn, search_type, landing_page_url, country, country_en, country_zh_cn, SUM(click_count) AS total_clicks
                 FROM search_history 
                 WHERE (value LIKE ? OR value_en LIKE ? OR value_zh_cn LIKE ?) 
                 GROUP BY value
                 ORDER BY total_clicks DESC
                 LIMIT ? OFFSET ?
                 `,
        [`%${search}%`, `%${search}%`, `%${search}%`, limit || 6, offset || 0]
      );

      if (processedRows.length > 0) {
        res.json({
          data: processedRows,
          dataPackage: rows2,
          search: search_history,
          count: count,
        });
      } else {
        res.json([]);
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error", details: error });
    }
  },
  // product: async (req, res) => {
  //   try {
  //     console.log("working");
  
  //     // Pagination setup
  //     const page = req.query.page ? parseInt(req.query.page) : 1;
  //     const limit = req.query.limit ? parseInt(req.query.limit) : 10;
  //     const offset = (page - 1) * limit;
  
  //     // Query parameters
  //     const search = typeof req.body.search === "string" ? req.body.search.trim() : "";
  //     const region = req.query.region;
  //     const filter1 = req.query.filter1;
  //     const filter2 = req.query.filter2;
  //     const train = req.query.train;
  //     const trainticket = req.query.trainticket;
  //     const attrationType = req.query.attraction_type;
  
  //     let conditions = [];
  //     let regionArray, trainArray, trainticketArray, attractionTypeArray;
  //     let regionJoin, trainJoin, trainticketJoin, attractionTypeJoin;
  
  //     // Optimize category lookups
  //     if (region) {
  //       regionArray = region.split(",");
  //       const regionIds = await getCategoryIds(regionArray, 'main_categories', 'name');
  //       regionJoin = regionIds ? `main_categories_id IN (${regionIds})` : null;
  //     }
  
  //     if (train) {
  //       trainArray = train.split(",");
  //       const trainIds = await getCategoryIds(trainArray, 'main_sub_categories2', 'name');
  //       trainJoin = trainIds ? `main_sub_categories2_id IN (${trainIds})` : null;
  //     }
  
  //     if (trainticket) {
  //       trainticketArray = trainticket.split(",");
  //       const trainticketIds = await getCategoryIds(trainticketArray, 'main_sub_categories3', 'name');
  //       trainticketJoin = trainticketIds ? `main_sub_categories3_id IN (${trainticketIds})` : null;
  //     }
  
  //     if (attrationType) {
  //       attractionTypeArray = attrationType.split(",");
  //       const attractionTypeIds = await getCategoryIds(attractionTypeArray, 'main_sub_categories4', 'name');
  //       attractionTypeJoin = attractionTypeIds ? `main_sub_categories4_id IN (${attractionTypeIds})` : null;
  //     }
  
  //     // Conditions array to build WHERE clause
  //     if (regionJoin) conditions.push(regionJoin);
  //     if (trainJoin) conditions.push(trainJoin);
  //     if (trainticketJoin) conditions.push(trainticketJoin);
  //     if (attractionTypeJoin) conditions.push(attractionTypeJoin);
  
  //     // Filter1 for pricing
  //     let resultFilter1;
  //     if (filter1 && filter1 !== "null") {
  //       const parts = filter1.split(",");
  //       resultFilter1 = `AND products_plans.initial_price BETWEEN ${parts[0]} AND ${parts[1]}`;
  //     } else {
  //       resultFilter1 = null;
  //     }
  
  //     // Main query
  //     let query = `
  //       SELECT DISTINCT p.products_id, p.*
  //       FROM products p
  //       LEFT JOIN products_tage pt ON p.products_id = pt.products_id
  //       LEFT JOIN tags t ON t.tags_id = pt.tags_id
  //       LEFT JOIN products_plans ON products_plans.products_id = p.products_id
  //       LEFT JOIN products_main_categories ON products_main_categories.products_id = p.products_id
  //       ${train ? `LEFT JOIN products_main_sub_categories2 ON products_main_sub_categories2.products_id = p.products_id` : ""}
  //       ${trainticket ? `LEFT JOIN products_main_sub_categories3 ON products_main_sub_categories3.products_id = p.products_id` : ""}
  //       ${attrationType ? `LEFT JOIN products_main_sub_categories4 ON products_main_sub_categories4.products_id = p.products_id` : ""}
  //       ${filter2 === "4" ? `RIGHT JOIN popular_products ON popular_products.products_id = p.products_id` : ""}
  //       WHERE (p.product_name LIKE ? OR t.name LIKE ?)
  //       AND p.status = 1
  //       AND p.source NOT IN (?, ?)
  //       AND p.status_confirm = 1
  //       ${conditions.length > 0 ? `AND (${conditions.join(" AND ")})` : ""}
  //       ${filter2 === "4" ? "AND popular_products.popular_product_id IS NOT NULL" : ""}
  //       ${filter2 === "3" ? `AND CONCAT(p.promotion_start_date,' ', p.promotion_start_time) <= NOW() AND CONCAT(p.promotion_end_date,' ', p.promotion_end_time) >= NOW()` : ""}
  //       ${resultFilter1 ? resultFilter1 : ""}
  //       ${filter2 === "1" ? "ORDER BY products_plans.initial_price ASC" : ""}
  //       ${filter2 === "2" ? "ORDER BY products_plans.initial_price DESC" : ""}
  //       LIMIT ? OFFSET ?
  //     `;
  
  //     // Query params for main product query
  //     const queryParams = [`%${search}%`, `%${search}%`, "airalo", "vacay", limit, offset];
  
  //     // Fetching main product rows
  //     let [products] = await pool.query(query, queryParams);
  
  //     // Fetch package products
  //     let [sub_rows2] = await pool.query(`
  //       SELECT DISTINCT pp.* FROM package_product pp
  //       WHERE pp.name LIKE ? OR pp.tags LIKE ?
  //       AND pp.status = 1 AND pp.status_confirm = 1
  //       LIMIT ? OFFSET ?`, 
  //       [`%${search}%`, `%${search}%`, limit, offset]);
  
  //     // Process product images in bulk for better performance
  //     const productIds = products.map(item => item.products_id);
  //     let images = []
  //     [images] = await pool.query(`
  //       SELECT products_id, url_img FROM product_cover_img WHERE products_id IN (?) AND status_home = 1`,
  //       [productIds]);
  //     if(images.length === 0){
  //       [images] = pool.query(`SELECT products_id, url_img FROM product_cover_img WHERE products_id IN (?)`,
  //       [productIds]);
  //     }
  
  //     // Map images to corresponding products
  //     products = products.map(product => {
  //       const image = images.find(img => img.products_id === product.products_id);
  //       return { ...product, url_img: image ? image.url_img : null };
  //     });
  
  //     // Count query for pagination
  //     const countQuery = `
  //       SELECT COUNT(DISTINCT p.products_id) AS total_searched_products
  //       FROM products p
  //       LEFT JOIN products_tage pt ON p.products_id = pt.products_id
  //       LEFT JOIN tags t ON t.tags_id = pt.tags_id
  //       WHERE (p.product_name LIKE ? OR t.name LIKE ?)
  //       AND p.status = 1
  //       AND p.source NOT IN (?, ?)
  //       AND p.status_confirm = 1
  //       ${conditions.length > 0 ? `AND (${conditions.join(" AND ")})` : ""}
  //     `;
  //     const [countResult] = await pool.query(countQuery, queryParams.slice(0, 4));
  //     const count = countResult[0]?.total_searched_products || 0;
  
  //     // Search history query
  //     const [search_history] = await pool.query(`
  //       SELECT value, value_en, value_zh_cn, value_zh_cn, search_type, landing_page_url, country, country_en, country_zh_cn, SUM(click_count) AS total_clicks
  //       FROM search_history 
  //       WHERE value LIKE ? OR value_en LIKE ? OR value_zh_cn LIKE ? 
  //       GROUP BY value
  //       ORDER BY total_clicks DESC
  //       LIMIT ? OFFSET ?`,
  //       [`%${search}%`, `%${search}%`, `%${search}%`, limit || 6, offset || 0]);
  
  //     // Return the final response
  //     res.json({
  //       data: products,
  //       dataPackage: sub_rows2,
  //       search: search_history,
  //       count: count,
  //     });
  
  //   } catch (error) {
  //     console.error("Error executing query:", error);
  //     res.status(500).json({ error: "Internal server error", details: error });
  //   }
  // },
  orderHistory: async (req, res) => {
    try {
      const { textValue, profile_id } = req.body;

      const updateQuery = `SELECT 
                \`order\`.* ,
                coupons.coupon_name,
                coupons.discount_type,
                coupons.discount_amount,
                coupons.coupon_start_date,
                coupons.coupon_start_time,
                coupons.coupon_end_date,
                coupons.coupon_end_time
            FROM 
                \`order\`
            LEFT JOIN
                coupons ON coupons.coupons_id = \`order\`.coupons_id
            WHERE \`order\`.number_order LIKE CONCAT('%', ?, '%') AND users_applications_id = ?
            ORDER BY created_at DESC`;

      const updateValues = [textValue, profile_id];
      const [rows] = await pool.query(updateQuery, updateValues);

      for (const order of rows) {
        const order_id = order.order_id;
        //normal product
        const [order_travelers] = await pool.query(
          `
                      SELECT 
                        order_traveler.*, 
                        products.product_name AS product_name, 
                        products_plans.day, 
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
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.image = result[0].url_img;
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
              const [result] = await pool.query(
                "SELECT * FROM product_cover_img WHERE products_id = ?",
                [item2.products_id]
              );
              item2.image = result[0].url_img;
            }
          }

          const order_products =
            groupTravelersIntoOrderProducts(order_travelers2);
          item.product_in_tripplanner = order_products;
        }

        order.order_products_tripplanner = order_travelers_tripplanner;
      }

      res.json(rows);
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error", details: error });
    }
  },
  airport: async (req, res) => {
    try {
      const { textValue } = req.body;

      const updateQuery = `SELECT * FROM airports 
                WHERE ( name_en LIKE ? OR name_th LIKE ? OR code LIKE ? OR country_en LIKE ? OR country_th LIKE ? ) AND status = ?
                `;
      const updateValues = [
        `%${textValue}%`,
        `%${textValue}%`,
        `%${textValue}%`,
        `%${textValue}%`,
        `%${textValue}%`,
        1,
      ];

      const [rows1] = await pool.query(updateQuery, updateValues);

      if (rows1.length > 0) {
        res.json(rows1);
      } else {
        res.json([]);
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error", details: error });
    }
  },
  favoriteProduct: async (req, res) => {
    try {
      const { textValue, user_id } = req.body;
      const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
      const limit = parseInt(req.query.limit) || null; // Default to 10 items per page if not provided
      const offset = (page - 1) * limit;

      // console.log({ textValue, user_id, limit,offset  })

      let selectQuery = `
                SELECT * FROM products
                JOIN favorite_products ON products.products_id = favorite_products.product_id
                WHERE favorite_products.user_id = ?
                AND (products.product_name LIKE ? OR products.desciption_name LIKE ?)
                ORDER BY favorite_products.created_at DESC
                `;

      // Add LIMIT and OFFSET only if limit is provided
      if (limit && !isNaN(limit)) {
        selectQuery += ` LIMIT ?`;
        if (offset && !isNaN(offset)) {
          selectQuery += ` OFFSET ?`;
        }
      }

      // Prepare query values
      let selectValues = [user_id, `%${textValue}%`, `%${textValue}%`];

      // Add limit and offset to the values array if they are provided
      if (limit && !isNaN(limit)) {
        selectValues.push(limit);
        if (offset && !isNaN(offset)) {
          selectValues.push(offset);
        }
      }

      // Execute the query
      let [rows1] = await pool.query(selectQuery, selectValues);

      //fetch Image
      for (const item of rows1) {
        if (item.source === "airalo") {
          const [result] = await pool.query(
            "SELECT * FROM arl_operators   WHERE id = ?",
            [item.id_api]
          );
          if (result.length > 0) {
            item.url_img = result[0].image;
          } else {
            item.url_img = null;
          }
        } else {
          const [result] = await pool.query(
            "SELECT * FROM product_cover_img   WHERE products_id = ? AND status_home = 1",
            [item.product_id]
          );
          if (result.length > 0) {
            item.url_img = result[0].url_img;
          } else {
            const [result_none_status_home] = await pool.query(
              "SELECT * FROM product_cover_img   WHERE products_id = ?",
              [item.product_id]
            );
            if (result_none_status_home && result_none_status_home.length > 0) {
              item.url_img = result_none_status_home[0].url_img;
            } else {
              item.url_img = null;
            }
          }
        }
      }

      rows1 = await getProductDetailDataMore(rows1);

      if (rows1.length > 0) {
        res.json(rows1);
      } else {
        res.json([]);
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error", details: error });
    }
  },
  review: async (req, res) => {
    try {
      const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
      const limit = parseInt(req.query.limit) || null; // Default to 10 items per page if not provided
      const offset = (page - 1) * limit;
      const { user_id, textValue } = req.body;

      // console.log({
      //     page,
      //     limit,
      //     offset,
      //     user_id,
      //     textValue
      // })

      // Step 1: Fetch reviews for the given user
      let reviewsQuery = `
              SELECT products_reviews.*
              FROM products_reviews 
              JOIN products ON products.products_id = products_reviews.products_id
              WHERE user_id = ?
              AND (products.product_name LIKE ? OR products.desciption_name LIKE ?)
              ORDER BY products_reviews.created_at DESC
            `;

      // Apply LIMIT and OFFSET only if limit is provided
      if (limit && !isNaN(limit)) {
        reviewsQuery += ` LIMIT ?`;
        if (!isNaN(offset)) {
          reviewsQuery += ` OFFSET ?`;
        }
      }

      const queryParams = [user_id, `%${textValue}%`, `%${textValue}%`];

      // Add limit and offset to query params if they are provided
      if (limit && !isNaN(limit)) {
        queryParams.push(limit);
        if (!isNaN(offset)) {
          queryParams.push(offset);
        }
      }

      const [reviews] = await pool.query(reviewsQuery, queryParams);

      // If no reviews found, return an empty result
      if (reviews.length === 0) {
        return res.json({
          message: "No review history found",
          reviews: [],
        });
      }

      // Step 2: Fetch associated images and associated lastest order products for each review
      for (const review of reviews) {
        const orderProductQuery = `
                SELECT order_product.*, products.product_name, products.product_params, products_plans.day, product_cover_img.url_img, \`order\`.sum_price
                FROM order_product 
                JOIN \`order\` ON order.order_id = order_product.order_id
                JOIN products ON products.products_id = order_product.products_id
                JOIN products_plans ON products_plans.products_plans_id = order_product.products_plans_id
                JOIN product_cover_img ON product_cover_img.products_id = order_product.products_id
                WHERE order_product.order_id = ? AND order_product.products_id = ?
              `;
        const [products_lastest] = await pool.query(orderProductQuery, [
          review.order_id,
          review.products_id,
        ]);
        review.products_lastest = products_lastest;

        const imagesQuery = `
                SELECT image 
                FROM products_reviews_images 
                WHERE products_reviews_id = ?
              `;
        const [images] = await pool.query(imagesQuery, [
          review.products_reviews_id,
        ]);
        // Attach images to the review object
        review.images = images.map((imageObj) => imageObj.image); // Attach the image paths to each review

        const videosQuery = `
                SELECT video 
                FROM products_reviews_videos 
                WHERE products_reviews_id = ?
              `;
        const [videos] = await pool.query(videosQuery, [
          review.products_reviews_id,
        ]);
        // Attach videos to the review object
        review.videos = videos.map((videoObj) => videoObj.video); // Attach the video paths to each review
      }

      // Step 3: Return the review history
      if (reviews.length > 0) {
        res.json({
          data: reviews,
        });
      } else {
        res.json({
          data: [],
        });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error", details: error });
    }
  },
};

module.exports = searchController;
