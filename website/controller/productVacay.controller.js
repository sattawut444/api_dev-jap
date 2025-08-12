const pool = require("../../database/index");
const axios = require("axios");
const xml2js = require("xml2js");
const moment = require("moment");

const productAiraloController = {
  // Post API Order Create Test ----------------------------------------
  OrderCreate: async (req, res) => {
    try {
      const body = req.body; // เข้าถึงข้อมูลใน request body
      // Username และ Password ที่ใช้ในการตรวจสอบสิทธิ์
      const username = body.username;
      const password = body.password;
      // data body
      const bodyData = {
        customerId: body.customerId,
        interfaceName: body.interfaceName,
        refOrder: body.refOrder,
        topupOrder: body.topupOrder,
      };
      let data = [];
      // สร้าง HTTP header สำหรับ Basic Authentication
      const authHeader = "Basic " + Buffer.from(`${username}:${password}`).toString("base64");
      /// ตัวอย่างการส่งข้อมูลโดยใช้ Axios พร้อม await เพื่อรอคำขอให้เสร็จสิ้น
      const response = await axios.post(
        "https://api-esim.vacay.asia/th/rest/V1/vacayapi/order/create",
        bodyData,
        {
          headers: {
            Authorization: authHeader,
            "Content-Type": "application/json", // กำหนดประเภทของเนื้อหาเป็น JSON
          },
        }
      );
      if (response && response.data) {
        data.push(response.data);
      }
      if (data.length == 0) {
        res.status(404).json({ error: "No data found" });
      } else {
        res.status(200).json({ data: data, totelData: data.length });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  // Post API Order Detail Test ----------------------------------------
  OrderDetail: async (req, res) => {
    try {
      const body = req.query;
      let data = [];
      // สร้าง HTTP header สำหรับ Basic Authentication
      const authHeader =
        "Basic " +
        Buffer.from(`${body.username}:${body.password}`).toString("base64");
      /// ตัวอย่างการส่งข้อมูลโดยใช้ Axios พร้อม await เพื่อรอคำขอให้เสร็จสิ้น
      const response = await axios.get(
        `https://api-esim.vacay.asia/th/rest/V1/vacayapi/order/getDetail/customerId/${body.customerId}/orderId/${body.orderId}`,
        {
          headers: {
            Authorization: authHeader,
            "Content-Type": "application/json", // กำหนดประเภทของเนื้อหาเป็น JSON
          },
        }
      );
      if (response && response.data) {
        data.push(response.data);
      }
      if (data.length == 0) {
        res.status(404).json({ error: "No data found" });
      } else {
        res.status(200).json({ data: data, totelData: data.length });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  // Get Product ----------------------------------------
  GetProduct: async (req, res) => {
    try {
      const body = req.query;
      let country = "";
      let region = "";
      if (body.country) {
        // Using parameterized queries to prevent SQL injection
        const [countryData] = await pool.query(
          `SELECT id FROM vc_packages WHERE supported_countries = ?`,
          [body.country]
        );
        const [regionData] = await pool.query(
          `SELECT id FROM vc_region WHERE name = ?`,
          [body.country]
        );

        if (countryData.length > 0) {
          country = body.country;
        }
        if (regionData.length > 0) {
          region = regionData[0].id;
        }
      }
      let packages = "";
      if(!body.category) { 
        const [package] = await pool.query(
          `
            SELECT
                products.products_id as id,
                products.id_api,
                products_plans.products_plans_id,
                products.product_name as name,
                products.desciption_name,
                vc_packages.pk_id,
                products_plans.name as type,
                vc_packages.totalGB,
                products_plans.day,
                vc_packages.4G_5G as internet,
                vc_packages.data,
                vc_packages.data_details,
                vc_packages.resource,
                vc_packages.brand,
                vc_packages.system,
                vc_packages.validity_date,
                vc_packages.activate_within,
                vc_packages.remark,
                products_plans.category,
                products_plans.initial_price,
                products_plans.flash_sale_price,
                products_plans.price,
                products.type_form_linktivity as form_product,
                products.promotion_start_date,
                products.promotion_end_date,
                products.promotion_start_time,
                products.promotion_end_time,
                products.updated_at
            FROM products
            INNER JOIN vc_packages ON products.id_api = vc_packages.id
            INNER JOIN products_plans ON products.products_id  = products_plans.products_id 
            WHERE (vc_packages.supported_countries = ? OR vc_packages.region = ?) 
            AND products.source = 'vacay' 
            AND products.status = 1
            AND products.status_confirm = 1
        `,
          [country, region]
        );
        packages = package
      }else{
        const [package] = await pool.query(
          `
              SELECT
                  products.products_id as id,
                  products.id_api,
                  products_plans.products_plans_id,
                  products.product_name as name,
                  products.desciption_name,
                  vc_packages.pk_id,
                  products_plans.name as type,
                  vc_packages.totalGB,
                  products_plans.day,
                  vc_packages.4G_5G as internet,
                  vc_packages.data,
                  vc_packages.data_details,
                  vc_packages.resource,
                  vc_packages.brand,
                  vc_packages.system,
                  vc_packages.validity_date,
                  vc_packages.activate_within,
                  vc_packages.remark,
                  products_plans.category,
                  products_plans.initial_price,
                  products_plans.flash_sale_price,
                  products_plans.price,
                  products.type_form_linktivity as form_product,
                  products.promotion_start_date,
                  products.promotion_end_date,
                  products.promotion_start_time,
                  products.promotion_end_time,
                  products.updated_at
              FROM products
              INNER JOIN vc_packages ON products.id_api = vc_packages.id
              INNER JOIN products_plans ON products.products_id  = products_plans.products_id 
              WHERE (vc_packages.supported_countries = ? OR vc_packages.region = ?) 
              AND products.source = 'vacay' 
              AND products.status = 1
              AND products.status_confirm = 1
              AND TRIM(products_plans.category) = TRIM(?)
          `,
          [country, region, body.category]
        );
        packages = package
      }
      for(const item of packages){
            const [existing_selected_image] = await pool.query("SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1", [item.id]);
            if(existing_selected_image.length > 0){
            item.product_cover_img_id = existing_selected_image[0].product_cover_img_id;
            item.image = existing_selected_image[0].url_img;
            }else{
            const [result] = await pool.query("SELECT * FROM product_cover_img WHERE products_id = ?", [item.id]);
            if(result.length > 0){
              item.product_cover_img_id = result[0].product_cover_img_id;
              item.image = result[0].url_img;
            }else{
              item.product_cover_img_id = "";
              item.image = "";
            }
            }
      }


      let packagesData = await Promise.all(
        packages.map(async (data) => {
          const [formProduct] = await pool.query(
            "SELECT * FROM form_product WHERE form_product_id = ?",
            [data.form_product]
          );
          if (formProduct[0]) {
            data.form_product = formProduct[0];
          }
          const parts = data.day.split(" - ").map((part) => part.trim());
          const products_plans_day = data.day;
          const promotionStartDate = moment(data.promotion_start_date).format(
            "YYYY-MM-DD"
          );
          const promotionStartTime = data.promotion_start_time;
          const promotionEndDate = moment(data.promotion_end_date).format(
            "YYYY-MM-DD"
          );
          const promotionEndTime = data.promotion_end_time;
          if (promotionStartDate && promotionStartTime) {
            const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
            data.promotion_start_datetime = moment(
              startDateTime,
              moment.ISO_8601
            ).format("YYYY-MM-DDTHH:mm:ss");
          } else {
            data.promotion_start_datetime = null;
          }
          if (promotionEndDate && promotionEndTime) {
            const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
            data.promotion_end_datetime = moment(
              endDateTime,
              moment.ISO_8601
            ).format("YYYY-MM-DDTHH:mm:ss");
          } else {
            data.promotion_end_datetime = null;
          }
          const now = moment();
          let diffDay = moment(new Date()).diff(
            moment(data.updated_at),
            "days"
          );
          let isPromotionPeriod =
            data.promotion_start_datetime &&
            data.promotion_end_datetime &&
            now.isBetween(
              data.promotion_start_datetime,
              data.promotion_end_datetime
            );
          if (isPromotionPeriod && data.flash_sale_price > 0) {
            data.product_price = data.flash_sale_price;
          } else {
            if (data.price === "0.00" || data.price === "0" || diffDay > 7) {
              data.product_price = data.initial_price;
            } else {
              data.product_price = data.price;
            }
          }
          return {
            id: data.id,
            id_api: data.id_api,
            products_plans_id: data.products_plans_id,
            name: data.name,
            pk_id: data.pk_id,
            type: data.type,
            category: data.category,
            totalGB: data.totalGB,
            day: data.day,
            products_plans_day: products_plans_day,
            internet: data.internet,
            data: data.data,
            data_details: data.data_details,
            resource: body.country,
            brand: data.brand,
            system: data.system,
            validity_date: data.validity_date,
            activate_within: data.activate_within,
            remark: data.remark,
            initial_price: data.initial_price,
            flash_sale_price: data.flash_sale_price,
            price: data.price,
            form_product: data.form_product,
            image: data.image,
            desciption_name: data.desciption_name,
            updated_at: data.updated_at,
          };
        })
      );
      const data = packagesData;
      if (data.length === 0) {
        res.status(404).json({ error: "No data found" });
      } else {
        res.status(200).json({ data: data, totelData: data.length });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  // Get Detail ----------------------------------------
  GetDetail: async (req, res) => {
    try {
      const { id } = req.params;
      const [data] = await pool.query(`
                SELECT
                    id,
                    data_details,
                    remark,
                    4G_5G as internet,
                    supported_countries as countries,
                    apn,
                    network,
                    brand,
                    system,
                    created_at,
                    updated_at
                FROM vc_packages
                WHERE vc_packages.id = '${id}'
            `);
      if (data.length === 0) {
        res.status(404).json({ error: "No data found" });
      } else {
        res.status(200).json({ data: data, totelData: data.length });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  GetCategories: async (req, res) => {
  try {
    const [categories] = await pool.query(`
      SELECT DISTINCT(TRIM(category)) AS category
    FROM products_plans
    JOIN products ON products.products_id = products_plans.products_id
    LEFT JOIN vc_packages ON vc_packages.id = products.id_api
    WHERE category IS NOT NULL
      AND products.status = 1
      AND products.status_confirm = 1
      AND vc_packages.id IS NOT NULL
    ORDER BY products_plans.updated_at ASC;
    `)

    res.status(200).json({ categories: categories, totelData: categories.length });

  } catch (error) {
    console.error("Error executing query:", error);
    res.status(500).json({ error: "Internal server error : ", error });
  }
  }
};

module.exports = productAiraloController;
