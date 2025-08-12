const pool = require('../../database/index');
// Function to remove HTML tags and keep only text content
const stripHtmlTags = (html) => {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
};
const n8nController = {
  Bestlocalproducts: async (req, res) => {
    try {
      const { local } = req.body;
      const allLocalData = [];
      const product_list = [];
      const fullrecommended_passall = [];
      let day = 0;
      // วนลูปผ่านแต่ละวัน
      for (let dayIndex = 0; dayIndex < local.length; dayIndex++) {
        const dayData = local[dayIndex];
        day++; // เพิ่ม count day
        const dayLocalData = {
          day: dayData.day,
          city: dayData.city,
          points: [],
        };
        // วนลูปผ่านแต่ละจุดในวันนั้น
        for (let pointIndex = 0; pointIndex < dayData.points.length; pointIndex++) {
          const point = dayData.points[pointIndex];
          if(point.latitude != null && point.longitude != null ){
            const [local_data] = await pool.query(
              `SELECT * FROM tourism_trip WHERE tourism_name LIKE ?`,
              [`%${point.location}%`]
            );
            
            console.log('Processing location:', point.location, 'Data:', local_data);
  
            // ตรวจสอบว่า local_data มีข้อมูล
            if (local_data.length > 0) {
              // ดึงข้อมูลสินค้าในทริปที่ตรงกับ tourism_trip_id
              const [product_data] = await pool.query(
                `SELECT * FROM tourism_trip_product WHERE tourism_trip_id = ?`,
                [local_data[0].tourism_trip_id]
              );
  
              console.log('Processing product items for location:', point.location, 'Products:', product_data);
              const getProductPrice = async (productId) => {
                try {
                  const  [product_id] = await pool.query(
                    `SELECT products_id FROM list_products WHERE list_products_id = ? LIMIT 1`,
                    [productId]
                  );
                  const [priceData] = await pool.query(
                    `SELECT initial_price FROM products_plans WHERE products_id = ? LIMIT 1`,
                    [product_id[0].products_id]
                  );
                  
                  
                  return {
                    product_id: product_id[0].products_id,
                    price: priceData.length > 0 ? priceData[0].initial_price : 0
                  };
                } catch (error) {
                  console.error(`Error getting price for product ${productId}:`, error);
                  return {
                    product_id: 24,
                    price: 10897.6
                  };
                }
              };

              const getProduct = async (productId) => {
                 try {
                   const  [product_id] = await pool.query(
                     `SELECT products_id FROM list_products WHERE list_products_id = ? LIMIT 1`,
                     [productId]
                   );
                   const [priceData] = await pool.query(
                     `SELECT initial_price FROM products_plans WHERE products_id = ? LIMIT 1`,
                     [product_id[0].products_id]
                   );
                   
                   
                   return product_id[0].products_id || 24;
                 } catch (error) {
                   console.error(`Error getting price for product ${productId}:`, error);
                   return 24;
                 }
               };
  
  
              // สร้างข้อมูลจุดที่มีข้อมูลสินค้า
              const pointWithProducts = {
                ...point,
                url_img: (() => {
                  if(local_data[0].image_path == null){
                    return "https://api.japanallpass.com/images2/images/image_gallery/default-image.webp"
                  }else{
                    let imgPath = local_data[0].image_path;
                    // If image_path is a JSON array string, parse and use the first element
                    if (typeof imgPath === 'string' && imgPath.startsWith('["')) {
                      try {
                        const arr = JSON.parse(imgPath);
                        if (Array.isArray(arr) && arr.length > 0) {
                          imgPath = arr[0];
                        }
                      } catch (e) {
                        // fallback: use as is
                      }
                    }
                    return "https://api.japanallpass.com/images2/" + imgPath.replace(/^\//, '');

                  }
                 
                })(),

                fullrecommended_pass: {
                  name: point.location,
                  product: product_data.length > 0
                    ? await Promise.all(product_data.map(product => getProductPrice(product.list_products_id)))
                    : [{ product_id: 24, price: 10897.6 }],
                },
               
                recommended_train_ticket: product_data.length > 0
                  ? await Promise.all(product_data.map(product => getProduct(product.list_products_id)))
                  : [24],
                recommended_pass: product_data.length > 0
                  ? product_data.map(product => product.list_travel_products_id).join(' , ')
                  : "",
              };

              console.log('product_data', product_data);
              
              // เพิ่ม fullrecommended_pass ลงใน fullrecommended_passall
              fullrecommended_passall.push({
                name: point.location,
                product: product_data.length > 0
                  ? await Promise.all(product_data.map(product => getProductPrice(product.list_products_id)))
                  : [{ product_id: 24, price: 10897.6 }],
              });
              
              // หาสินค้าที่มีราคาต่ำที่สุด
              if (product_data.length > 0) {
                const productPrices = await Promise.all(product_data.map(product => getProductPrice(product.list_products_id)));
                const cheapestProduct = productPrices.reduce((min, current) => {
                  return parseFloat(current.price) < parseFloat(min.price) ? current : min;
                });
                product_list.push(cheapestProduct.product_id);
              } else {
                product_list.push("24");
              }
  
              dayLocalData.points.push(pointWithProducts);
            } else {
              console.log(`No tourism data found for location: ${point.location}`);
              // เพิ่มจุดที่ไม่มีข้อมูลสินค้า
              dayLocalData.points.push({
                ...point,
                url_img: "https://api.japanallpass.com/images//images/image_gallery/default-image.webp",
                recommended_pass : null,
                recommended_train_ticket : "24"
              });
              
              // เพิ่ม default fullrecommended_pass สำหรับจุดที่ไม่มีข้อมูล
              fullrecommended_passall.push({
                name: point.location,
                product: [{ product_id: 24, price: 10897.6 }],
              });
              
              product_list.push("0")
            }
          }
          
          // ดึงข้อมูลสถานที่ท่องเที่ยวจากชื่อ location
          
        }
        // เพิ่มข้อมูลของวันนี้
        allLocalData.push(dayLocalData);
      }
      // ตรวจสอบเงื่อนไขถ้า product_list มี "0"
      let finalProductList = product_list;
      if (product_list.includes("0")) {
        // หาสินค้าที่มีราคาต่ำที่สุดจากสินค้าทั้งหมดในระบบ
        try {
          // เเก้ไขให้เลือกสินค้าที่มีราคาต่ำที่สุดจาก products_plans โดยตรง (เฉพาะราคาที่มากกว่า 0)
          const [cheapestProduct] = await pool.query(
            `SELECT products_id, initial_price 
             FROM products_plans 
             WHERE deleted_at IS NULL 
               AND initial_price > 0
             ORDER BY initial_price ASC 
             LIMIT 1`
          );
          if (cheapestProduct.length > 0) {
            finalProductList = [cheapestProduct[0].products_id.toString()];
          } else {
            finalProductList = ["24"];
          }
        } catch (error) {
          console.error('Error finding cheapest product:', error);
          finalProductList = ["24"];
        }
      }
      // ส่งข้อมูลทั้งหมดที่เก็บใน allLocalData
      res.json({
        local_data: allLocalData,
        product_list: finalProductList,
        fullrecommended_passall: fullrecommended_passall,
        day: day
      });
    } catch (error) {
      console.error('Error in Bestlocalproducts:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  },
  GetPriceProduct: async (req, res) => {
    try {
      const { product_id } = req.body;
      const [product_data] = await pool.query(
        `SELECT * FROM products_plans WHERE products_id = ?`,
        [product_id]
      );
      res.json({
        price: product_data[0].initial_price,
      });
    } catch (error) {
      console.error("Error getting price product:", error);
    }
  },
  GetListDataProduct: async (req, res) => {
    try {
      const product_list = [];
      let count = 0;
      const [product_data] = await pool.query(
        `SELECT * FROM products WHERE status = 1 AND status_confirm = 1 AND source IN ('nta', 'linktivity')`,
      );
      for (const product of product_data) {
        count++;
        const [product_plan] = await pool.query(
          `SELECT * FROM products_plans WHERE products_id = ?`,
          [product.products_id]
        );
        product_list.push({
          count: count,
          product_id: product.products_id,
          product_name: product.product_name,
          product_params: product.product_params,
          url_img: "https://japanallpass.com/products/" + product.product_params,
          product_plan: product_plan[0].initial_price,
          details : stripHtmlTags(product.desciption_name_title) + " : " + stripHtmlTags(product.desciption_name) 
       
        });
      }
      const [product_data2] = await pool.query(
        `SELECT * FROM products WHERE status = 1 AND status_confirm = 1 AND status_combo = 1 AND source = "comboJTR"`,
      );
      for (const product2 of product_data2) {
        count++;
        const [products_group_combo_list] = await pool.query(
          `SELECT * FROM products_group_combo_list WHERE list_products_id = ?  ORDER BY products_group_combo_list.products_id ASC`,
          [product2.products_id]
        );
        const [product_plan2] = await pool.query(
          `SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL;
`,
          [products_group_combo_list[0].products_id]
        );
        product_list.push({
          count: count,
          product_id: product2.products_id,
          product_name: product2.product_name,
          product_params: product2.product_params,
          url_img: "https://japanallpass.com/products_/" + product2.product_params,
          product_plan: product_plan2[0].initial_price,
          details : stripHtmlTags(product2.desciption_name_title) + " : " + stripHtmlTags(product2.desciption_name) 
       
        });
      }
      res.json({
        "product_list": product_list
      });
    } catch (error) {
      console.error("Error getting list data product:", error);
    }
  },
};
module.exports = n8nController;