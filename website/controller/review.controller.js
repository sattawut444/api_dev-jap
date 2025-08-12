const pool = require("../../database/index");
const fs = require("fs");
const path = require('path');

function modDri(numId) {
  const sub1 = numId % 16;
  const sub1Hex = sub1.toString(16).padStart(2, '0').toUpperCase();
  const sub2 = numId % 4096;
  const sub2Hex = sub2.toString(16).padStart(3, '0').toUpperCase();
  const sub3Hex = numId.toString(16).padStart(6, '0').toUpperCase();

  return `${sub1Hex}/${sub2Hex}/${sub3Hex}`;
}

function maskName(name) {
  if (!name || name.length < 2) {
      return name; // If the name is too short, return it as is
  }

  // Get the first and last characters
  const firstChar = name.charAt(0);
  const lastChar = name.charAt(name.length - 1);

  // Create a string of asterisks based on the length of the name
  const maskedPart = '*'.repeat(name.length - 2);

  // Return the masked name with the first and last characters visible
  return `${firstChar}${maskedPart}${lastChar}`;
}

const reviewController = {
  getProductWatingForReview: async (req, res) => {
    const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
    const limit = parseInt(req.query.limit) || null; // Default to 9 items per page if not provided
    const offset = (page - 1) * limit;

    const { user_id } = req.params;

    // Fetch products that have been ordered but not yet reviewed, with pagination
    let products = [];
    if (page && limit) {
      [products] = await pool.query(
        `
        SELECT 
          order_traveler.*, 
          products.product_name, 
          pp1.day, 
          products.products_id,
          CONCAT(users_applications.firstname, ' ', users_applications.lastname) AS original_name
        FROM 
          order_traveler
        JOIN 
          \`order\` ON \`order\`.order_id = order_traveler.order_id
        JOIN 
          products_plans AS pp1 ON pp1.products_plans_id = order_traveler.products_plans_id
        LEFT JOIN 
          products_reviews ON products_reviews.products_id = order_traveler.products_id 
          AND products_reviews.user_id = \`order\`.users_applications_id 
          AND products_reviews.day = pp1.day
        JOIN 
          products ON products.products_id = order_traveler.products_id
        JOIN 
          users_applications ON users_applications.users_applications_id = \`order\`.users_applications_id 
        JOIN (
          SELECT 
            order_traveler.products_id, 
            order_traveler.products_plans_id, 
            MAX(\`order\`.created_at) AS latest_order_created_at
          FROM 
            order_traveler
          JOIN 
            \`order\` ON \`order\`.order_id = order_traveler.order_id
          JOIN 
            products_plans AS pp2 ON pp2.products_plans_id = order_traveler.products_plans_id
          WHERE 
            \`order\`.users_applications_id = ?
            AND \`order\`.status = 4
          GROUP BY 
            order_traveler.products_id, order_traveler.products_plans_id
        ) AS latest_orders ON 
          order_traveler.products_id = latest_orders.products_id 
          AND order_traveler.products_plans_id = latest_orders.products_plans_id
          AND \`order\`.created_at = latest_orders.latest_order_created_at
        WHERE 
          \`order\`.users_applications_id = ?
          AND (\`products_reviews\`.products_reviews_id IS NULL OR \`products_reviews\`.created_at < order_traveler.created_at)
          AND \`order\`.status = 4
        GROUP BY 
          order_traveler.products_id, 
          pp1.day
        ORDER BY 
          \`order\`.created_at DESC
        LIMIT ? OFFSET ?
        `,
        [user_id, user_id, limit, offset]
      );
    } else {
      [products] = await pool.query(
        `
        SELECT 
          order_traveler.*, 
          products.product_name, 
          pp1.day, 
          products.products_id,
          CONCAT(users_applications.firstname, ' ', users_applications.lastname) AS original_name
        FROM 
          order_traveler
        JOIN 
          \`order\` ON \`order\`.order_id = order_traveler.order_id
        JOIN 
          products_plans AS pp1 ON pp1.products_plans_id = order_traveler.products_plans_id
        LEFT JOIN 
          products_reviews ON products_reviews.products_id = order_traveler.products_id 
          AND products_reviews.user_id = \`order\`.users_applications_id 
          AND products_reviews.day = pp1.day
        JOIN 
          products ON products.products_id = order_traveler.products_id
        JOIN 
            users_applications ON users_applications.users_applications_id = \`order\`.users_applications_id 
        JOIN (
          SELECT 
            order_traveler.products_id, 
            order_traveler.products_plans_id, 
            MAX(\`order\`.created_at) AS latest_order_created_at
          FROM 
            order_traveler
          JOIN 
            \`order\` ON \`order\`.order_id = order_traveler.order_id
          JOIN 
            products_plans AS pp2 ON pp2.products_plans_id = order_traveler.products_plans_id
          WHERE 
            \`order\`.users_applications_id = ?
            AND \`order\`.status = 4
          GROUP BY 
            order_traveler.products_id, order_traveler.products_plans_id
        ) AS latest_orders ON 
          order_traveler.products_id = latest_orders.products_id 
          AND order_traveler.products_plans_id = latest_orders.products_plans_id
          AND \`order\`.created_at = latest_orders.latest_order_created_at
        WHERE 
          \`order\`.users_applications_id = ?
          AND (\`products_reviews\`.products_reviews_id IS NULL OR \`products_reviews\`.created_at < order_traveler.created_at)
          AND \`order\`.status = 4
        GROUP BY 
          order_traveler.products_id, 
          pp1.day
        ORDER BY 
          \`order\`.created_at DESC
        `,
        [user_id, user_id]
      );
    }

    // Process each product to include additional information and count data
    for (const product of products) {
      const productInfoQuery = `
        SELECT products.products_id, products_plans.products_plans_id, products.product_name, products.product_params, products_plans.day, products_plans.json_data, products.source
        FROM products
        JOIN products_plans ON products_plans.products_plans_id = ?
        WHERE products.products_id = ?
      `;

      const stringCustomizeJson = (json) => {
        const jsonObj = JSON.parse(json);
        const day = Object.entries(jsonObj)
        .map(([key, value]) => `${key}: ${value}`)
        .join(" | ");
        const day_plan = day || "";
        return day_plan;
      }
      let [product_info] = await pool.query(productInfoQuery, [product.products_plans_id, product.products_id]);
      product_info = product_info.map((item)=>(
        {...item, day: item.source === 'customize' ? stringCustomizeJson(item.day) :item.day, original_name:product.original_name}
      ))

      //fetch Image
      for (const item of product_info) {
        if (item.source === 'airalo') {
          const [result] = await pool.query("SELECT * FROM arl_operators   WHERE id = ?", [item.id_api]);
          if (result.length > 0) {
            item.url_img = result[0].image;
          } else {
            item.url_img = null
          }
        } else {
          const [result] = await pool.query("SELECT * FROM product_cover_img  WHERE products_id = ? AND status_home = 1", [item.products_id]);
          if (result.length > 0) {
            item.url_img = result[0].url_img;
          } else {
            const [result_none_status_home] = await pool.query("SELECT * FROM product_cover_img   WHERE products_id = ?", [item.products_id]);
            if (result_none_status_home && result_none_status_home.length > 0) {
              item.url_img = result_none_status_home[0].url_img;
            } else {
              item.url_img = ""
            }
          }
        }
      }
      
      product.product = product_info;

      // Get count of different traveler types for each product
      const [typeCounts] = await pool.query(
        `
        SELECT 
          order_traveler.type, 
          COUNT(*) AS count
        FROM 
          order_traveler
        JOIN 
          products_plans ON products_plans.products_plans_id = order_traveler.products_plans_id
        JOIN
          \`order\` ON \`order\`.order_id = order_traveler.order_id
        LEFT JOIN 
           products_reviews ON products_reviews.products_id = order_traveler.products_id 
           AND products_reviews.user_id = \`order\`.users_applications_id 
           AND products_reviews.day = products_plans.day
        WHERE 
          order_traveler.products_id = ? 
          AND order_traveler.order_id = ? 
          AND products_plans.day = ? 
          AND \`order\`.users_applications_id = ? 
        GROUP BY 
          order_traveler.type
        ORDER BY 
          order_traveler.created_at DESC;
        `,
        [product.products_id, product.order_id, product.day, user_id]
      );

      product.count = typeCounts;
    }

    // Prepare the result in the required structure
    const result = products.map((item) => ({
      product: item.product,
      count: item.count,
    }));



    // Return the paginated result with metadata
    res.json({
      data: result
    });
  },
  getProductWatingForReviewCount: async (req, res) => {

    const { user_id } = req.params;

    // ดึงผลิตภัณฑ์ที่มีการสั่งซื้อแต่ยังไม่มีการรีวิวล่าสุดหลังจากการสั่งซื้อ 
    // Calculate the total number of products for pagination metadata
    const [totalProducts] = await pool.query(
      `
      SELECT COUNT(DISTINCT order_traveler.products_id, products_plans.day) AS product_waiting_for_review_count
      FROM 
        order_traveler
      JOIN 
        \`order\` ON \`order\`.order_id = order_traveler.order_id
      JOIN 
        products_plans ON products_plans.products_plans_id = order_traveler.products_plans_id
      LEFT JOIN 
        products_reviews ON products_reviews.products_id = order_traveler.products_id 
        AND products_reviews.user_id = \`order\`.users_applications_id
        AND products_reviews.day = products_plans.day
      WHERE 
        \`order\`.users_applications_id = ?
        AND (\`products_reviews\`.products_reviews_id IS NULL OR \`products_reviews\`.created_at < order_traveler.created_at)
        AND \`order\`.status = 4;
      `,
      [user_id]
    );

    res.json({
      data: totalProducts
    })
  },
  checkAccessPermissions: async (req, res) => {
    try {
      const { user_id, products_id } = req.body;

      // Step 1: Check if there are any orders for this product by this user
      const [orders] = await pool.query(
        `SELECT * FROM \`order\` 
          JOIN order_traveler ON order_traveler.order_id = order.order_id
          WHERE order.users_applications_id = ? AND order_traveler.products_id = ?
          ORDER BY order_traveler.created_at DESC
          LIMIT 1
          `,
        [user_id, products_id]
      );

      if (orders.length === 0) {
        // No orders found for this product, permission denied
        return res.json({ permission: false, message: "No orders for this product" });
      }

      // Step 2: Check if a review already exists for this product by this user
      const [reviews] = await pool.query(
        `SELECT * FROM products_reviews WHERE user_id = ? AND products_id = ?
          ORDER BY created_at DESC
          LIMIT 1`
        ,
        [user_id, products_id]
      );

      if (reviews.length === 0) {
        // No review exists, user can review the product
        return res.json({ permission: true, message: "No review yet, permission granted" });
      }

      // Step 3: If a review exists, compare the order date and review date
      const latestOrder = orders[0]; // Assuming we get the latest order first (or sort it by created_at)
      const latestReview = reviews[0]; // Assuming we get the latest review

      if (new Date(latestOrder.created_at) > new Date(latestReview.created_at)) {
        // User has made a purchase after the last review, so permission is granted
        return res.json({ permission: true, message: "Newer order found, permission granted" });
      } else {
        // User has already reviewed after the latest purchase, permission denied
        return res.json({ permission: false, message: "Already reviewed after the latest purchase" });
      }

    } catch (error) {
      console.error("Error checking permisson:", error);  // Log the error for debugging
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }
  },
  createReview: async (req, res) => {
    try {
      const {
        user_id,
        products_id,
        products_plans_id,
        day,
        json_data,
        scores,
        comment,
        display_name,
        source,
      } = req.body;

      //Step 0: Find the lastest order that buy the targeted product
      const [orders] = await pool.query(
        `SELECT * FROM \`order\` 
        JOIN order_traveler ON order_traveler.order_id = order.order_id
        WHERE order.users_applications_id = ? AND order_traveler.products_id = ? AND order_traveler.products_plans_id = ?
        ORDER BY order_traveler.created_at DESC
        LIMIT 1
        `,
        [user_id, products_id, products_plans_id]
      );

      if (orders.length === 0) {
        // No orders found for this product, permission denied
        return res.status(404).json({ message: "No orders for this product" });
      }

      const order_id = orders[0].order_id;

      // Step 1: Insert review data into products_reviews table
      const insertReviewQuery = `
    INSERT INTO products_reviews (user_id, products_id, products_plans_id, day, order_id, scores, comment, display_name, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    `;
    let reviewValues = [];
    if(source === "customize"){
      reviewValues = [user_id, products_id, products_plans_id, json_data, order_id, scores, comment, display_name];
    }else{
      reviewValues = [user_id, products_id, products_plans_id, day, order_id, scores, comment, display_name];
    }

      const [reviewResult] = await pool.query(insertReviewQuery, reviewValues);
      const products_reviews_id = reviewResult.insertId;

      res.status(200).json({
        message: "Review created successfully",
        review_id: products_reviews_id
      });

    } catch (error) {
      console.error("Error checking permisson:", error);  // Log the error for debugging
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }

  },
  createReviewImages: async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
      }

      const { products_reviews_id } = req.query;
      const id = products_reviews_id; // Extract the ID from the request parameters

      // Construct the new image URL based on the generated directory
      const imageUrl = `/public-images/review/${modDri(id)}/${req.file.filename}`;

      // Save or update the new image URL in the database
      const [result] = await pool.query(
        `INSERT INTO products_reviews_images (products_reviews_id, image, created_at, updated_at) VALUES (?, ?, NOW(), NOW())`,
        [id, imageUrl]
      );

      // Check if the update was successful
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Update failed' });
      }

      // Respond with success and the new image URL
      res.status(200).json({
        message: 'Image uploaded, new image saved successfully',
        imageUrl: imageUrl
      });

    } catch (error) {
      console.error('Error handling request:', error);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  },
  createReviewVideos: async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
      }

      const { products_reviews_id } = req.query;
      const id = products_reviews_id; // Extract the ID from the request parameters

      // Construct the new image URL based on the generated directory
      const videoUrl = `/public-videos/review/${modDri(id)}/${req.file.filename}`;

      // Save or update the new image URL in the database
      const [result] = await pool.query(
        `INSERT INTO products_reviews_videos (products_reviews_id, video, created_at, updated_at) VALUES (?, ?, NOW(), NOW())`,
        [id, videoUrl]
      );

      // Check if the update was successful
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Update failed' });
      }

      // Respond with success and the new image URL
      res.status(200).json({
        message: 'Image uploaded, new video saved successfully',
        videoUrl: videoUrl
      });

    } catch (error) {
      console.error('Error handling request:', error);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  },
  getReviewHistory: async (req, res) => {
    try {
      const { products_id } = req.params;
      const { type } = req.query;
      const option = parseInt(req.query.option);
      const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
      const limit = parseInt(req.query.limit) || null; // Default to 3 items per page if not provided
      const offset = (page - 1) * limit;

      // Step 1: Fetch reviews for the given product with optional filters
      let reviews = [];

      if(type === "combo_jtr"){
         let [products_in_combo] = await pool.query(`
          SELECT products_id FROM products_group_combo_list WHERE list_products_id = ?
        `,[products_id]);     
        products_in_combo = products_in_combo.map(e=>e.products_id);
        const placeholders = products_in_combo.map(() => '?').join(', ');

        if (page && limit) {
          const reviewsQuery = `
              SELECT 
                products_reviews.*,
                GROUP_CONCAT(DISTINCT products_reviews_images.image) AS images,
                GROUP_CONCAT(DISTINCT products_reviews_videos.video) AS videos
              FROM 
                products_reviews
              LEFT JOIN 
                products_reviews_images 
              ON 
                products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
              LEFT JOIN 
                products_reviews_videos 
              ON 
                products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
              WHERE 
                products_reviews.products_id IN (${placeholders})
                ${option === 1 ? `AND scores = 5` : ""}
                ${option === 2 ? `AND scores = 4` : ""}
                ${option === 3 ? `AND scores = 3` : ""}
                ${option === 4 ? `AND scores = 2` : ""}
                ${option === 5 ? `AND scores = 1` : ""}
                ${option === 6 ? `AND (comment IS NOT NULL OR comment != "")` : ""}
              GROUP BY 
                products_reviews.products_reviews_id
              ${option === 7 ? `HAVING (COUNT(products_reviews_images.products_reviews_id) > 0 OR COUNT(products_reviews_videos.products_reviews_id) > 0)` : ""}
              ORDER BY 
                products_reviews.created_at DESC
              LIMIT ? OFFSET ?
            `;
          [reviews] = await pool.query(reviewsQuery, [...products_in_combo, limit, offset]);
        } else {
          const reviewsQuery = `
            SELECT 
              products_reviews.*,
              GROUP_CONCAT(DISTINCT products_reviews_images.image) AS images,
              GROUP_CONCAT(DISTINCT products_reviews_videos.video) AS videos
            FROM 
              products_reviews
            LEFT JOIN 
              products_reviews_images 
            ON 
              products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
            LEFT JOIN 
              products_reviews_videos 
            ON 
              products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
            WHERE 
                products_reviews.products_id IN (${placeholders})
              ${option === 1 ? `AND scores = 5` : ""}
              ${option === 2 ? `AND scores = 4` : ""}
              ${option === 3 ? `AND scores = 3` : ""}
              ${option === 4 ? `AND scores = 2` : ""}
              ${option === 5 ? `AND scores = 1` : ""}
              ${option === 6 ? `AND (comment IS NOT NULL OR comment != "")` : ""}
            GROUP BY 
              products_reviews.products_reviews_id
            ${option === 7 ? `HAVING (COUNT(products_reviews_images.products_reviews_id) > 0 OR COUNT(products_reviews_videos.products_reviews_id) > 0)` : ""}
            ORDER BY 
              products_reviews.created_at DESC
          `;
          [reviews] = await pool.query(reviewsQuery, [...products_in_combo]);
        }
      } else {
        if (page && limit) {
          const reviewsQuery = `
              SELECT 
                products_reviews.*,
                GROUP_CONCAT(DISTINCT products_reviews_images.image) AS images,
                GROUP_CONCAT(DISTINCT products_reviews_videos.video) AS videos
              FROM 
                products_reviews
              LEFT JOIN 
                products_reviews_images 
              ON 
                products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
              LEFT JOIN 
                products_reviews_videos 
              ON 
                products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
              WHERE 
                products_reviews.products_id = ?
                ${option === 1 ? `AND scores = 5` : ""}
                ${option === 2 ? `AND scores = 4` : ""}
                ${option === 3 ? `AND scores = 3` : ""}
                ${option === 4 ? `AND scores = 2` : ""}
                ${option === 5 ? `AND scores = 1` : ""}
                ${option === 6 ? `AND (comment IS NOT NULL OR comment != "")` : ""}
              GROUP BY 
                products_reviews.products_reviews_id
              ${option === 7 ? `HAVING (COUNT(products_reviews_images.products_reviews_id) > 0 OR COUNT(products_reviews_videos.products_reviews_id) > 0)` : ""}
              ORDER BY 
                products_reviews.created_at DESC
              LIMIT ? OFFSET ?
            `;
          [reviews] = await pool.query(reviewsQuery, [products_id, limit, offset]);
        } else {
          const reviewsQuery = `
            SELECT 
              products_reviews.*,
              GROUP_CONCAT(DISTINCT products_reviews_images.image) AS images,
              GROUP_CONCAT(DISTINCT products_reviews_videos.video) AS videos
            FROM 
              products_reviews
            LEFT JOIN 
              products_reviews_images 
            ON 
              products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
            LEFT JOIN 
              products_reviews_videos 
            ON 
              products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
            WHERE 
              products_reviews.products_id = ?
              ${option === 1 ? `AND scores = 5` : ""}
              ${option === 2 ? `AND scores = 4` : ""}
              ${option === 3 ? `AND scores = 3` : ""}
              ${option === 4 ? `AND scores = 2` : ""}
              ${option === 5 ? `AND scores = 1` : ""}
              ${option === 6 ? `AND (comment IS NOT NULL OR comment != "")` : ""}
            GROUP BY 
              products_reviews.products_reviews_id
            ${option === 7 ? `HAVING (COUNT(products_reviews_images.products_reviews_id) > 0 OR COUNT(products_reviews_videos.products_reviews_id) > 0)` : ""}
            ORDER BY 
              products_reviews.created_at DESC
          `;
          [reviews] = await pool.query(reviewsQuery, [products_id]);
        }
      }

      // If no reviews found, return an empty result
      if (reviews.length === 0) {
        return res.json({
          message: "No review history found",
          reviews: []
        });
      }

      // Step 2: Fetch associated user and latest product data for each review
      for (const review of reviews) {
        // Fetch user data
        const userQuery = `
            SELECT CONCAT(users_applications.firstname, ' ', users_applications.lastname) AS name, 
            users_applications.image
            FROM users_applications 
            WHERE users_applications_id = ?
          `;
        let [user] = await pool.query(userQuery, [review.user_id]);
        user = user.map((item)=>({...item, name:item.name ? (review.display_name === 1?item.name:maskName(item.name)) : "ยังไม่ระบุชื่อ"}))
        review.user = user[0];

        // Fetch latest order products associated with the review
        const orderProductQuery = `
            SELECT 
              order_product.*, 
              products.product_name, 
              products.product_params, 
              products_plans.day, 
              product_cover_img.url_img, 
              \`order\`.sum_price
            FROM 
              order_product 
            JOIN 
              \`order\` ON \`order\`.order_id = order_product.order_id
            JOIN 
              products ON products.products_id = order_product.products_id
            JOIN 
              products_plans ON products_plans.products_plans_id = order_product.products_plans_id
            JOIN 
              product_cover_img ON product_cover_img.products_id = order_product.products_id
            WHERE 
              order_product.order_id = ? 
              AND order_product.products_id = ?
          `;
        const [products_latest] = await pool.query(orderProductQuery, [review.order_id, review.products_id]);
        review.products_latest = products_latest;

        // Split images and videos into arrays
        review.images = review.images ? review.images.split(',') : [];
        review.videos = review.videos ? review.videos.split(',') : [];
      }

      // Step 3: Return the review history
      return res.json({
        data: reviews
      });

    } catch (error) {
      console.error("Error fetching review history:", error);
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }
  },
  getReviewHistoryCount: async (req, res) => {
    try {
      const { products_id } = req.params;
      const { type } = req.query;
      const option = parseInt(req.query.option);

      let reviewsQuery = []
      let products_in_combo = [];
      if(type === "combo_jtr"){
        [products_in_combo] = await pool.query(`
         SELECT products_id FROM products_group_combo_list WHERE list_products_id = ?
       `,[products_id]);     
       products_in_combo = products_in_combo.map(e=>e.products_id);
       const placeholders = products_in_combo.map(() => '?').join(', ');

      // Base count query
      reviewsQuery = `
      SELECT COUNT(DISTINCT products_reviews.products_reviews_id) AS review_number
      FROM products_reviews
      LEFT JOIN products_reviews_images ON products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
      LEFT JOIN products_reviews_videos ON products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
      WHERE products_reviews.products_id IN (${placeholders})`
     
     }else{
          // Base count query
          reviewsQuery = `
          SELECT COUNT(DISTINCT products_reviews.products_reviews_id) AS review_number
          FROM products_reviews
          LEFT JOIN products_reviews_images ON products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
          LEFT JOIN products_reviews_videos ON products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
          WHERE products_reviews.products_id = ?
        `;
     }

      // Apply different filtering based on the option value
      switch (option) {
        case 1:
          reviewsQuery += ` AND scores = 5`;
          break;
        case 2:
          reviewsQuery += ` AND scores = 4`;
          break;
        case 3:
          reviewsQuery += ` AND scores = 3`;
          break;
        case 4:
          reviewsQuery += ` AND scores = 2`;
          break;
        case 5:
          reviewsQuery += ` AND scores = 1`;
          break;
        case 6:
          reviewsQuery += ` AND (comment IS NOT NULL OR comment != "")`;
          break;
        case 7:
          reviewsQuery += `
              AND (products_reviews_images.products_reviews_id IS NOT NULL 
              OR products_reviews_videos.products_reviews_id IS NOT NULL)
            `;
          break;
        default:
          // No additional filter if no option matches
          break;
      }

      // Execute the query with `products_id` as the parameter
      let reviews = [];
      if(type === "combo_jtr"){
        [reviews] = await pool.query(reviewsQuery, [...products_in_combo]);
      } else {
        [reviews] = await pool.query(reviewsQuery, [products_id]);
      }

      // Return the count based on the applied filter
      return res.json({
        data: reviews[0] ? reviews[0].review_number : 0
      });

    } catch (error) {
      console.error("Error fetching review history count:", error);
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }
  },
  getReviewHistoryOptionCount: async (req, res) => {
    try {
      const { products_id } = req.params;

      // Define count queries for each option
      const option1 = `
          SELECT COUNT(DISTINCT products_reviews.products_reviews_id) AS review_number
          FROM products_reviews
          LEFT JOIN products_reviews_images ON products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
          LEFT JOIN products_reviews_videos ON products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
          WHERE products_reviews.products_id = ? AND products_reviews.scores = 5
        `;
      const option2 = `
          SELECT COUNT(DISTINCT products_reviews.products_reviews_id) AS review_number
          FROM products_reviews
          LEFT JOIN products_reviews_images ON products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
          LEFT JOIN products_reviews_videos ON products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
          WHERE products_reviews.products_id = ? AND products_reviews.scores = 4
        `;
      const option3 = `
          SELECT COUNT(DISTINCT products_reviews.products_reviews_id) AS review_number
          FROM products_reviews
          LEFT JOIN products_reviews_images ON products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
          LEFT JOIN products_reviews_videos ON products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
          WHERE products_reviews.products_id = ? AND products_reviews.scores = 3
        `;
      const option4 = `
          SELECT COUNT(DISTINCT products_reviews.products_reviews_id) AS review_number
          FROM products_reviews
          LEFT JOIN products_reviews_images ON products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
          LEFT JOIN products_reviews_videos ON products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
          WHERE products_reviews.products_id = ? AND products_reviews.scores = 2
        `;
      const option5 = `
          SELECT COUNT(DISTINCT products_reviews.products_reviews_id) AS review_number
          FROM products_reviews
          LEFT JOIN products_reviews_images ON products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
          LEFT JOIN products_reviews_videos ON products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
          WHERE products_reviews.products_id = ? AND products_reviews.scores = 1
        `;
      const option6 = `
          SELECT COUNT(DISTINCT products_reviews.products_reviews_id) AS review_number
          FROM products_reviews
          LEFT JOIN products_reviews_images ON products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
          LEFT JOIN products_reviews_videos ON products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
          WHERE products_reviews.products_id = ? AND (products_reviews.comment IS NOT NULL AND products_reviews.comment != "")
        `;
      const option7 = `
          SELECT COUNT(DISTINCT products_reviews.products_reviews_id) AS review_number
          FROM products_reviews
          LEFT JOIN products_reviews_images ON products_reviews_images.products_reviews_id = products_reviews.products_reviews_id
          LEFT JOIN products_reviews_videos ON products_reviews_videos.products_reviews_id = products_reviews.products_reviews_id
          WHERE products_reviews.products_id = ?
          AND (products_reviews_images.products_reviews_id IS NOT NULL OR products_reviews_videos.products_reviews_id IS NOT NULL)
        `;

      // Execute each query with `products_id` as the parameter
      const [option1_count] = await pool.query(option1, [products_id]);
      const [option2_count] = await pool.query(option2, [products_id]);
      const [option3_count] = await pool.query(option3, [products_id]);
      const [option4_count] = await pool.query(option4, [products_id]);
      const [option5_count] = await pool.query(option5, [products_id]);
      const [option6_count] = await pool.query(option6, [products_id]);
      const [option7_count] = await pool.query(option7, [products_id]);

      // Return the counts for each option
      return res.json({
        data: [
          { option: 1, count: option1_count[0].review_number },
          { option: 2, count: option2_count[0].review_number },
          { option: 3, count: option3_count[0].review_number },
          { option: 4, count: option4_count[0].review_number },
          { option: 5, count: option5_count[0].review_number },
          { option: 6, count: option6_count[0].review_number },
          { option: 7, count: option7_count[0].review_number },
        ]
      });

    } catch (error) {
      console.error("Error fetching review history count:", error);
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }
  },
  getReviewHistoryUser: async (req, res) => {
    try {
      const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
      const limit = parseInt(req.query.limit) || null; // Default to 10 items per page if not provided
      const offset = (page - 1) * limit;
      const { user_id } = req.params;

      // Step 1: Fetch reviews for the given user
      let reviews = [];
      if (page && limit) {
        const reviewsQuery = `
            SELECT products_reviews.*, 
            CONCAT(users_applications.firstname, ' ', users_applications.lastname) AS original_name,
            CONCAT(users_applications.firstname, ' ', users_applications.lastname) AS name, 
            users_applications.image
            FROM products_reviews 
            JOIN users_applications ON 
              users_applications.users_applications_id = products_reviews.user_id
            WHERE user_id = ?
            ORDER BY products_reviews.updated_at DESC
            LIMIT ? OFFSET ?
          `;
        [reviews] = await pool.query(reviewsQuery, [user_id, limit, offset]);
        reviews = reviews.map((item)=>({...item, name:item.name ? (item.display_name === 1?item.name:maskName(item.name)) : "ยังไม่ระบุชื่อ"}))
      } else {
        const reviewsQuery = `
            SELECT products_reviews.*, 
            CONCAT(users_applications.firstname, ' ', users_applications.lastname) AS original_name,
            CONCAT(users_applications.firstname, ' ', users_applications.lastname) AS name,
            users_applications.image
            FROM products_reviews 
            JOIN users_applications ON 
              users_applications.users_applications_id = products_reviews.user_id
            WHERE user_id = ?
            ORDER BY products_reviews.updated_at DESC
          `;
        [reviews] = await pool.query(reviewsQuery, [user_id]);
        reviews = reviews.map((item)=>({...item, name:item.name ? (item.display_name === 1?item.name:maskName(item.name)) : "ยังไม่ระบุชื่อ"}))
      }

      // If no reviews found, return an empty result
      if (reviews.length === 0) {
        return res.json({
          message: "No review history found",
          reviews: []
        });
      }

      // Step 2: Fetch associated images and associated lastest order products for each review
      for (const review of reviews) {
        const [dayResult] = await pool.query(
          `SELECT day FROM products_plans WHERE products_plans_id = ?`,
          [review.products_plans_id]
        );
        const day = dayResult[0]?.day;
        const orderProductQuery = `
            SELECT order_traveler.*, products.product_name, products.product_params, products_plans.day, products_plans.json_data, products.source
            FROM order_traveler 
            JOIN \`order\` ON order.order_id = order_traveler.order_id
            JOIN products ON products.products_id = order_traveler.products_id
            JOIN products_plans ON products_plans.products_plans_id = order_traveler.products_plans_id
            WHERE order_traveler.order_id = ? AND order_traveler.products_id = ? AND products_plans.day = ?
          `;

          const stringCustomizeJson = (json) => {
            const jsonObj = JSON.parse(json);
            const day = Object.entries(jsonObj)
            .map(([key, value]) => `${key}: ${value}`)
            .join(" | ");
            const day_plan = day || "";
            return day_plan;
          }
          let [products_lastest] = await pool.query(orderProductQuery, [review.order_id, review.products_id, day]);
          products_lastest = products_lastest.map((item)=>(
            {...item, day: item.source === 'customize' ? stringCustomizeJson(item.day) :item.day, json_data:item.json_data, source:item.source}
          ))

        //fetch Image
      for (const item of products_lastest) {
        if (item.source === 'airalo') {
          const [result] = await pool.query("SELECT * FROM arl_operators   WHERE id = ?", [item.id_api]);
          if (result.length > 0) {
            item.url_img = result[0].image;
          } else {
            item.url_img = null
          }
        } else {
          const [result] = await pool.query("SELECT * FROM product_cover_img  WHERE products_id = ? AND status_home = 1", [item.products_id]);
          if (result.length > 0) {
            item.url_img = result[0].url_img;
          } else {
            const [result_none_status_home] = await pool.query("SELECT * FROM product_cover_img   WHERE products_id = ?", [item.products_id]);
            if (result_none_status_home && result_none_status_home.length > 0) {
              item.url_img = result_none_status_home[0].url_img;
            } else {
              item.url_img = ""
            }
          }
        }
      }

        const group_count = products_lastest.reduce((acc, item) => {
          const existingType = acc.find((typeObj) => typeObj.type === item.type);
          if (existingType) {
            existingType.count += 1;
          } else {
            acc.push({ type: item.type, count: 1 });
          }
          return acc;
        }, []);

        products_lastest = [
          {
            product_name: products_lastest[0]?.product_name,
            product_params: products_lastest[0]?.product_params,
            day: products_lastest[0]?.day,
            json_data:  products_lastest[0]?.json_data,
            source: products_lastest[0]?.source,
            url_img: products_lastest[0]?.url_img,
            count: group_count
          }
        ]

        review.products_lastest = products_lastest;

        const imagesQuery = `
            SELECT image 
            FROM products_reviews_images 
            WHERE products_reviews_id = ?
          `;
        const [images] = await pool.query(imagesQuery, [review.products_reviews_id]);
        // Attach images to the review object
        review.images = images.map(imageObj => imageObj.image); // Attach the image paths to each review

        const videosQuery = `
            SELECT video 
            FROM products_reviews_videos 
            WHERE products_reviews_id = ?
          `;
        const [videos] = await pool.query(videosQuery, [review.products_reviews_id]);
        // Attach videos to the review object
        review.videos = videos.map(videoObj => videoObj.video); // Attach the video paths to each review
      }

      // Step 3: Return the review history
      return res.json({
        data: reviews
      });

    } catch (error) {
      console.error("Error fetching review history:", error);
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }
  },
  getReviewHistoryUserCount: async (req, res) => {
    try {
      const { user_id } = req.params;

      // Step 1: Fetch reviews for the given user
      const reviewsQuery = `
          SELECT COUNT(*) AS review_count
          FROM products_reviews 
          WHERE user_id = ?
          ORDER BY products_reviews.created_at DESC
        `;
      const [reviews] = await pool.query(reviewsQuery, [user_id]);

      // If no reviews found, return an empty result
      if (reviews.length === 0) {
        return res.json({
          message: "No review history found",
          reviews: []
        });
      }

      // Step 3: Return the review history
      return res.json({
        data: reviews
      });

    } catch (error) {
      console.error("Error fetching review history:", error);
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }
  },
  editReview: async (req, res) => {
    try {
      const {
        products_reviews_id,
        user_id,
        products_id,
        products_plans_id,
        day,
        json_data,
        scores,
        comment,
        display_name,
        source,
      } = req.body;

      const updateReviewQuery = `
            UPDATE products_reviews
            SET scores = ?, comment = ?, display_name = ?, updated_at = NOW()
            WHERE products_reviews_id = ? AND user_id = ? AND products_id = ? AND products_plans_id = ? AND day = ?
            `;
      let updateReviewValues = [];
      if(source === "customize"){
        updateReviewValues = [scores, comment, display_name, products_reviews_id, user_id, products_id, products_plans_id, json_data];
      } else {
        updateReviewValues = [scores, comment, display_name, products_reviews_id, user_id, products_id, products_plans_id, day];
      }
      await pool.query(updateReviewQuery, updateReviewValues);

      res.status(200).json({
        message: "Review updated successfully",
        review_id: products_reviews_id
      });

    } catch (error) {
      console.error("Error updating review:", error); // Log the error for debugging
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }
  },
  deleteReviewImages: async (req, res) => {
    try {
      const { images } = req.body;

      for (const image of images) {

        const imagePath = path.join(__dirname, '..', '..', image.replace('public-images','public/images'));

        // ตรวจสอบว่าไฟล์มีอยู่หรือไม่ และลบไฟล์
        if (fs.existsSync(imagePath)) {
          fs.unlink(imagePath, (err) => {
            if (err) {
              console.error(`Error deleting file: ${imagePath}`, err);
            } else {
              // console.log(`Successfully deleted file: ${imagePath}`);
            }
          });
        }

        // ลบข้อมูลรูปจากฐานข้อมูล
        const deleteReviewImageQuery = `
                DELETE FROM products_reviews_images
                WHERE image = ?
            `;

        await pool.query(deleteReviewImageQuery, [image]);
      }

      res.status(200).json({ status: "success" });

    } catch (error) {
      console.error("Error delete review's images:", error); // Log the error for debugging
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }
  },
  deleteReviewVideos: async (req, res) => {
    try {
      const { videos } = req.body;

      for (const video of videos) {

        const videoPath = path.join(__dirname, '..', '..', video.replace('public-videos','public/videos'));

        // ตรวจสอบว่าไฟล์มีอยู่หรือไม่ และลบไฟล์
        if (fs.existsSync(videoPath)) {
          fs.unlink(videoPath, (err) => {
            if (err) {
              console.error(`Error deleting file: ${videoPath}`, err);
            } else {
              console.log(`Successfully deleted file: ${videoPath}`);
            }
          });
        }

        // ลบข้อมูลรูปจากฐานข้อมูล
        const deleteReviewVideoQuery = `
                DELETE FROM products_reviews_videos
                WHERE video = ?
            `;

        await pool.query(deleteReviewVideoQuery, [video]);

      }

      res.status(200).json({
        status: "success"
      })

    } catch (error) {
      console.error("Error delete review's videos:", error); // Log the error for debugging
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }
  },
  getProductScore: async (req, res) => {
    try {

      const { products_id } = req.params;
      const { type } = req.query;

      let reviewQuery = []
      let reviewValues = [];
      if(type === "combo_jtr"){
        let [products_in_combo] = await pool.query(`
          SELECT products_id FROM products_group_combo_list WHERE list_products_id = ?
        `,[products_id]);     
        products_in_combo = products_in_combo.map(e=>e.products_id);
        const placeholders = products_in_combo.map(() => '?').join(', ');

        reviewQuery = `
        SELECT scores FROM products_reviews
        WHERE products_id IN (${placeholders})
        `;
        reviewCountQuery = `
        SELECT COUNT(*) as reviewer_number FROM products_reviews
        WHERE products_id IN (${placeholders})
        `;
        reviewValues = [...products_in_combo];

      }else{
        reviewQuery = `
        SELECT scores FROM products_reviews
        WHERE products_id = ?
        `;
        reviewCountQuery = `
        SELECT COUNT(*) as reviewer_number FROM products_reviews
        WHERE products_id = ?
        `;
         reviewValues = [products_id];
      }

      const [scores] = await pool.query(reviewQuery, reviewValues);
      const [reviewers] = await pool.query(reviewCountQuery, reviewValues);

      const sum_scores = scores.map(object => object.scores).reduce((a, b) => a + b, 0);
      const reviewer_number = reviewers[0].reviewer_number;
      const avg = parseFloat(reviewer_number) > 0 ? (sum_scores / reviewer_number).toFixed(2) : 0;

      res.json({
        data: parseFloat(avg)
      })

    }
    catch (error) {
      console.error("Error get product's score:", error); // Log the error for debugging
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }
  },
  getReviewHome: async (req, res) => {
    try {
      const page = 1; // Default to page 1 if not provided
      const limit = 4; // Default to 10 items per page if not provided
      const offset = (page - 1) * limit;

      // Step 1: Fetch reviews for the given user
      let reviews = [];
      if (page && limit) {
        const reviewsQuery = `
          SELECT *
          FROM products_reviews 
          WHERE scores = 5
          ORDER BY products_reviews.created_at DESC
          LIMIT ? OFFSET ?
        `;
        [reviews] = await pool.query(reviewsQuery, [limit, offset]);
      } else {
        const reviewsQuery = `
          SELECT *
          FROM products_reviews 
          WHERE scores = 5
          ORDER BY products_reviews.created_at DESC
        `;
        [reviews] = await pool.query(reviewsQuery, []);
      }

      // If no reviews found, return an empty result
      if (reviews.length === 0) {
        return res.json({
          message: "No review history found",
          reviews: []
        });
      }

      // Step 2: Fetch associated images and associated lastest order products for each review
      for (const review of reviews) {
        const userQuery = `
        SELECT * 
        FROM users_applications 
        WHERE users_applications_id = ?
      `;
        const [user] = await pool.query(userQuery, [review.user_id]);
        review.user = user[0];

        const orderProductQuery = `
          SELECT order_product.*, products.product_name, products.product_params, products_plans.day, \`order\`.sum_price, products.source
          FROM order_product 
          JOIN \`order\` ON order.order_id = order_product.order_id
          JOIN products ON products.products_id = order_product.products_id
          JOIN products_plans ON products_plans.products_plans_id = order_product.products_plans_id
          WHERE order_product.order_id = ? AND order_product.products_id = ?
        `;

        const stringCustomizeJson = (json) => {
          const jsonObj = JSON.parse(json);
          const day = Object.entries(jsonObj)
          .map(([key, value]) => `${key}: ${value}`)
          .join(" | ");
          const day_plan = day || "";
          return day_plan;
        }

        let [products_lastest] = await pool.query(orderProductQuery, [review.order_id, review.products_id]);
        products_lastest = products_lastest.map((item)=>(
          {...item, day: item.source === 'customize' ? stringCustomizeJson(item.day) :item.day}
        ))
  
        //fetch Image
        for (const item of products_lastest) {
          if (item.source === 'airalo') {
            const [result] = await pool.query("SELECT * FROM arl_operators   WHERE id = ?", [item.id_api]);
            if (result.length > 0) {
              item.url_img = result[0].image;
            } else {
              item.url_img = null
            }
          } else {
            const [result] = await pool.query("SELECT * FROM product_cover_img  WHERE products_id = ? AND status_home = 1", [item.products_id]);
            if (result.length > 0) {
              item.url_img = result[0].url_img;
            } else {
              const [result_none_status_home] = await pool.query("SELECT * FROM product_cover_img   WHERE products_id = ?", [item.products_id]);
              if (result_none_status_home && result_none_status_home.length > 0) {
                item.url_img = result_none_status_home[0].url_img;
              } else {
                item.url_img = ""
              }
            }
          }
        }

        review.products_lastest = products_lastest;

        const imagesQuery = `
          SELECT image 
          FROM products_reviews_images 
          WHERE products_reviews_id = ?
        `;
        const [images] = await pool.query(imagesQuery, [review.products_reviews_id]);
        // Attach images to the review object
        review.images = images.map(imageObj => imageObj.image); // Attach the image paths to each review

        const videosQuery = `
          SELECT video 
          FROM products_reviews_videos 
          WHERE products_reviews_id = ?
        `;
        const [videos] = await pool.query(videosQuery, [review.products_reviews_id]);
        // Attach videos to the review object
        review.videos = videos.map(videoObj => videoObj.video); // Attach the video paths to each review


      }

      // Step 3: Return the review history
      return res.json({
        data: reviews
      });

    } catch (error) {
      console.error("Error fetching review history:", error);
      return res.status(500).json({ message: "Internal server error", error: error.message });
    }
  },
};

module.exports = reviewController;