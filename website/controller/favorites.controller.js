const pool = require("../../database/index");
const moment = require('moment');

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

        const sum_scores = scores.map(object => object.scores).reduce((a, b) => a + b, 0);
        const reviewer_number = reviewers[0].reviewer_number;
        const avg = parseFloat(reviewer_number) > 0 ? (sum_scores / reviewer_number).toFixed(2) : 0;

        return avg
    }
    catch (error) {
        console.error("Error get product's score:", error); // Log the error for debugging
        return error
    }
}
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

const favoriteController = {
    getFavorites: async (req, res) => {
        req.sessionStore.get(req.sessionID, async (err, sessionData) => {
            try {
                if (err) {
                    console.error("Error accessing session:", err);
                    return res.status(500).json({ "Internal server error": err });
                }

                if (!sessionData) {
                    return res.status(404).json("Session not found");
                }

                const user_id = sessionData.profile_id;
                const product_id = req.params.id;

                const selectQuery =
                    `SELECT * FROM favorite_products 
                WHERE product_id = ? AND user_id = ?
                `;
                const selectValues = [product_id, user_id]

                const [favorites] = await pool.query(selectQuery, selectValues);

                if (favorites.length > 0) {
                    res.json({
                        status: 1
                    })
                } else {
                    res.json({
                        status: 0
                    })
                }

            }
            catch (error) {
                res.status(500).json({ "Internal server error": err });
            }
        });
    },
    addfavorites: async (req, res) => {
        try {
            const { user_id, product_id } = req.body;

            const [existingFavorite] = await pool.query(`
        SELECT * FROM favorite_products 
        WHERE product_id = ? AND user_id = ?        
        `, [product_id, user_id]);

            if (existingFavorite.length > 0) {
                return res.status(400).json({
                    message: "Product already in the user's favorites"
                })
            }

            await pool.query(
                `
            INSERT INTO favorite_products (user_id, product_id, created_at)
            VALUES (?, ?, now())
            `
                , [user_id, product_id]
            )

            res.status(200).json({
                status: "success"
            })

        }
        catch (error) {
            res.status(500).json({ "Internal server error": err });
        }
    },
    deleteFavorites: async (req, res) => {
        try {
            const { user_id, product_id } = req.body;

            await pool.query(`
        DELETE FROM favorite_products 
        WHERE product_id = ? AND user_id = ?        
        `, [product_id, user_id]);

            res.status(200).json({
                status: "success"
            })

        }
        catch (error) {
            res.status(500).json({ "Internal server error": err });
        }
    },
    getUserFavorites: async (req, res) => {
        try {
            const { user_id } = req.params;
            const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
            const limit = parseInt(req.query.limit) || null; // Default to 10 items per page if not provided
            const offset = (page - 1) * limit;

            let selectQuery = [];
            let selectValues = [];
            if (limit && page) {
                selectQuery =
                    `SELECT * FROM products
            JOIN favorite_products ON products.products_id = favorite_products.product_id
            WHERE favorite_products.user_id = ?
            ORDER BY favorite_products.created_at DESC
            LIMIT ? OFFSET ?
            `;
                selectValues = [user_id, limit, offset]
            } else {
                selectQuery =
                    `SELECT * FROM products
            JOIN favorite_products ON products.products_id = favorite_products.product_id
            WHERE favorite_products.user_id = ?
            ORDER BY favorite_products.created_at DESC
            `;
                selectValues = [user_id]
            }

            let [rows] = await pool.query(selectQuery, selectValues);

            //fetch Image
            for (const item of rows) {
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
            }

            rows = await getProductDetailDataMore(rows);

            res.json({
                data: rows
            });

        }
        catch (error) {
            res.status(500).json({ "Internal server error": error });
            console.log(error);
        }
    },
    getUserFavoritesCount: async (req, res) => {
        try {
            const { user_id } = req.params;

            const selectQuery =
                `SELECT COUNT(*) AS products_count FROM products
             JOIN favorite_products ON products.products_id = favorite_products.product_id
             WHERE favorite_products.user_id = ?
             ORDER BY favorite_products.created_at DESC
             `;
            const selectValues = [user_id]

            const [rows] = await pool.query(selectQuery, selectValues);

            res.json({
                data: rows[0].products_count
            });

        }
        catch (error) {
            res.status(500).json({ "Internal server error": error });
            console.log(error);
        }
    },
}

module.exports = favoriteController;