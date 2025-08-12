const pool = require("../../database/index");
const moment = require('moment');
// async function check(detailArray, tags) {
//     try {
//       const result = [];
  
//       for (let i = 0; i < detailArray.length; i++) {
//         const value = tags[i]?.filter(Boolean) || []; // tags[i] อาจมี หรือไม่มีก็ได้
  
//         result.push({
//           comboName: detailArray[i].trim(),
//           value: value
//         });
//       }
  
//       console.log(result, "result");
//       return result;
  
//     } catch (error) {
//       console.error('Error executing request:', error);
//       throw error;
//     }
//   }
async function check(detailArray, tags) {
    try {
      const result = [];
      // เตรียมเก็บข้อมูลแยกตามตำแหน่ง (0, 1, 2, ...)
      const splitTagsByPosition = {};
  
      for (let i = 0; i < tags.length; i++) {
        const splitItems = (tags[i]?.[0] || '')
          .split(',')
          .map(item => item.trim())
          .filter(item => item !== '');
  
        splitItems.forEach((item, idx) => {
          if (!splitTagsByPosition[idx]) {
            splitTagsByPosition[idx] = [];
          }
          splitTagsByPosition[idx].push(item);
        });
      }
  
      for (let i = 0; i < detailArray.length; i++) {
        result.push({
          comboName: detailArray[i].trim(),
          value: splitTagsByPosition[i] || []
        });
      }
  

      return result;
  
    } catch (error) {
      console.error('Error executing request:', error);
      throw error;
    }
  }
  
  
  
async function priceProduct(plansData) {
    try {
        let comboData = await Promise.all(plansData.map(async (item) => {
            const parts = item.day.split(" - ").map(part => part.trim());
            const products_plans_day = item.day;
            const promotionStartDate = moment(item.promotion_start_date).format('YYYY-MM-DD');
            const promotionStartTime = item.promotion_start_time;
            const promotionEndDate = moment(item.promotion_end_date).format('YYYY-MM-DD');
            const promotionEndTime = item.promotion_end_time;

            if (promotionStartDate && promotionStartTime) {
                const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                item.promotion_start_datetime = moment(startDateTime, moment.ISO_8601).format('YYYY-MM-DDTHH:mm:ss');
            } else {
                item.promotion_start_datetime = null;
            }
            if (promotionEndDate && promotionEndTime) {
                const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                item.promotion_end_datetime = moment(endDateTime, moment.ISO_8601).format('YYYY-MM-DDTHH:mm:ss');
            } else {
                item.promotion_end_datetime = null;
            }

            const now = moment();
            let diffDay = moment(new Date()).diff(moment(item.updated_at), 'days');
            let isPromotionPeriod = item.promotion_start_datetime && item.promotion_end_datetime &&
            now.isBetween(item.promotion_start_datetime, item.promotion_end_datetime);

            if (isPromotionPeriod && item.flash_sale_price > 0) {
                item.product_price = item.flash_sale_price;
            } else {
                if (item.price === "0.00" || item.price === "0" || diffDay > 7) {
                    item.product_price = item.initial_price;
                } else {
                    item.product_price = item.price;
                }
            }
            return {
                product_plan_id : item.products_plans_id,
                product_plan_name: item.name,
                products_id: item.products_id,
                product_name: item.product_name,
                id_api: item.id_api,
                type_form_linktivity: item.type_form_linktivity,
                products_plans_day: products_plans_day,
                data: parts[0] || null,
                calls: parts[2] || null,
                texts: parts[1] || null,
                days: parts[3] || null,
                price: item.product_price,
                status_popular: item.status_popular,
                product_plan_initial_price : item.initial_price,
                product_plan_promotion_price : item.price,
                product_plan_flash_sale_price : item.flash_sale_price,
                url_img: item.url_img,
                status_exp: item.status_exp,
                created_at: item.created_at,
                updated_at: item.updated_at,
                deleted_at: item.deleted_at
            }
        }))
        if(comboData){
           return comboData 
        }else{
            return []
        }
        
    } catch (error) {
        console.error('Error executing request:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
}
const comboController = {

    getGroupComboList: async (req, res) => {
        try {
            const product_params = req.params.product_params;
            const data = []
           
            const sql = `
                SELECT 
                    *
                FROM products
                WHERE product_params = ?  AND status = 1 AND status_confirm = 1 AND source = ?
                `;
            const [groupCombo] = await pool.query(sql,[product_params,"comboJTR"]);
                const sql2 = `
                SELECT 
                    products_group_combo_list_id,
                    list_products_id,
                    products_id,
                    \`order\`,
                    tags
                FROM products_group_combo_list
                WHERE list_products_id = ?  ORDER BY \`order\` ASC
            `;
                const sql3 = `SELECT url_img,status_home FROM  product_cover_img WHERE products_id = ? `
         
                for(const item of groupCombo){
                    const tag = []
                    let detailArray = ''
                    const [groupCombolist] = await pool.query(sql2,[item.products_id]);
                   
                    const [CoverImage] = await pool.query(sql3,[item.products_id])
                    console.log(groupCombolist,"groupCombolist")
                    for(const i of groupCombolist){
      
                        detailArray = item.detail ? item.detail.split('|') : [];
                        const tagsArray = i.tags.match(/#\S+(?:\s+\S+)*/g) || [];
                        tag.push(tagsArray)

                    }
    
                    const dataTags = await check(detailArray,tag)
                    data.push({
                        item,
                        cover_images:CoverImage,
                        topic:dataTags
                    })
                }
                if (data.length === 0) {
                    return res.status(200).json({ success: false, error: "No data found", data:[] });
                } else {
                    return res.status(200).json({ success: true, message: "Successfully", data: data, totalData: data.length });
                }
        } catch (error) {
            console.error('Error executing request:', error);
            res.status(500).json({ success: false, error: 'Internal server error' });
        }
    },
    getComboPlans: async (req, res) => {
        try {
            const { list_products_id, tags } = req.body;
            const normalizedTags = tags.replace(/\s/g, ''); // ลบทุกช่องว่างใน tags
    
            const sqlCheckLength = `
                SELECT 
                    TRIM(products_group_combo_list.tags) AS tags, 
                    products_group_combo_list.list_products_id
                FROM products_group_combo_list
                WHERE REPLACE(TRIM(products_group_combo_list.tags), ' ', '') = ? 
                  AND products_group_combo_list.list_products_id = ?
            `;
    
            const sql = `
                SELECT 
                    products_plans.products_plans_id,
                    products_group_combo_list.products_id,
                    products.products_id,
                    products.product_name,
                    products.id_api,
                    products.type_form_linktivity,
                    products_plans.linktivity_plans_id,
                    products_plans.day,
                    products_plans.name,
                    products.promotion_start_date,
                    products.promotion_end_date,
                    products.promotion_start_time,
                    products.promotion_end_time,
                    products.status_exp,
                    products_plans.original_amount,
                    products_plans.initial_price,
                    products_plans.usd_price,
                    products_plans.price,
                    products_plans.flash_sale_price,
                    products_plans.created_at,
                    products_plans.updated_at,
                    products_plans.deleted_at
                FROM products_group_combo_list
                INNER JOIN products ON products_group_combo_list.products_id = products.products_id
                INNER JOIN products_plans ON products_group_combo_list.products_id = products_plans.products_id
                WHERE REPLACE(TRIM(products_group_combo_list.tags), ' ', '') = ? 
                  AND products_group_combo_list.list_products_id = ?
                  AND products_plans.deleted_at IS NULL 
            `;
    
            const [checkLength] = await pool.query(sqlCheckLength, [normalizedTags, list_products_id]);

    
            const tagForQuery = checkLength.length > 0 ? 
                checkLength[0].tags.replace(/\s/g, '') : normalizedTags;
    
            const [plansData] = await pool.query(sql, [tagForQuery, list_products_id]);
            const data = await priceProduct(plansData);
    
            if (data.length === 0) {
                return res.status(404).json({ success: false, error: "ไม่พบแพ็กเกจที่คุณต้องการ", data: [] });
            } else {
                return res.status(200).json({ success: true, message: "Successfully", data: data, totalData: data.length });
            }
    
        } catch (error) {
            console.error('Error executing request:', error);
            res.status(500).json({ success: false, error: 'Internal server error' });
        }
    },
    // getComboPlans เก็บไว้ถามวุธที่หลัง
    // getComboPlans: async (req, res) => {
    //     try {
    //         const {list_products_id,tags} = req.body
    //         const normalizedTags = tags.replace(/\s/g, ''); // ลบทุกช่องว่างใน tags
    //         console.log(tags, "original tags");
    //         console.log(normalizedTags, "normalized tags");
    
    //         const sqlCheckLength = `
    //         SELECT TRIM(products_group_combo_list.tags) , products_group_combo_list.list_products_id
    //         FROM   products_group_combo_list
    //       WHERE REPLACE(TRIM(products_group_combo_list.tags), ' ', '') = ?  AND products_group_combo_list.list_products_id = ? `
    //         const sql = `
    //             SELECT 
    //                 products_plans.products_plans_id,
    //                 products_group_combo_list.products_id,
    //                 products.products_id,
    //                 products.product_name,
    //                 products.id_api,
    //                 products.type_form_linktivity,
    //                 products_plans.linktivity_plans_id,
    //                 products_plans.day,
    //                 products_plans.name,
    //                 products.promotion_start_date,
    //                 products.promotion_end_date,
    //                 products.promotion_start_time,
    //                 products.promotion_end_time,
    //                 products.status_exp,
    //                 products_plans.original_amount,
    //                 products_plans.initial_price,
    //                 products_plans.usd_price,
    //                 products_plans.price,
    //                 products_plans.flash_sale_price,
    //                 products_plans.created_at,
    //                 products_plans.updated_at,
    //                 products_plans.deleted_at
    //             FROM products_group_combo_list
    //             INNER JOIN products ON products_group_combo_list.products_id = products.products_id
    //             INNER JOIN products_plans ON products_group_combo_list.products_id = products_plans.products_id
    //             WHERE TRIM(products_group_combo_list.tags) = ? AND products_group_combo_list.list_products_id = ? AND products_plans.deleted_at IS NULL`;

    //          const [checkLength] = await pool.query(sqlCheckLength,[normalizedTags,list_products_id]);
    //          console.log(checkLength,"checkLength")
    //          if(checkLength.length>1){
              
    //             const tagForQuery = checkLength.length > 0 ? 
    //             checkLength[0].tags.replace(/\s/g, '') : normalizedTags;

    //             const [plansData] = await pool.query(sql,[tagForQuery ,checkLength[0].list_products_id]);
    //             console.log(plansData,"plansData")
    //             const data = await priceProduct(plansData)
    
    //             if (data.length === 0) {
    //                 return res.status(404).json({ success: false, error: "No data found", data:[] });

    //             }
    //              else {
    //                 return res.status(200).json({ success: true, message: "Successfully", data: data, totalData: data.length });
    //             }
    //          }else{
    //             const [plansData] = await pool.query(sql,[tags.trim(),list_products_id]);

    //             const data = await priceProduct(plansData)
    
    //             if (data.length === 0) {
    //                 return res.status(404).json({ success: false, error: "!! ไม่พบแพ็กเกจที่คุณต้องการ", data:[] });
                
    //             }
    //              else {
    //                 return res.status(200).json({ success: true, message: "Successfully", data: data, totalData: data.length });
    //             }     
    //         }
    //     } catch (error) {
    //         console.error('Error executing request:', error);
    //         res.status(500).json({ success: false, error: 'Internal server error' });
    //     }
    // },
    getGroupComboListReveiw: async (req, res) => {
        try {
            const product_params = req.params.product_params;
          
            const data = []
            const sql = `
                SELECT 
                    *
                FROM products
                WHERE product_params = ? AND source = ?
                `;
            const [groupCombo] = await pool.query(sql,[product_params,"comboJTR"]);
            const sql2 = `
                SELECT 
                    products_group_combo_list_id,
                    list_products_id,
                    products_id,
                    tags
                FROM products_group_combo_list
                WHERE list_products_id = ?   ORDER BY \`order\` ASC
                `;
                const sql3 = `SELECT url_img,status_home FROM  product_cover_img WHERE products_id = ? `
         
                for(const item of groupCombo){
                    const tag = []
                    let detailArray = ''
                    const [groupCombolist] = await pool.query(sql2,[item.products_id]);
                    const [CoverImage] = await pool.query(sql3,[item.products_id])

                    for(const i of groupCombolist){
                        detailArray = item.detail ? item.detail.split('|') : [];
                        const tagsArray = i.tags ? i.tags.split(',') : [];
                        tag.push(tagsArray)

                    }
                    const dataTags = await check(detailArray,tag)
                    data.push({
                        item,
                        cover_images:CoverImage,
                        topic:dataTags
                    })
                }
                if (data.length === 0) {
                    return res.status(200).json({ success: false, error: "No data found", data:[] });
                } else {
                    return res.status(200).json({ success: true, message: "Successfully", data: data, totalData: data.length });
                }
        } catch (error) {
            console.error('Error executing request:', error);
            res.status(500).json({ success: false, error: 'Internal server error' });
        }
    },
    getComboPlansReveiw: async (req, res) => {
        try {
            const {list_products_id,tags} = req.body
            const sqlCheckLength = `
            SELECT products_group_combo_list.tags , products_group_combo_list.list_products_id
            FROM   products_group_combo_list
            WHERE products_group_combo_list.tags = ? AND products_group_combo_list.list_products_id = ? `
            const sql = `
                SELECT 
                    products_plans.products_plans_id,
                    products_group_combo_list.products_id,
                    products.products_id,
                    products.product_name,
                    products.id_api,
                    products.type_form_linktivity,
                    products_plans.linktivity_plans_id,
                    products_plans.day,
                    products_plans.name,
                    products.promotion_start_date,
                    products.promotion_end_date,
                    products.promotion_start_time,
                    products.promotion_end_time,
                    products.status_exp,
                    products_plans.original_amount,
                    products_plans.initial_price,
                    products_plans.usd_price,
                    products_plans.price,
                    products_plans.flash_sale_price,
                    products_plans.created_at,
                    products_plans.updated_at,
                    products_plans.deleted_at
                FROM products_group_combo_list
                INNER JOIN products ON products_group_combo_list.products_id = products.products_id
                INNER JOIN products_plans ON products_group_combo_list.products_id = products_plans.products_id
                WHERE products_group_combo_list.tags = ? AND list_products_id = ? AND products_plans.deleted_at IS NULL   ORDER BY \`order\` ASC` ;

             const [checkLength] = await pool.query(sqlCheckLength,[tags,list_products_id]);
             if(checkLength.length>1){
                const [plansData] = await pool.query(sql,[checkLength[0].tags,checkLength[0].list_products_id]);

                const data = await priceProduct(plansData)
    
                if (data.length === 0) {
                    return res.status(404).json({ success: false, error: "No data found", data:[] });
                
                }
                 else {
                    return res.status(200).json({ success: true, message: "Successfully", data: data, totalData: data.length });
                }
             }else{
                const [plansData] = await pool.query(sql,[tags,list_products_id]);

                const data = await priceProduct(plansData)
    
                if (data.length === 0) {
                    return res.status(404).json({ success: false, error: "!! ไม่พบแพ็กเกจที่คุณต้องการ", data:[] });
                
                }
                 else {
                    return res.status(200).json({ success: true, message: "Successfully", data: data, totalData: data.length });
                }     
            }
        } catch (error) {
            console.error('Error executing request:', error);
            res.status(500).json({ success: false, error: 'Internal server error' });
        }
    } ,
    checkForProductInCombo: async (req, res) => {
        try {
            const { products_id } = req.body;
    
            // ตรวจสอบว่ามีการส่งค่า products_id มาหรือไม่
            if (!products_id) {
                return res.status(400).json({ message: false, error: "Missing products_id" });
            }
    
            // ดึงข้อมูลจากฐานข้อมูล
            const [rows] = await pool.query(
                `SELECT * FROM products_group_combo_list WHERE products_id = ?  ORDER BY \`order\` ASC`,
                [products_id]
            );
    
            // ตรวจสอบว่ามีสินค้าหรือไม่
            if (rows && rows.length > 0) {
                return res.status(200).json({ message: "success", status: true });
            } else {
                return res.status(404).json({ message: "not found", status: false });
            }
        } catch (error) {
            console.error("Error executing request:", error);
            return res.status(500).json({ message: error, error: "Internal server error" });
        }
    }
    
}
module.exports = comboController;