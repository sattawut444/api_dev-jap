const pool = require("../../database/index");
const axios = require('axios');


const productlinktivityController = {
    getAll: async (req, res) => {
        try {
            const [rows, fields] = await pool.query("SELECT * FROM product_linktivity");
            res.json({
                data: rows
            });
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
    },
    getById: async (req, res) => {
        try {
            const { id } = req.params;
       
            const [rows1, fields1] = await pool.query("SELECT * FROM product_linktivity WHERE product_linktivity_id = ?", [id]);
            const [rows2, fields2] = await pool.query("SELECT * FROM product_linktivity_about_us WHERE product_linktivity_id = ?", [id]);
            const [rows3, fields3] = await pool.query("SELECT * FROM product_linktivity_desciption WHERE product_linktivity_id = ?", [id]);
            const [rows4, fields4] = await pool.query("SELECT * FROM product_linktivity_contact WHERE product_linktivity_contact_id = 1");
            const [rows5, fields5] = await pool.query("SELECT * FROM product_linktivity_highlight WHERE product_linktivity_id = ?", [id]);
            const [rows6, fields6] = await pool.query("SELECT * FROM product_linktivity_img WHERE product_linktivity_id = ?", [id]);
            const [rows7, fields7] = await pool.query("SELECT * FROM product_linktivity_plan WHERE product_linktivity_id = ?", [id]);
            const [rows8, fields8] = await pool.query("SELECT * FROM product_linktivity_plan_title WHERE product_linktivity_id = ?", [id]);
            const [rows9, fields9] = await pool.query("SELECT * FROM product_linktivity_policy WHERE product_linktivity_id = ?", [id]);
            const [rows10, fields10] = await pool.query("SELECT * FROM product_linktivity_special_offer WHERE product_linktivity_id = ?", [id]);
            const [rows11, fields11] = await pool.query("SELECT * FROM product_linktivity_usageduration WHERE product_linktivity_id = ?", [id]);
            const [rows12, fields12] = await pool.query("SELECT * FROM product_linktivity_voucher_note WHERE product_linktivity_id = ?", [id]);



            res.json({
                data: {
                    product_linktivity: rows1,
                    product_linktivity_about_us: rows2,
                    product_linktivity_desciption: rows3,
                    product_linktivity_contact: rows4,
                    product_linktivity_highlight: rows5,
                    product_linktivity_img: rows6,
                    product_linktivity_plan: rows7,
                    product_linktivity_plan_title: rows8,
                    product_linktivity_policy: rows9,
                    product_linktivity_special_offer: rows10,
                    product_linktivity_usageduration: rows11,
                    product_linktivity_voucher_note: rows12,
                }
            });

        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
    },

    searchById: async (req, res) => {
        try {
            const { id } = req.params;
            // ประมวลผลการค้นหาตาม id ในฐานข้อมูลและเรียงลำดับตาม product_linktivity_plan_id จากน้อยไปมาก
            const [rows, fields] = await pool.query("SELECT * FROM product_linktivity_plan WHERE product_linktivity_id = ? ORDER BY `product_linktivity_plan_id` ASC ", [id]);

            const rowData = [];
            for (let row of rows) {
                // สร้างอ็อบเจกต์เพื่อเก็บข้อมูลของแต่ละฟิลด์ในแถว
                const rowDataItem = {};
                for (let key in row) {
                    // เพิ่มค่าของแต่ละฟิลด์ลงในอ็อบเจกต์
                    rowDataItem[key] = row[key];
                }
                // เพิ่มอ็อบเจกต์ที่มีข้อมูลแต่ละฟิลด์ในแถวลงในอาร์เรย์
                rowData.push(rowDataItem);
            }
            const product_plan_linktivity_id = rowData[0]['product_linktivity_plan_id'];

            const [rows2, fields2] = await pool.query("SELECT * FROM product_linktivity_price_information_items WHERE product_plan_linktivity_id = ? ORDER BY `product_linktivity_price_information_items`.`product_plan_linktivity_id` ASC ", [product_plan_linktivity_id]);
            const rowData2 = [];
            for (let row2 of rows2) {
                // สร้างอ็อบเจกต์เพื่อเก็บข้อมูลของแต่ละฟิลด์ในแถว
                const rowDataItem2 = {};
                for (let key2 in row2) {
                    // เพิ่มค่าของแต่ละฟิลด์ลงในอ็อบเจกต์
                    rowDataItem2[key2] = row2[key2];
                }
                // เพิ่มอ็อบเจกต์ที่มีข้อมูลแต่ละฟิลด์ในแถวลงในอาร์เรย์
                rowData2.push(rowDataItem2);
            }

            const price = rowData2[0]['price'];


            res.json({
                price: price,
            });
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
    },

    price2: async (req, res) => {
        try {
            const { id } = req.params;
            // ประมวลผลการค้นหาตาม id ในฐานข้อมูลและเรียงลำดับตาม product_linktivity_plan_id จากน้อยไปมาก
            const [rows, fields] = await pool.query("SELECT * FROM product_linktivity_plan WHERE product_linktivity_id = ? ORDER BY `product_linktivity_plan_id` ASC ", [id]);

            const rowData = [];
            for (let row of rows) {
                // สร้างอ็อบเจกต์เพื่อเก็บข้อมูลของแต่ละฟิลด์ในแถว
                const rowDataItem = {};
                for (let key in row) {
                    // เพิ่มค่าของแต่ละฟิลด์ลงในอ็อบเจกต์
                    rowDataItem[key] = row[key];
                }
                // เพิ่มอ็อบเจกต์ที่มีข้อมูลแต่ละฟิลด์ในแถวลงในอาร์เรย์
                rowData.push(rowDataItem);
            }
            const product_plan_linktivity_id = rowData[0]['product_linktivity_plan_id'];

            const [rows2, fields2] = await pool.query("SELECT * FROM product_linktivity_price_information_items WHERE product_plan_linktivity_id = ? ORDER BY `product_linktivity_price_information_items`.`product_plan_linktivity_id` ASC ", [product_plan_linktivity_id]);
            const rowData2 = [];
            for (let row2 of rows2) {
                // สร้างอ็อบเจกต์เพื่อเก็บข้อมูลของแต่ละฟิลด์ในแถว
                const rowDataItem2 = {};
                for (let key2 in row2) {
                    // เพิ่มค่าของแต่ละฟิลด์ลงในอ็อบเจกต์
                    rowDataItem2[key2] = row2[key2];
                }
                // เพิ่มอ็อบเจกต์ที่มีข้อมูลแต่ละฟิลด์ในแถวลงในอาร์เรย์
                rowData2.push(rowDataItem2);
            }

            const price2 = rowData2[0]['price2'];


            res.json({
                price: price2,
            });
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
    },

    searchById2: async (req, res) => {
        try {
            const { id } = req.params;
            // ประมวลผลการค้นหาตาม id ในฐานข้อมูลและเรียงลำดับตาม product_linktivity_plan_id จากน้อยไปมาก

            const [rows2, fields2] = await pool.query("SELECT * FROM product_linktivity_price_information_items WHERE product_plan_linktivity_id = ? ORDER BY `product_linktivity_price_information_items`.`product_plan_linktivity_id` ASC ", [id]);

            res.json({
                price: rows2
            });
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
    },

    searchById3: async (req, res) => {
        try {
            const { id } = req.params;
            // ประมวลผลการค้นหาตาม id ในฐานข้อมูลและเรียงลำดับตาม product_linktivity_plan_id จากน้อยไปมาก

            const [rows1, fields1] = await pool.query("SELECT * FROM product_linktivity_about_us LEFT JOIN product_linktivity_about_us_img ON product_linktivity_about_us.product_linktivity_about_us_id = product_linktivity_about_us_img.product_linktivity_about_us_id WHERE product_linktivity_about_us.product_linktivity_id = ? AND product_linktivity_about_us_img.product_linktivity_about_us_id IS NOT NULL ", [id]);
            const [rows2, fields2] = await pool.query("SELECT * FROM product_linktivity_highlight LEFT JOIN product_linktivity_highlight_img ON product_linktivity_highlight.product_linktivity_highlight_id = product_linktivity_highlight_img.product_linktivity_highlight_id WHERE product_linktivity_highlight.product_linktivity_id = ? AND product_linktivity_highlight_img.product_linktivity_highlight_img_id IS NOT NULL;", [id]);
            const [rows3, fields3] = await pool.query("SELECT * FROM product_linktivity_voucher_note LEFT JOIN product_linktivity_voucher_note_img ON product_linktivity_voucher_note.product_linktivity_voucher_note_id  = product_linktivity_voucher_note_img.product_linktivity_voucher_note_id WHERE product_linktivity_voucher_note.product_linktivity_id = ? AND product_linktivity_voucher_note_img.product_linktivity_voucher_note_img_id IS NOT NULL;", [id]);

            res.json({
                product_linktivity_about_us_img: rows1,
                product_linktivity_highlight_img: rows2,
                product_linktivity_voucher_note_img: rows3,
            });
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
    },

    searchById4: async (req, res) => {
        try {
            const { id } = req.params;
            // ประมวลผลการค้นหาตาม id ในฐานข้อมูลและเรียงลำดับตาม product_linktivity_plan_id จากน้อยไปมาก

            const [rows1, fields1] = await pool.query("SELECT * FROM product_linktivity_policy LEFT JOIN product_linktivity_policy_changes ON product_linktivity_policy.product_linktivity_policy_id  = product_linktivity_policy_changes.product_linktivity_policy_id WHERE product_linktivity_policy.product_linktivity_id = ? AND product_linktivity_policy_changes.product_linktivity_policy_changes_id  IS NOT NULL ", [id]);
            const [rows2, fields2] = await pool.query("SELECT * FROM product_linktivity_policy LEFT JOIN product_linktivity_policy_transaction ON product_linktivity_policy.product_linktivity_policy_id  = product_linktivity_policy_transaction.product_linktivity_policy_id WHERE product_linktivity_policy.product_linktivity_id = ? AND product_linktivity_policy_transaction.product_linktivity_policy_transaction_id IS NOT NULL ", [id]);

            res.json({
                product_linktivity_policy_changes: rows1,
                product_linktivity_policy_transaction: rows2,
            });
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
    },

    SearchList: async (req, res) => {
        try {
            // Step 1: Make initial request to get signature and timestamp
            let initialConfig = {
                method: 'get',
                maxBodyLength: Infinity,
                url: 'https://backofficedev.japanallpass.com/api/timestamplinktivity/v1/search-activities',
                headers: {
                    'Cookie': 'XSRF-TOKEN=...; laravel_session=...'
                }
            };

            const initialResponse = await axios.request(initialConfig);
            const { signature, timestamp } = initialResponse.data;

            // Step 2: Make second request to search activities using obtained signature and timestamp
            let searchData = {
                "item_count": 999,
                "language_code": "EN",
                "query": "",
                "categories": [],
                "supplier_ids": []
            };

            let searchConfig = {
                method: 'post',
                maxBodyLength: Infinity,
                url: 'https://api.linktivity.io/v1/search-activities',
                headers: {
                    'grpc-metadata-timestamp': timestamp,
                    'grpc-metadata-ota-id': 'JAP',
                    'grpc-metadata-group-id': '411',
                    'grpc-metadata-api-key-id': 'gUN8oWQXiQ1A10qZ',
                    'grpc-metadata-signature-key': signature,
                    'Content-Type': 'application/json'
                },
                data: JSON.stringify(searchData)
            };

            const searchResponse = await axios.request(searchConfig);
    
            // Step 3: Return response with signature and timestamp
            res.json({ signature: signature, timestamp: timestamp, data: searchResponse.data });
        } catch (error) {
            console.error("Error executing query:", error);
            // Handle errors appropriately
            res.status(500).json({ error: "Internal server error", message: error.message });
        }
    },

    Details: async (req, res) => {
        try {
            const { id_api } = req.body;

            let initialConfig = {
                method: 'get',
                maxBodyLength: Infinity,
                url: 'https://backofficedev.japanallpass.com/api/timestamplinktivity/v1/get-activity-details',
                headers: {
                    'Cookie': 'XSRF-TOKEN=...; laravel_session=...'
                }
            };

            const initialResponse = await axios.request(initialConfig);
            const { signature, timestamp } = initialResponse.data;

            let data = JSON.stringify({
                "language_code": "EN",
                "activity_id": id_api,
                "plans": []
            });

            let detailedConfig = {
                method: 'post',
                maxBodyLength: Infinity,
                url: 'https://api.linktivity.io/v1/get-activity-details',
                headers: {
                    'grpc-metadata-timestamp': timestamp,
                    'grpc-metadata-ota-id': 'JAP',
                    'grpc-metadata-group-id': '411',
                    'grpc-metadata-api-key-id': 'gUN8oWQXiQ1A10qZ',
                    'grpc-metadata-signature-key': signature,
                    'Content-Type': 'application/json'
                },
                data: data
            };

            const detailedResponse = await axios.request(detailedConfig);
            let plan = [];
            for (let planItem of detailedResponse.data.plans) {
                plan.push({
                    id: planItem.id,
                    start_times: planItem.start_times.map(time => time.time),
                    // Add other properties you need from planItem
                });
            }

            res.json({ signature: signature, timestamp: timestamp, plans: detailedResponse.data });
        } catch (error) {
            console.error("Error executing query:", error);
            // หากเกิดข้อผิดพลาดในการดึงข้อมูลหรือประมวลผล
            res.status(500).json({ error: "Internal server error", message: error.message });
        }
    },

    GetIdPlan: async (req, res) => {
        try {
            const { linktivity_plans_id } = req.body;

            // Query to get the plan details
            const [rows1] = await pool.query("SELECT * FROM linktivity_plans WHERE linktivity_plans_id = ?", [linktivity_plans_id]);

            // Check if any plan was found
            if (rows1.length === 0) {
                return res.status(404).json({ error: "Plan not found" });
            }

            // Query to get the linktivity details using the linktivity_id from the plan
            const [rows2] = await pool.query("SELECT * FROM linktivity WHERE linktivity_id = ?", [rows1[0].linktivity_id]);

            // Check if any linktivity was found
            if (rows2.length === 0) {
                return res.status(404).json({ error: "Linktivity not found" });
            }

            // Sending the response with the gathered details
            res.send({
                linktivity_id: rows2[0].id_api,
                plan_id: rows1[0].id,
                plan_title: rows1[0].title,
            });

        } catch (error) {
            console.error("Error executing query:", error);
            // Internal server error handling
            res.status(500).json({ error: "Internal server error", message: error.message });
        }
    },

    CanBeBookingIndepend: async (req, res) => {
        try {
            const { products_plans_id,  } = req.body;
            const [rows1] = await pool.query("SELECT * FROM products_plans WHERE products_plans_id = ?", [products_plans_id]);
            const [linktivity_price_information_items] = await pool.query("SELECT * FROM linktivity_price_information_items WHERE linktivity_plans_id = ?", [rows1[0].linktivity_plans_id]);

            let status = 0;
            let firstItemValue = null;  // To store the first item's value for comparison

            for (const item of linktivity_price_information_items) {
                if (firstItemValue === null) {
                    firstItemValue = item.can_be_booking_independ;  // Set to the first item's value
                }
                
                if (item.can_be_booking_independ !== firstItemValue) {
                    status = 1;  // Set status to 1 if there's an inconsistency
                    break;  // Stop the loop early as we've already found an inconsistency
                }
}
            res.json({ status: status });

        } catch (error) {
            console.error("Error executing query:", error);
            // Internal server error handling
            res.status(500).json({ error: "Internal server error", message: error.message });
        }
    }


};

module.exports = productlinktivityController;
