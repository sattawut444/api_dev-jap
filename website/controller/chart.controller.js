const pool = require("../../database/index");

const chatController = {
  Products: async (req, res) => {
    try {
      const data = [];
      const [products] = await pool.query(
        "SELECT * FROM products WHERE status = 1 AND status_confirm = 1 AND source NOT IN (?, ?)",
        ["airalo", "vacay"]
      );

      for (const product of products) {
        let rows6 = [];
        if (product.source === "comboJTR") {
          const [first_product_in_combo_JTR] = await pool.query(
            `SELECT 
                products_group_combo_list.products_id, 
                products_group_combo.products_group_combo_name, 
                products_group_combo.product_params 
             FROM products_group_combo_list 
             JOIN products_group_combo 
             ON products_group_combo.products_group_combo_id = products_group_combo_list.products_group_combo_id
             WHERE products_group_combo_list.list_products_id = ?`,
            [product.products_id]
          );

          if (first_product_in_combo_JTR.length > 0) {
            [rows6] = await pool.query(
              "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id ASC",
              [first_product_in_combo_JTR[0].products_id]
            );

            data.push({
              id: product.products_id,
              name: first_product_in_combo_JTR[0].products_group_combo_name,
              description: product.description_name,
              link: `https://japanallpass.com/products_/${first_product_in_combo_JTR[0].product_params}`,
            });
          }
        } else {
          [rows6] = await pool.query(
            "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id ASC",
            [product.products_id]
          );

          data.push({
            id: product.products_id,
            name: product.product_name,
            description: product.description_name,
            link: `https://japanallpass.com/products/${product.product_params}`,
          });
        }
      }

      res.json({ data });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },


  PackageChat: async (req, res) => {
    try {
      // ✅ ดึงข้อมูล products ทั้งหมด
      const [products] = await pool.query(
        "SELECT products_id, product_name, desciption_name FROM products WHERE status = 1 AND status_confirm = 1 AND source = 'package_chat'"
      );

      // ✅ เช็คว่ามีข้อมูลหรือไม่
      if (!products || products.length === 0) {
        return res.status(404).json({
          success: false,
          message: "No products found for package_chat",
        });
      }

      // ✅ ดึง products_id ทั้งหมดเพื่อนำไปใช้ใน WHERE IN
      const productIds = products.map((p) => p.products_id);

      // ✅ ใช้ Promise.all() เพื่อดึงข้อมูลจาก product_cover_img และ products_plans ในครั้งเดียว
      const [coverImages, productsPlans] = await Promise.all([
        pool.query(
          `SELECT products_id, url_img FROM product_cover_img WHERE products_id IN (?)`,
          [productIds]
        ),
        pool.query(
          `SELECT products_id, day, initial_price, products_plans_id FROM products_plans WHERE products_id IN (?)`,
          [productIds]
        ),
      ]);

      // ✅ แปลงข้อมูล coverImages เป็น object { products_id: url_img }
      const coverImageMap = {};
      coverImages[0].forEach((img) => {
        coverImageMap[img.products_id] =
          (process.env.API_WEB_ORIGIN || "") + '/images/' + img.url_img;
      });

      // ✅ แปลงข้อมูล productsPlans เป็น object { products_id: { day, initial_price } } (เลือกแค่แผนแรก)
      const productsPlansMap = {};
      productsPlans[0].forEach((plan) => {
        if (!productsPlansMap[plan.products_id]) {
          productsPlansMap[plan.products_id] = {
            productsPlansId: plan.products_plans_id,
            day: plan.day,
            initial_price: plan.initial_price,
          };
        }
      });

      // ✅ สร้าง array `data` ที่รวมข้อมูล `products` + `cover_image` + `plans` (เลือกแผนแรกเท่านั้น)
      const data = products.map((product) => ({
        id: product.products_id,
        name: product.product_name,
        desciption: product.desciption_name,
        cover_image: coverImageMap[product.products_id] || null, // ถ้าไม่มีให้เป็น `null`
        day: productsPlansMap[product.products_id]?.day || null, // ถ้าไม่มีให้เป็น `null`
        products_plans_id: productsPlansMap[product.products_id]?.productsPlansId || null, // ถ้าไม่มีให้เป็น `null`
        initial_price:
          productsPlansMap[product.products_id]?.initial_price || null, // ถ้าไม่มีให้เป็น `null`
      }));

      // ✅ ส่งข้อมูลกลับไปที่ client
      return res.status(200).json({
        success: true,
        data: data,
      });
    } catch (error) {
      console.error("❌ Error in PackageChat:", error);
      return res.status(500).json({
        success: false,
        error: "Internal Server Error",
      });
    }
  },
};

module.exports = chatController;
