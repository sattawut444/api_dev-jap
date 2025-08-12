const pool = require("../../database/index");
const axios = require("axios");

const xml2js = require("xml2js");
const { search } = require("../routes/basket.router");

const groupProducts = async (gropelist) => {
  const grouped = {};

  for (const item of gropelist) {
    const {
      products_id,
      package_product_list_id,
      package_product_id,
      products_plans_id,
      product_name,
      discount,
      discount_baht,
      original_amount,
      initial_price,
      calculated_price,
      created_at,
      updated_at,
      status_exp,
      qty,
      product_params,
      type_form_linktivity,
      product_return_name_title,
      product_return_policy_name_title,
      product_return_name,
      product_return_policy_name,
      source,
    } = item;
    if (!grouped[products_id]) {
      grouped[products_id] = {
        package_product_list_id,
        package_product_id,
        products_id,
        product_name,
        product_params,
        status_exp,
        form_id: type_form_linktivity,
        product_return_name_title,
        product_return_policy_name_title,
        product_return_name,
        product_return_policy_name,
        source,
        source,
        plan_products: [],
      };
    }
    try {
      const [rows] = await pool.query(
        `SELECT * FROM products_plans WHERE products_plans_id  = ?
        `,
        [products_plans_id]
      );

      if (source !== "jtr") {
        grouped[products_id].plan_products.push({
          products_plans_id,
          linktivity_plans_id: rows[0].linktivity_plans_id,
          discount,
          discount_baht,
          original_amount,
          initial_price: rows[0].initial_price,
          calculated_price,
          created_at,
          updated_at,
          count: qty,
          name_type: rows[0].name,
          plan_details: rows[0].day, // Include the fetched data
        });
      }
    } catch (error) {
      console.error("Database query error:", error);
    }
  }

  return Object.values(grouped);
};

const productsPackageControler = {
  getPackageForId: async (req, res) => {
    try {
      const nameSlugForPackage = req.params.slug;
      let data = [];

      const [rowsPackageForSlug] = await pool.query(
        `SELECT * 
                FROM package_product WHERE  status = 1 AND status_confirm = 1 AND 	package_product_params = ? `,
        nameSlugForPackage
      );
      if (!rowsPackageForSlug || rowsPackageForSlug.length === 0) {
        return res
          .status(404)
          .json({data, message: "Package not found", status: false });
      }
      const [rowsPackProductlist] = await pool.query(
        `SELECT
                package_product_list.package_product_id ,
                products.products_id,
                package_product_list.original_amount,
                package_product_list.initial_price,
                package_product_list.discount,
                package_product_list.discount_baht ,
                package_product_list.products_plans_id,
                package_product_list.qty ,
                products.product_name,
                products.product_params,
                products.status_exp ,
                products.type_form_linktivity,
                products.product_return_name_title,
                products.product_return_policy_name_title,
                products.product_return_name,
                products.product_return_policy_name,
                products.source 
                FROM package_product_list
                INNER JOIN products ON  package_product_list.products_id = products.products_id 
                WHERE  package_product_id = ? `,
        rowsPackageForSlug[0].package_product_id
      );
      const [rowImagePackage] = await pool.query(
        `SELECT  package_product_cover_img_id,
                 package_product_id,
                 url_img FROM package_product_cover_img WHERE package_product_id =? `,
        [rowsPackageForSlug[0].package_product_id]
      );
      const dataDetailForPackage = {
        ...rowsPackageForSlug[0],
        url_img: rowImagePackage,
      };

      const result = await groupProducts(rowsPackProductlist);

      data.push({ detial: dataDetailForPackage, productsList: result });
      res.status(200).json({ data, massage: "success", status: true });
    } catch (error) {
      console.error("Error executing query:", error);
      res
        .status(500)
        .json({ error: "Internal server error : ", error, status: false });
    }
  },
  getPackageForALL: async (req, res) => {
    try {
      let data = [];
      const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
      const limit = parseInt(req.query.limit) || null; // Default to 10 items per page if not provided
      const offset = (page - 1) * limit;
      const [rowsPackageForSlug] = await pool.query(
        `SELECT * FROM package_product WHERE  status = 1 AND status_confirm = 1  
        LIMIT ? OFFSET ? 
      `,
        [limit, offset]
      );
      if (rowsPackageForSlug.length === 0) {
        return res.status(400).json({ data: [], message: false });
      }

      const [countAllForPatition] = await pool.query(`SELECT
      COUNT(DISTINCT package_product.package_product_id) as total 
       FROM package_product
      `);
      0;

      for (const item of rowsPackageForSlug) {
        const [rowsPackProductlist] = await pool.query(
          `SELECT
            package_product_list.package_product_id,
            products.products_id,
            package_product_list.original_amount,
            package_product_list.initial_price,
            package_product_list.discount,
            package_product_list.discount_baht,
            package_product_list.products_plans_id,
            package_product_list.qty,
            products.product_name,
            products.product_params,
            products.status_exp,
            products.type_form_linktivity,
            products.product_return_name_title,
            products.product_return_policy_name_title,
            products.product_return_name,
            products.product_return_policy_name,
            products.source
          FROM package_product_list
          INNER JOIN products ON package_product_list.products_id = products.products_id
          WHERE package_product_id = ?`,
          [item.package_product_id]
        );
        const [countAllOrderSold] = await pool.query(
          `
        SELECT COUNT(DISTINCT o.order_id) AS totalSold
          FROM order_package_product opp
          INNER JOIN \`order\` o ON o.order_id = opp.order_id
          WHERE o.status = 1 AND opp.package_product_id = ?
      `,
          [item.package_product_id]
        );
        // console.log(`count for sold`, countAllOrderSold);
        const result = await groupProducts(rowsPackProductlist);

        const [rowImagePackage] = await pool.query(
          `SELECT * FROM package_product_cover_img WHERE package_product_id = ?`,
          [item.package_product_id]
        );

        let finalImage = "";

        if (rowImagePackage.length > 0) {
          const searchStatus = rowImagePackage.filter(
            (e) => e.status_home === 1
          );
          finalImage =
            searchStatus.length > 0
              ? searchStatus[0].url_img
              : rowImagePackage[0]?.url_img ?? "";
        }

        const tagsArray = item.tags
          ? item.tags
              .split(",")
              .map((tag) => tag.trim())
              .filter((tag) => tag.startsWith("#"))
              .map((tag) => tag.replace("#", ""))
          : [];

        const dataDetailForPackage = {
          ...item,
          url_img: finalImage,
          tags: tagsArray,
          totalSold: countAllOrderSold[0].totalSold,
        };

        data.push({ detail: dataDetailForPackage, productsList: result });
      }

      res
        .status(200)
        .json({ data, count: countAllForPatition[0].total, message: true });
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
};

module.exports = productsPackageControler;
