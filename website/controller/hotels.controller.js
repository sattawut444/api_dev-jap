const pool = require("../../database/index");
const moment = require("moment");
const hotelsController = {
  CancelBooking: async (req, res) => {
    try {
      const id = req.params.id;
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  GetHotelsList: async (req, res) => {
    try {
      const name = req.query.name || "";
      const params = [];
      const paramsForStock = [];
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const offset = (page - 1) * limit;
      const sort = req.query.sort || "created_at";
      const order = req.query.order || "DESC";
      const checkIn = req.query.checkIn
      ? moment(req.query.checkIn).format("YYYY-MM-DD")
      : moment().format("YYYY-MM-DD");
    
    const checkOut = req.query.checkOut
      ? moment(req.query.checkOut).format("YYYY-MM-DD")
      : moment().add(1, "days").format("YYYY-MM-DD");
    

      // const name = req.query.name || '';
      // const search = req.query.search || '';
      // const type = req.query.type || '';
      // const facilities = req.query.facilities || '';
      // const price = req.query.price || '';
      // const rating = req.query.rating || '';
      // const distance = req.query.distance || '';
      // const amenities = req.query.amenities || '';
      let query = `
        SELECT
          products.products_id,
          products.product_name,
          products.detail,
          products.id_api,
          products.status,
          products.created_at,
          products.updated_at,
          products.type_form_linktivity AS form_id,
          products.product_params,
          products.desciption_name_title,
          products.desciption_name,
          products.highlight_name_title,
          products.highlight_name,
          products.about_us_name_title,
          products.about_us_name,
          products.special_offer_name_title,
          products.special_offer_name,
          products.voucher_note_name_title,
          products.voucher_note_name,
          products.contact_name_title,
          products.contact_name,
          products.product_return_name_title,
          products.product_return_name,
          products.product_return_policy_name_title,
          products.product_return_policy_name,
          products.promotion_start_date,
          products.promotion_start_time,
          products.promotion_end_date,
          products.promotion_end_time,
          hotel.address,
          hotel.type,
          hotel.facilities,
          hotel.url_google_map
        FROM products
        JOIN hotel ON products.id_api = hotel.id
        WHERE products.source = ? AND products.status = 1 AND products.status_confirm = 1  AND products.source = "hotel_hokuto"

      `;

      let queryPlans = `
        SELECT
          products_plans.products_plans_id,
          products_plans.hotels_plans_id,
          products_plans.name AS plan_name,
          products_plans.day AS day_name,
          products_plans.original_amount,
          products_plans.status AS plan_status,
          hotel_plans.all_room,
          hotel_plans.remaining_rooms,
          products_plans.initial_price,
          products_plans.price,
          products_plans.flash_sale_price,
          hotel_plans.number_beds,
          hotel_plans.number_guests,
          (
            SELECT  COALESCE(MAX(hotel_stock.stock - hotel_stock.in_use), 0) 
            FROM hotel_stock
            WHERE hotel_stock.hotel_plans_id = hotel_plans.id
              AND hotel_stock.stock > 0
              AND hotel_stock.date >= ? AND hotel_stock.date <= ?
          ) AS total_stock
        FROM products_plans
        JOIN hotel_plans ON products_plans.hotels_plans_id = hotel_plans.id
        WHERE products_plans.products_id = ? AND products_plans.status = 1
        LIMIT 4
      `;

      // นับ total_stock ได้โดยรวม stock ของทุก hotel_plans_id ที่เกี่ยวข้องกับ products_id ที่ระบุ
      let queryPlans2 = `
              SELECT SUM(max_stock) as total_stock FROM (
                SELECT MAX(hotel_stock.stock - hotel_stock.in_use) as max_stock
                FROM hotel_stock
                JOIN hotel_plans ON hotel_stock.hotel_plans_id = hotel_plans.id
                JOIN products_plans ON hotel_plans.id = products_plans.hotels_plans_id
                WHERE products_plans.products_id = ? AND products_plans.status = 1
                  AND hotel_stock.stock > 0
                  ${checkIn && checkOut ? 'AND hotel_stock.date >= ? AND hotel_stock.date <= ?' : ''}
                GROUP BY hotel_plans.id
              ) as subquery
      `;

      let queryProductCoverImg = `
                SELECT
                    product_cover_img.url_img ,
                    product_cover_img.status_home
                FROM product_cover_img
                WHERE product_cover_img.products_id = ?
            `;
    if (checkIn && checkOut) {
              paramsForStock.push(checkIn, checkOut);
              
     }
      if (name) {
        query += " AND products.product_name LIKE ?";
        params.push("hotel_hokuto");
        params.push(`%${name}%`);
      } else {
        params.push("hotel_hokuto");
      }



      query += " LIMIT ? OFFSET ?";
      params.push(limit, offset);
      const [rows] = await pool.query(query, params);
      const data = await Promise.all(
        rows.map(async (row) => {
          let facilityNames = [];

          const [rowsProductCoverImg] = await pool.query(
            queryProductCoverImg,
            row.products_id
          );

          const [rowsPlan] = await pool.query(queryPlans, [checkIn, checkOut, row.products_id]);

          const [rowsCountStockForId] = await pool.query(
            queryPlans2,
            [row.products_id, ...paramsForStock]
          );
            
                     // คำนวณราคาโปรโมชันสำหรับแต่ละ plan
           const processedPlans = rowsPlan.map(plan => {
             // เวลาดูจาก row (products) แต่ราคายังใช้ plan ตามเดิม
             const promotionStartDate = moment(row.promotion_start_date).format("YYYY-MM-DD");
             const promotionStartTime = row.promotion_start_time;

             const promotionEndDate = moment(row.promotion_end_date).format("YYYY-MM-DD");
             const promotionEndTime = row.promotion_end_time;

             let promotion_start_datetime = null;
             let promotion_end_datetime = null;

             if (promotionStartDate && promotionStartTime) {
               const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
               promotion_start_datetime = moment(startDateTime, moment.ISO_8601).format("YYYY-MM-DDTHH:mm:ss");
             }

             if (promotionEndDate && promotionEndTime) {
               const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
               promotion_end_datetime = moment(endDateTime, moment.ISO_8601).format("YYYY-MM-DDTHH:mm:ss");
             }

             const now = moment();
             let diffDay = moment(new Date()).diff(moment(row.updated_at), "days");
             let isPromotionPeriod =
               promotion_start_datetime &&
               promotion_end_datetime &&
               now.isBetween(promotion_start_datetime, promotion_end_datetime);

             let final_price;
             if (isPromotionPeriod && plan.flash_sale_price > 0) {
               final_price = plan.flash_sale_price;
             } else {
               if (plan.price === "0.00" || plan.price === "0" || diffDay > 7) {
                 final_price = plan.initial_price;
               } else {
                 final_price = plan.price;
               }
             }

             return {
               ...plan,
               final_price,
               promotion_start_datetime,
               promotion_end_datetime,
               is_promotion_period: isPromotionPeriod
             };
           });

          // const facilitiesID = row.facilities.split(",").map(id => id.trim()); // แปลงและตัดช่องว่าง
          const demo =
            "เครื่องปรับอากาศ,ร้านอาหาร,แผนกต้อนรับ 24 ชม.,ที่จอดรถ,ลิฟท์,WiFi";
          // if (facilitiesID.length > 0) {
          //     const [RowFacilities] = await pool.query(
          //         `SELECT name FROM hotel_facilities WHERE id IN (?)`,
          //         [facilitiesID] // ส่ง array ให้ MySQL จัดการ
          //     );
          //     facilityNames = RowFacilities.map(facility => facility.name);
          // }
           
          return {
            products_id: row.products_id,
            hotel_id: row.id_api,
            name: row.product_name,
            address: row.address,
            detail: row.detail,
            type: row.type,
            // facilities: facilityNames && facilityNames.length > 0 ? facilityNames : demo.split(","),
            image: row.image,
            status: row.status,
            created_at: row.created_at,
            updated_at: row.updated_at,
            product_params: row.product_params,
            desciption_name_title: row.desciption_name_title,
            desciption_name: row.desciption_name,
            highlight_name_title: row.highlight_name_title,
            highlight_name: row.highlight_name,
            about_us_name_title: row.about_us_name_title,
            about_us_name: row.about_us_name,
            product_cover_img: row.product_cover_img,
            product_cover_img:
              rowsProductCoverImg && rowsProductCoverImg.length > 0
                ? rowsProductCoverImg
                : null,
            total_stock: rowsCountStockForId[0].total_stock,
            url_google_map: row.url_google_map || null,
            plan: processedPlans,
          };
        })
      );
      if (data.length === 0) {
        res.status(404).json({ error: "No data found" });
      } else {
        res.status(200).json({
          status: true,
          message: "success",
          totelData: data.length,
          data: data,
        });
      }
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  // มาทำต่อนะ Stock ยังไม่ได้ทำ
  GetHotelsRooms: async (req, res) => {
    try {
      const id = req.params.id;
      let limit = parseInt(req.query.limit);
      const page = parseInt(req.query.page) || 1;
      const checkIn = req.query.checkIn
        ? moment(req.query.checkIn).format("YYYY-MM-DD")
        : moment().format("YYYY-MM-DD");
      const checkOut = req.query.checkOut
        ? moment(req.query.checkOut).format("YYYY-MM-DD")
        : moment().add(1, "days").format("YYYY-MM-DD");

      // If limit is not provided, query all rows (no limit)
      let useLimit = true;
      if (!limit || isNaN(limit)) {
        useLimit = false;
        limit = null;
      }
      const offset = useLimit ? (page - 1) * limit : 0;

      let query = `
        SELECT
            products_plans.products_plans_id,
            products_plans.hotels_plans_id,
            products_plans.name as plan_name,
            products_plans.day as day_name ,
            products_plans.original_amount,
            products_plans.initial_price,
            products_plans.price,
            products_plans.flash_sale_price,
            products_plans.detail,
            products_plans.status as plan_status,
            hotel_plans.name as original_plan_name,
            hotel_plans.all_room,
            hotel_plans.remaining_rooms,
            hotel_plans.status,
            hotel_plans.created_at,
            hotel_plans.updated_at,
            hotel_plans.number_beds,
            hotel_plans.number_guests,
          (
            SELECT COALESCE(MAX(hotel_stock.stock - hotel_stock.in_use), 0)
            FROM hotel_stock
            WHERE hotel_stock.hotel_plans_id = hotel_plans.id
              AND hotel_stock.stock > 0
              ${checkIn && checkOut ? 'AND hotel_stock.date >= ? AND hotel_stock.date <= ?' : ''}  
          ) AS total_stock
        FROM products_plans
        JOIN hotel_plans ON products_plans.hotels_plans_id = hotel_plans.id
        WHERE products_plans.products_id = ?
        ORDER BY (products_plans.status = 1) DESC, products_plans.products_plans_id ASC 
        ${useLimit ? 'LIMIT ? OFFSET ?' : ''}
      `;

      let queryHotel = `
        SELECT
            products.products_id,
            products.product_name,
            products.detail,
            products.id_api,
            products.detail,
            products.status,
            products.created_at,
            products.updated_at,
            products.type_form_linktivity as form_id,
            products.product_params,
            products.desciption_name_title,
            products.desciption_name,
            products.highlight_name_title,
            products.highlight_name,
            products.about_us_name_title,
            products.about_us_name,
            products.special_offer_name_title,
            products.special_offer_name,
            products.voucher_note_name_title,
            products.voucher_note_name,
            products.contact_name_title,
            products.contact_name, 
            products.promotion_start_date,
            products.promotion_start_time,
            products.promotion_end_date,
            products.promotion_end_time,
            (
                SELECT SUM(hotel_stock.stock - hotel_stock.in_use) as total_stock
                FROM hotel_stock
                JOIN hotel_plans ON hotel_stock.hotel_plans_id = hotel_plans.id
                JOIN products_plans ON hotel_plans.id = products_plans.hotels_plans_id
                WHERE products_plans.products_id = products.products_id
                AND hotel_stock.stock > 0
                AND hotel_stock.date >= CURDATE()
                LIMIT 180
            ) as total_stock,
            products.product_return_name_title,
            products.product_return_name,
            products.product_return_policy_name_title,
            products.product_return_policy_name,
            hotel.url_google_map
        FROM products
        JOIN hotel ON products.id_api = hotel.id
        WHERE products.product_params = ? AND products.status = 1 AND products.status_confirm = 1 AND products.source = "hotel_hokuto"
      `;

      let queryCount = `SELECT COUNT(DISTINCT products_plans.products_plans_id) AS count 
        FROM products_plans
        JOIN hotel_plans ON products_plans.hotels_plans_id = hotel_plans.id
        WHERE products_plans.products_id = ?
      `;

      let queryProductCoverImg = `
        SELECT
            product_cover_img.url_img ,
            product_cover_img.status_home
        FROM product_cover_img
        WHERE product_cover_img.products_id = ?
    `;

      const [rowsHotel] = await pool.query(queryHotel, id);
      if (rowsHotel.length > 0) {
      const [rowsProductCoverImg] = await pool.query(
       queryProductCoverImg,
        rowsHotel[0].products_id
     );
      rowsHotel[0].product_cover_img = rowsProductCoverImg;

        // Prepare params for query
        let queryParams = [];
        if (checkIn && checkOut) {
          queryParams.push(checkIn, checkOut);
        }
        queryParams.push(rowsHotel[0].products_id);
        if (useLimit) {
          queryParams.push(limit, offset);
        }

        const [rows] = await pool.query(query, queryParams);
        const [rowsCount] = await pool.query(queryCount, rowsHotel[0].products_id);

        const data = await Promise.all(
          rows.map(async (row) => {
            let facilityNames = [];
            const querySqlPlanImg = `
              SELECT
                  products_plans_img.url_img,
                  products_plans_img.number
              FROM products_plans_img
              WHERE products_plans_img.products_plans_id = ?
            `;


            const [rowsPlanImg] = await pool.query(
              querySqlPlanImg,
              row.products_plans_id
            );
            // เวลาดูจาก rowsHotel[0] แต่ราคายังใช้ row ตามเดิม
            const promotionStartDate = moment(rowsHotel[0].promotion_start_date).format("YYYY-MM-DD");
            const promotionStartTime = rowsHotel[0].promotion_start_time;

            const promotionEndDate = moment(rowsHotel[0].promotion_end_date).format("YYYY-MM-DD");
            const promotionEndTime = rowsHotel[0].promotion_end_time;

            if (promotionStartDate && promotionStartTime) {
              const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
              row.promotion_start_datetime = moment(startDateTime, moment.ISO_8601).format("YYYY-MM-DDTHH:mm:ss");
            } else {
              row.promotion_start_datetime = null;
            }

            if (promotionEndDate && promotionEndTime) {
              const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
              row.promotion_end_datetime = moment(endDateTime, moment.ISO_8601).format("YYYY-MM-DDTHH:mm:ss");
            } else {
              row.promotion_end_datetime = null;
            }

            const now = moment();
            let diffDay = moment(new Date()).diff(moment(row.updated_at), "days");
            let isPromotionPeriod =
              row.promotion_start_datetime &&
              row.promotion_end_datetime &&
              now.isBetween(row.promotion_start_datetime, row.promotion_end_datetime);

            if (isPromotionPeriod && row.flash_sale_price > 0) {
              row.product_price = row.flash_sale_price;
            } else {
              if (row.price === "0.00" || row.price === "0"
                //  || diffDay > 7
              ) {
                row.product_price = row.initial_price;
              } else {
                row.product_price = row.price;
              }
            }
            // const facilitiesID = row.facilities.split(",").map(id => id.trim()); // แปลงและตัดช่องว่าง
            // if (facilitiesID.length > 0) {
            //     const [RowFacilities] = await pool.query(
            //         `SELECT name FROM hotel_facilities WHERE id IN (?)`,
            //         [facilitiesID] // ส่ง array ให้ MySQL จัดการ
            //     );
            //     facilityNames = RowFacilities.map(facility => facility.name);
            // }

            return {
              products_plans_id: row.products_plans_id,
              products_id: rowsHotel[0].products_id,
              product_params: rowsHotel[0].product_params,
              hotels_plans_id: row.hotels_plans_id,
              plan_name: row.plan_name,
              day_name: row.day_name,
              original_plan_name: row.original_plan_name,
              detail: row.detail,
              // facilities: facilityNames && facilityNames.length > 0 ? facilityNames : demo.split(","),
              all_room: row.all_room,
              remaining_rooms: row.remaining_rooms,
              original_amount: row.original_amount,
              initial_price: row.initial_price,
              price: row.price,
              flash_sale_price: row.flash_sale_price,
              final_price: row.product_price,
              status: row.plan_status,
              product_plan_img: rowsPlanImg,
              // status_stock: rowsStock.length > 0 ? true : false,
              created_at: row.created_at,
              updated_at: row.updated_at,
              number_beds: row.number_beds,
              number_guests: row.number_guests,
              total_stock: row.total_stock,
            };
          })
        );
        let totalData = 0;
        if (rowsCount.length > 0) {
          totalData = rowsCount[0].count;
        }
        if (data.length === 0) {
          res.status(404).json({ error: "No data found" });
        } else {
          res.status(200).json({
            status: true,
            message: "success",
            totalData: totalData,
            hotel: rowsHotel[0],
            data: data,
          });
        }
      }
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  GetHotelDetail: async (req, res) => {
    try {
      const id = req.params.id;
      // Query products_plans by products_plans_id
      const checkIn = req.query.checkIn
      let paramsForStock = []
      ? moment(req.query.checkIn).format("YYYY-MM-DD")
      : moment().format("YYYY-MM-DD");
    const checkOut = req.query.checkOut
      ? moment(req.query.checkOut).format("YYYY-MM-DD")
      : moment().add(1, "days").format("YYYY-MM-DD");
      let queryProductCoverImg = `
        SELECT
            product_cover_img.url_img ,
            product_cover_img.status_home
        FROM product_cover_img
        WHERE product_cover_img.products_id = ?
    `;
      const [rows] = await pool.query(
        `SELECT 
                    products.product_name,
                    products.products_id,
                    products.type_form_linktivity AS form_id,
                    products.id_api as hotel_id,
                    products.product_params,
                    products.promotion_start_date,
                    products.promotion_start_time,
                    products.promotion_end_date,
                    products.promotion_end_time,
                    products.updated_at,
                    products_plans.products_plans_id,
                    products_plans.hotels_plans_id,
                    products_plans.name,
                    products_plans.category,
                    products_plans.day as day_name,
                    products_plans.json_data,
                    products_plans.original_amount,
                    products_plans.initial_price,
                    products_plans.usd_price,
                    products_plans.price,
                    products_plans.flash_sale_price,
                    products_plans.detail,
                    products_plans.created_at,
                    products_plans.updated_at,
                    products_plans.deleted_at,
                    products_plans.status,
                        (
                          SELECT COALESCE(MAX(hotel_stock.stock - hotel_stock.in_use), 0)
                          FROM hotel_stock
                          WHERE hotel_stock.hotel_plans_id = hotel_plans.id
                            AND hotel_stock.stock > 0
                            ${checkIn && checkOut ? 'AND hotel_stock.date >= ? AND hotel_stock.date <= ?' : ''}
                        ) AS total_stock,
                    hotel_plans.number_beds,
                    hotel_plans.number_guests,
                    hotel_plans.all_room,
                    hotel_plans.remaining_rooms
                FROM products_plans
                LEFT JOIN products ON products_plans.products_id = products.products_id
                LEFT JOIN hotel_plans ON products_plans.hotels_plans_id = hotel_plans.id
                WHERE products_plans_id = ? `,
        [
          ...(checkIn && checkOut ? [checkIn, checkOut] : []),
          id
        ]
      );
      if (rows.length === 0) {
        return res.status(404).json({ error: "No data found" });
      }
      const [rowsProductCoverImg] = await pool.query(
        queryProductCoverImg,
        rows[0].products_id
      );

      // Calculate final price based on promotion period
      const row = rows[0];
      const promotionStartDate = moment(row.promotion_start_date).format("YYYY-MM-DD");
      const promotionStartTime = row.promotion_start_time;
      const promotionEndDate = moment(row.promotion_end_date).format("YYYY-MM-DD");
      const promotionEndTime = row.promotion_end_time;

      let promotion_start_datetime = null;
      let promotion_end_datetime = null;

      if (promotionStartDate && promotionStartTime) {
        const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
        promotion_start_datetime = moment(startDateTime, moment.ISO_8601).format("YYYY-MM-DDTHH:mm:ss");
      }

      if (promotionEndDate && promotionEndTime) {
        const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
        promotion_end_datetime = moment(endDateTime, moment.ISO_8601).format("YYYY-MM-DDTHH:mm:ss");
      }

      const now = moment();
      let diffDay = moment(new Date()).diff(moment(row.updated_at), "days");
      let isPromotionPeriod =
        promotion_start_datetime &&
        promotion_end_datetime &&
        now.isBetween(promotion_start_datetime, promotion_end_datetime);

      let final_price;
      if (isPromotionPeriod && row.flash_sale_price > 0) {
        final_price = row.flash_sale_price;
      } else {
        if (row.price === "0.00" || row.price === "0" || diffDay > 7) {
          final_price = row.initial_price;
        } else {
          final_price = row.price;
        }
      }
      row.final_price = final_price;
      rows[0].product_cover_img = rowsProductCoverImg;
      // ดึงข้อมูลเพิ่มจากตาราง products_plans_img โดยให้ products_plans_id เท่ากันกับ products_plans_id ที่ได้จาก rows[0]
      let rowsPlanImg = [];
      const [planImgRows] = await pool.query(
        `SELECT * FROM products_plans_img WHERE products_plans_id = ?`,
        [rows[0].products_plans_id]
      );
      // const queryStock = `SELECT * FROM hotel_stock WHERE hotel_plans_id = ? AND stock > 0 AND date = CURDATE() LIMIT 1`;
      // const [rowsStock] = await pool.query(queryStock, rows[0].hotels_plans_id);
      rowsPlanImg = planImgRows;
      // ยัด rowsPlanImg ใส่ row
      const rowWithImg = {
        ...rows[0],
        products_plans_img: rowsPlanImg,
        // , status_stock: rowsStock.length > 0 ? true : false
      };
      res
        .status(200)
        .json({ status: true, message: "success", data: rowWithImg });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  getHistoryBooking: async (req, res) => {
    try {
      const id = req.params.id;
      const platform = req.body.platform || "website";
      if (platform === "website") {
        req.sessionStore.get(req.sessionID, async (err, sessionData) => {
          if (err) {
            console.error("Error accessing session:", err);
            return res.status(500).json({ "Internal server error": err });
          }
          if (!sessionData) {
            return res.status(404).json("Session not found");
          }
          const userID = sessionData.profile_id;
          const sqlForHistoryBooking = `
                        SELECT 
                            o.number_order,
                            ho.hotel_id,
                            ho.room_code,
                            ho.customer_name,
                            ho.category,
                            ho.room_name,
                            ho.email,
                            ho.phone_number,
                            ho.check_in,
                            ho.check_out,
                            ho.guests,
                            ho.adult_price,
                            ho.child_price,
                            ho.price,
                            ho.sum_price,
                            ho.path_vouher,
                            ho.payment,
                            ho.status_confirm,
                            ho.status
                        FROM hote_order ho
                        RIGHT JOIN \`order\` o ON ho.number_order = o.number_order
                        WHERE o.users_applications_id = ? 
                    `;
          // const [data] = await pool.query(sqlForHistoryBooking, [id]);
          // console.log(data,'data');
          res
            .status(200)
            .json({ status: true, message: "success", data: data });

          const [data] = await pool.query(
            `SELECT * FROM basket_order WHERE basket_product_id = ?`,
            [basket_product_id]
          );
        });
      } else if (platform === "mobile") {
        let authHeader = req.headers["authorization"];
        // Check if authorization header is provided
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
          return res
            .status(401)
            .json({ error: "Unauthorized: No token provided" });
        }
        // Remove "Bearer " from the token
        let token_key = authHeader.replace("Bearer ", "");
        // Verify JWT token
        let decoded;
        try {
          decoded = jwt.verify(token_key, process.env.SECRETKEY);
        } catch (err) {
          return res.status(400).json({
            error: "Token has expired or is invalid. Please try again.",
          });
        }

        const userID = decoded.profile_id;
      }
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  GetStockForHotel: async (req, res) => {
    try {
      const id = req.query.id;
      // const product_id = req.query.product_id;
      const { hotel_plans_id, currentDate, checkOut } = req.body;
      const params = [];
      //  moment(
      //     currentDate,
      //     moment.ISO_8601
      //   ).format("YYYY-MM-DDTHH:mm:ss");
      let sqlWithConditions = `SELECT * FROM hotel_stock WHERE stock > 0`;
      // หา max stock ของแต่ละ hotel_plans_id แล้วนำมาบวกเป็น total_stock
      let sqlWithCountStock = ` 
        SELECT SUM(max_stock) as total_stock FROM (
          SELECT MAX(stock - in_use) as max_stock
          FROM hotel_stock
          WHERE stock > 0
          GROUP BY hotel_plans_id
        ) as subquery
      `;
      
      // Build the WHERE clause for both queries
      let whereConditions = [];
      let countStockParams = [];

      if (id) {
        sqlWithConditions += ` AND hotel_plans_id = ? `;
        whereConditions.push(`hotel_plans_id = ?`);
        params.push(id);
        countStockParams.push(id);
      }
      
      if (currentDate) {
        sqlWithConditions += ` AND date >= ? `;
        whereConditions.push(`date >= ?`);
        // Ensure currentDate is formatted to match the date type in the database (YYYY-MM-DDTHH:mm:ss)
        // If currentDate is only a date string, append time to match the DB format
        const formattedCurrentDate = moment(currentDate, "YYYY-MM-DD").format("YYYY-MM-DDT00:00:00.00");
        params.push(formattedCurrentDate);
        countStockParams.push(currentDate);
      }

      // Apply the same conditions to the count stock query
      if (whereConditions.length > 0) {
        sqlWithCountStock = sqlWithCountStock.replace(
          'WHERE stock > 0',
          `WHERE stock > 0 AND ${whereConditions.join(' AND ')}`
        );
      }

      // if (checkOut) {
      //     sqlWithConditions += ` AND date <= ? `;
      //     params.push(checkOut);
      // }
      sqlWithConditions += ` GROUP BY hotel_stock.date ORDER BY hotel_stock.date LIMIT 365`;

      const [rows] = await pool.query(sqlWithConditions, params);
      const [rowsCountStock] = await pool.query(sqlWithCountStock, countStockParams);

      if (rows.length === 0) {
        return res
          .status(404)
          .json({ status: true, message: "success", data: [] });
      }
 
      let data = [];
      let totalStock = 0;
      // กรุปด้วย hotel_plans_id และสรุปยอด stock ของแต่ละ hotel_plans_id
      const groupedData = {};
      if(id){
      for (const item of rows) {
        if (!groupedData[item.hotel_plans_id]) {
          groupedData[item.hotel_plans_id] = {
            hotel_plans_id: item.hotel_plans_id,
            total_stock: 0,
            details: [],
          };
        }
        // Since we're already inside the if(id) block, we can directly use the total stock
        groupedData[item.hotel_plans_id].total_stock =
          rowsCountStock && rowsCountStock[0] ? rowsCountStock[0].total_stock : 0;
        groupedData[item.hotel_plans_id].details.push({
          date: moment(item.date).format("YYYY-MM-DD"),
          stock: item.stock - item.in_use,
          status: item.status,
        });
      }

      data = Object.values(groupedData);
      }
      else {
        // สร้าง details array ที่รวมวันที่และ stock > 0
        let details = [];
        let maxStock = 0;
 
        for (const item of rows) {
          if (item.stock > 0) {
            details.push({
              date: moment(item.date).format("YYYY-MM-DD"),
              stock: item.stock - item.in_use,
              status: item.status,
            });
            if (item.stock > maxStock) {
              maxStock =item.stock - item.in_use;
            }
          }
        }

        data = [
          {
            total_stock: maxStock,
            details: details,
          },
        ];
      }
  //  console.log(data[0],'data');
      res
        .status(200)
        .json({
          status: true,
          message: "success",
          data: data,
          total_stock: rowsCountStock && rowsCountStock[0] ? rowsCountStock[0].total_stock : 0,
        });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
  GetStockForHotelByProductId: async (req, res) => {
    try {
      const product_id = req.query.product_id;
      const { hotel_plans_id, currentDate, checkOut } = req.body;
      const params = [];
      let sqlWithConditions = `SELECT * FROM hotel_stock WHERE stock > 0`;
      const querySql = `SELECT * FROM products_plans WHERE products_id = ?`;
      if (product_id) {
        sqlWithConditions += ` AND product_id = ? `;
        params.push(product_id);
      }
      const [rows] = await pool.query(sqlWithConditions, params);
      if (rows.length === 0) {
        return res
          .status(404)
          .json({ status: true, message: "success", data: [] });
      }
      res
        .status(200)
        .json({
          status: true,
          message: "success",
          data: rows,
          stock: rows.length,
        });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).send("Internal Server Error");
    }
  },
};

module.exports = hotelsController;
