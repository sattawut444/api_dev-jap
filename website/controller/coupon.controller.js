// ของใหม่
const pool = require("../../database/index");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const jwt = require("jsonwebtoken");
const QRCode = require("qrcode");
const moment = require("moment");

// เช็คราคาสินค้า ราคาสุดท้าย
const checkPricePromtion = (data) => {
  let price = data.initial_price;
  if (data.flash_sale_price > 0 && data.price > 0) {
    if (data.promotion_start_date != null) {
      const currentDate = moment();
      const currentTime = moment().format("HH:mm:ss");
      const promotionStartDate = moment(data.promotion_start_date).format(
        "YYYY-MM-DD"
      );
      const promotionStartTime = data.promotion_start_time;
      const promotionEndDate = moment(data.promotion_end_date).format(
        "YYYY-MM-DD"
      );
      const promotionEndTime = data.promotion_end_time;
      if (
        currentDate >= promotionStartDate &&
        currentDate <= promotionEndDate
      ) {
        if (
          data.promotion_start_time != null &&
          data.promotion_end_time != null
        ) {
          if (
            promotionEndTime > currentTime &&
            promotionStartTime <= currentTime
          ) {
            price = data.flash_sale_price;
          } else {
            price = data.price;
          }
        } else {
          price = data.initial_price;
        }
      }
    }
  } else if (data.price > 0) {
    price = data.price;
  }
  return price;
};
// เช็ค ราคาขั้นต่ำสุด ราคาสูงสุด จำนวนสินค้า  
const checkSumPriceTotalCount = async (body) => {
  let totalCount = 0;
  let sumPrice = 0;
  let basket_product_type_id = [];
  for (const i of body) {
    let sqlForBaseketType = `
            Select 
              basket_product_type.basket_product_type_id ,
              basket_product_type.count ,
              basket_product_type.product_plan_id ,
              products.promotion_start_date,
              products.promotion_end_date,
              products.promotion_start_time,
              products.promotion_end_time,
              products_plans.initial_price ,
              products_plans.price ,
              products_plans.flash_sale_price
            FROM basket_product_type
                 INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                INNER JOIN products ON products_plans.products_id = products.products_id 
            WHERE basket_product_id = ? `;
    let [basketType] = await pool.query(sqlForBaseketType, [
      i.basket_product_id,
    ]);
    if (basketType.length === 0) {
      continue;
    }
    for (const ii of basketType) {
      let price = checkPricePromtion(ii);

      if (ii.count > 0) {
        totalCount = totalCount + ii.count;
        sumPrice = sumPrice + price * ii.count;
        basket_product_type_id.push(ii.basket_product_type_id);
      }
    }
  }
  return { totalCount, sumPrice, basket_product_type_id };
};
// เช็ควันหมดอายุของคูปอง
async function checkExpiration(item, body) {
  try {
    let data = "";
    // Check Date
    const bangkokOffset = 7 * 60; // Bangkok is UTC+7
    const startDate = new Date(
      new Date(item.coupons.coupon_start_date).getTime() +
        bangkokOffset * 60 * 1000
    );
    const endDate = new Date(
      new Date(item.coupons.coupon_end_date).getTime() +
        bangkokOffset * 60 * 1000
    );
    // Check Time
    const startTime = item.coupons.coupon_start_time;
    const endTime = item.coupons.coupon_end_time;
    // รวม วันเวลา
    const [startHours, startMinutes, startSeconds] = startTime
      .split(":")
      .map(Number);
    const [endHours, endMinutes, endSeconds] = endTime.split(":").map(Number);
    startDate.setHours(startHours, startMinutes, startSeconds);
    endDate.setHours(endHours, endMinutes, endSeconds);
    const sql = "UPDATE coupons SET status = ? WHERE coupons_id = ?";
    const value = [0, item.coupons.coupons_id];

    if (startDate <= new Date() && endDate >= new Date()) {
      // cnosole.log(item.coupons.coupon_name, "coupon");
      // Check Time
      if (
        item.coupons.limit_per_person > item.usage ||
        item.coupons.limit_per_person == null
      ) {
        //  console.log(item.coupons.coupon_name,"limit_per_person",item.coupons.limit_per_person)
        if (body.length > 0) {
          const couponList = await checkPrice(item, body);

          if (couponList.length > 0) {
            data = couponList;
          }
        }
      } else {
        const sql1 =
          "UPDATE users_applications_coupons SET status = ? WHERE users_applications_coupons_id = ?";
        const value1 = [0, item.users_applications_coupons_id];
        await pool.query(sql1, value1);
        return false;
      }
    } else {
      if (endDate < new Date()) {
        await pool.query(sql, value);
      }
      return false;
    }
    if (data.length > 0) {
      data[0].is_operational = 1;
      return data;
    } else {
      data = [{ basket_product_type_id: [], coupon: item.coupons }];
      data[0].is_operational = 0;
      return data;
    }
  } catch (error) {
    console.error("Error checking expired coupons:", error);
    throw error; // ส่งต่อข้อผิดพลาดถ้าจำเป็น
  }
}

// เช็คส่วนลดของคูปอง ส่วนคาร่วมราการ ส่วนลดรวม ส่วนลดสินค้าต่อหน่วย ส่วนลดสินค้าต่อหน่วย เปอร์เซ็น ส่วนลดรวมแบบมีเงื่อนไข บาท ส่วนลดรวมแบบมีเงื่อนไข เปอร์เซ็น
async function checkPrice(coupon, body) {
  try {
    let couponList = "";
    let sql = `
            SELECT 
                id
            FROM coupon_type
            WHERE id = ?`;
    const [discountType] = await pool.query(sql, [
      coupon.coupons.discount_type,
    ]);
    const { totalCount, sumPrice, basket_product_type_id } =
      await checkSumPriceTotalCount(body);
    // ส่วนลดรวม เปอร์เซ็น -------------------------------------------------------------------------
    // เช็ค จำนวนสินค้า
    if (
      coupon.coupons.limit_product <= totalCount ||
      coupon.coupons.limit_product == null
    ) {
      const minimum_order = coupon.coupons.minimum_order;
      const maximum_order = coupon.coupons.maximum_order;
      // เช็ค ราคาสินค้า
      if (
        minimum_order <= sumPrice ||
        // && maximum_order >= sumPrice) 
        (minimum_order <= sumPrice && maximum_order == null)
      ) {
        if (discountType[0].id == 1) {
          let totalCount = 0;
          let sumPrice = 0;
          let basket_product_type_id = [];
          for (const i of body) {
            let sqlForBaseketType = `
                    Select 
                      basket_product_type.basket_product_type_id ,
                      basket_product_type.count ,
                      basket_product_type.product_plan_id ,
                      products.promotion_start_date,
                      products.promotion_end_date,
                      products.promotion_start_time,
                      products.promotion_end_time,
                      products_plans.initial_price ,
                      products_plans.price ,
                      products_plans.flash_sale_price
                    FROM basket_product_type
                        INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                        INNER JOIN products ON products_plans.products_id = products.products_id 
                    WHERE basket_product_id = ? `;
            let [basketType] = await pool.query(sqlForBaseketType, [
              i.basket_product_id,
            ]);
            if (basketType.length === 0) {
              continue;
            }
            for (const ii of basketType) {
              let price = checkPricePromtion(ii);
              if (ii.count > 0) {
                totalCount = totalCount + ii.count;
                sumPrice = sumPrice + price * ii.count;
                basket_product_type_id.push(ii.basket_product_type_id);
              }
            }
          }

          // ส่งคูปองที่ใช้ได้กลับ
          // const product = await checkGroupProduct(basket_product_type_id, coupon.coupons, body)
          // const product = await checkProduct(
          //   basket_product_type_id,
          //   coupon.coupons,
          //   body
          // );
          const product = await checkGroupProduct(basket_product_type_id, coupon.coupons, body)
          if (product.length > 0) {
            // const data = {basket_product_type_id:basket_product_type_id, coupon:coupon.coupons}
            couponList = product;
          } else {
            couponList = false;
          }


          // ส่วนลดรวม บาท / ส่วนลดรวมแบบมีเงื่อนไข บาท ------------------------------------------------------
        } else if (discountType[0].id == 2 || discountType[0].id == 5) {

          // ส่งคูปองที่ใช้ได้กลับ
          const product = await checkGroupProduct(basket_product_type_id, coupon.coupons, body)
          // const product = await checkProduct(
          //   basket_product_type_id,
          //   coupon.coupons,
          //   body
          // );

          if (product.length > 0) {
            // const data = {basket_product_type_id:basket_product_type_id, coupon:coupon.coupons}
            couponList = product;
          } else {
            couponList = false;
          }

          // ส่วนลดสินค้าต่อหน่วย บาท ------------------------------------------------------------------------
        } else if (discountType[0].id == 3) {

          // const product = await checkProduct([], coupon.coupons, body);
          const product = await checkGroupProduct([], coupon.coupons, body)
          if (product.length > 0) {
            // const data = {basket_product_type_id: i.basket_product_type_id, coupon: coupon.coupons}
            couponList = product;
          } else {
            couponList = false;
          }
 

          // ส่วนลดสินค้าต่อหน่วย เปอร์เซ็น ---------------------------------------------------------------------
        } else if (discountType[0].id == 4 || discountType[0].id == 7) {
          let totalCount = 0;
          let sumPrice = 0;
          let basket_product_type_id = [];
          for (const i of body) {
            let sqlForBaseketType = `
                    Select 
                      basket_product_type.basket_product_type_id ,
                      basket_product_type.count ,
                      basket_product_type.product_plan_id ,
                      products.promotion_start_date,
                      products.promotion_end_date,
                      products.promotion_start_time,
                      products.promotion_end_time,
                      products_plans.initial_price ,
                      products_plans.price ,
                      products_plans.flash_sale_price
                    FROM basket_product_type
                        INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                        INNER JOIN products ON products_plans.products_id = products.products_id 
                    WHERE basket_product_id = ? `;
            let [basketType] = await pool.query(sqlForBaseketType, [
              i.basket_product_id,
            ]);
            if (basketType.length === 0) {
              continue;
            }
            for (const ii of basketType) {
              let price = checkPricePromtion(ii);
              if (ii.count > 0) {
                totalCount = totalCount + ii.count;
                sumPrice = sumPrice + price * ii.count;
                basket_product_type_id.push(ii.basket_product_type_id);
              }
            }
          }
          // const product = await checkGroupProduct([], coupon.coupons, body)

          // const product = await checkProduct([], coupon.coupons, body);
          const product = await checkGroupProduct([], coupon.coupons, body)
          if (product.length > 0) {
            // const data = {basket_product_type_id: i.basket_product_type_id, coupon: coupon.coupons}
            couponList = product;
          } else {
            couponList = false;
          }
          // ส่วนลดรวมแบบมีเงื่อนไข บาท ----------------------------------------------------------------------
        } else if (discountType[0].id == 6) {
          // const product = await checkProduct([], coupon.coupons, body);
          const product = await checkGroupProduct([], coupon.coupons, body)

          if (product.length > 0) {
            // const data = {basket_product_type_id: i.basket_product_type_id, coupon: coupon.coupons}
            couponList = product;
          } else {
            couponList = false;
          }

        }
      }
    }
    //----------------------------------------------------------------------------------------------
    if (couponList.length > 0) {
      return couponList;
    } else {
      return false;
    }
  } catch (error) {
    console.error("Error checking expired coupons:", error);
    throw error; // ส่งต่อข้อผิดพลาดถ้าจำเป็น
  }
}

async function checkGroupProduct(basket_product_type_id, coupon, body) {
  try {
    let dataProduct = [];
    let sql = `
            SELECT 
                coupons_group_product_id,
                coupons_id,
                main_categories_id
            FROM coupons_group_product
            WHERE coupons_id = ?`;
    const [GroupCoupon] = await pool.query(sql, [coupon.coupons_id]);
    let sql2 = `
            SELECT 
                coupons_group_product_no_id,
                coupons_id,
                main_categories_id
            FROM coupons_group_product_no
            WHERE coupons_id = ?`;
    const [GroupCouponNo] = await pool.query(sql2, [coupon.coupons_id]);

    if (GroupCoupon.length > 0) {
      let statusData = [];
      if (body.length > 0) {
        // console.log("test-1")
        for (const item of body) {
          let semiStatusData = [];
          let sqlForBaseket = `
                  Select 
                    products.products_id,
                    products.source 
                  FROM basket_product
                      INNER JOIN products ON basket_product.product_id = products.products_id 
                  WHERE basket_product_id = ? `;
          let [basketProduct] = await pool.query(sqlForBaseket, [
            item.basket_product_id,
          ]);
          if (basketProduct.length === 0) {
            continue;
          }

          for (const i of basketProduct) {
            // let sql1 = `
            //             SELECT 
            //                 *
            //             FROM coupons_group_product
            //             WHERE coupons_id = ?`;
            // const [main_categories] = await pool.query(sql1, [
            //   coupon.coupons_id,
            // ]);
            let sql2 = `
                        SELECT 
                            products.products_id,
                            main_categories.main_categories_id,
                            main_categories.name,
                            main_categories.discount,
                            products.source
                        FROM products
                        INNER JOIN products_main_categories ON products.products_id = products_main_categories.products_id
                        INNER JOIN main_categories ON products_main_categories.main_categories_id = main_categories.main_categories_id
                        WHERE products.products_id = ?`;
            const [Categories] = await pool.query(sql2, [i.products_id]);

            for (const ii of Categories) {
              let sql = `
                            SELECT 
                                coupons_group_product_id,
                                coupons_id,
                                main_categories_id
                            FROM coupons_group_product
                            WHERE main_categories_id = ? && coupons_id = ?`;
              const [GroupProduct] = await pool.query(sql, [
                ii.main_categories_id,
                coupon.coupons_id,
              ]);

              if (GroupProduct&&GroupProduct.length > 0 
                // || main_categories.length === 0
              ) {
                basket_product_type_id = [];
                semiStatusData.push(true);
                break; // หยุดการทำงานของลูปภายในแล้วไปยังลูปภายนอก
              } else {
                semiStatusData.push(false);
              }
            }
          }
          if (semiStatusData.length > 0) {
            const semiAllTrue = semiStatusData.some((status) => status === true);
            if (semiAllTrue == true) {
              statusData.push(true);
              break;
            }else{
              statusData.push(false);
            }
          }
        }
        if (GroupCouponNo.length > 0) {
          if (body.length > 0) {
            for (const item of body) {
              let semiStatusData = [];
              let sqlForBaseket = `
                      Select 
                        products.products_id,
                        products.source 
                      FROM basket_product
                          INNER JOIN products ON basket_product.product_id = products.products_id 
                      WHERE basket_product_id = ? `;
              let [basketProduct] = await pool.query(sqlForBaseket, [
                item.basket_product_id,
              ]);
              if (basketProduct.length === 0) {
                continue;
              }
    
              for (const i of basketProduct) {
                let sql = `
                            SELECT 
                                products.products_id,
                                main_categories.main_categories_id,
                                main_categories.name,
                                main_categories.discount,
                                products.source
                            FROM products
                            INNER JOIN products_main_categories ON products.products_id = products_main_categories.products_id
                            INNER JOIN main_categories ON products_main_categories.main_categories_id = main_categories.main_categories_id
                            WHERE products.products_id = ?`;
                const [Categories] = await pool.query(sql, [i.products_id]);
                for (const ii of Categories) {
                  let sql = `
                                SELECT 
                                    coupons_group_product_no_id,
                                    coupons_id,
                                    main_categories_id
                                FROM coupons_group_product_no
                                WHERE main_categories_id = ? && coupons_id = ?`;
                  const [GroupProductNo] = await pool.query(sql, [
                    ii.main_categories_id,
                    coupon.coupons_id,
                  ]);
    
                  if (GroupProductNo.length > 0) {
                   semiStatusData.push(false);   
                    // const productGroup = await checkProduct(
                    //   i.basket_product_type_id,
                    //   coupon,
                    //   body
                    // );
                    // if (productGroup.length > 0) {
                    //   for (const item of productGroup) {
                    //     dataProduct.push(item);
                    //   }
                    // }
      
                  }else{
                    semiStatusData.push(true);
                    break;
                  }
                }
        
              }
              if (semiStatusData.length > 0) {
                const semiAllTrue = semiStatusData.some((status) => status === true);
                if (semiAllTrue === true) {
                  statusData.push(true);
                  break;
                }else{
                  statusData.push(false);
                }
              }
            }
            // if (statusData.length > 0) {
            //   const allTrue = statusData.some((status) => status === true);
            //   if (allTrue == true) {
            //     const productGroup = await checkProduct(
            //       basket_product_type_id,
            //       coupon,
            //       body
            //     );
            //     if (productGroup.length > 0) {
            //       for (const item of productGroup) {
            //         dataProduct.push(item);
            //       }
            //     }
            //   } 
            // } 
          }
        } 
        // if (coupon.discount_type < 3) {
          if (statusData.length > 0) {
            const allTrue = statusData.some((status) => status === true);
            if(allTrue == true){
              const productGroup = await checkProduct(
                basket_product_type_id,
                coupon,
                body
              );

              if (productGroup.length > 0) {
                for (const item of productGroup) {
                  dataProduct.push(item);
                }
              }
            }
          }
        // } else {
        //   if (statusData.length > 0) {
        //     const allTrue = statusData.some((status) => status === true);
        //     if (allTrue == true) {
        //       const productGroup = await checkProduct(
        //         basket_product_type_id,
        //         coupon,
        //         body
        //       );
        //       if (productGroup.length > 0) {
        //         for (const item of productGroup) {
        //           dataProduct.push(item);
        //         }
        //       }
        //     }
        //   }
        // }
 
      }
    }
     else if (GroupCouponNo.length > 0) {
      let statusData = [];
      if (body.length > 0) {
        for (const item of body) {
          let semiStatusData = [];
          let sqlForBaseket = `
                  Select 
                    products.products_id,
                    products.source 
                  FROM basket_product
                      INNER JOIN products ON basket_product.product_id = products.products_id 
                  WHERE basket_product_id = ? `;
          let [basketProduct] = await pool.query(sqlForBaseket, [
            item.basket_product_id,
          ]);
          if (basketProduct.length === 0) {
            continue;
          }

          for (const i of basketProduct) {
            let sql = `
                        SELECT 
                            products.products_id,
                            main_categories.main_categories_id,
                            main_categories.name,
                            main_categories.discount,
                            products.source
                        FROM products
                        INNER JOIN products_main_categories ON products.products_id = products_main_categories.products_id
                        INNER JOIN main_categories ON products_main_categories.main_categories_id = main_categories.main_categories_id
                        WHERE products.products_id = ?`;
            const [Categories] = await pool.query(sql, [i.products_id]);
            for (const ii of Categories) {
              let sql = `
                            SELECT 
                                coupons_group_product_no_id,
                                coupons_id,
                                main_categories_id
                            FROM coupons_group_product_no
                            WHERE main_categories_id = ? && coupons_id = ?`;
              const [GroupProductNo] = await pool.query(sql, [
                ii.main_categories_id,
                coupon.coupons_id,
              ]);
 
              if (GroupProductNo.length > 0) {
               semiStatusData.push(false);   
                // const productGroup = await checkProduct(
                //   i.basket_product_type_id,
                //   coupon,
                //   body
                // );
                // if (productGroup.length > 0) {
                //   for (const item of productGroup) {
                //     dataProduct.push(item);
                //   }
                // }
  
              }else{
                semiStatusData.push(true);
                break;
              }
            }
    
          }
          if (semiStatusData.length > 0) {
            const semiAllTrue = semiStatusData.some((status) => status === true);
            if (semiAllTrue === true) {
              statusData.push(true);
              break;
            }else{
              statusData.push(false);
            }
          }
        }
        if (statusData.length > 0) {
          const allTrue = statusData.some((status) => status === true);
          if (allTrue == true) {
            const productGroup = await checkProduct(
              basket_product_type_id,
              coupon,
              body
            );
            if (productGroup.length > 0) {
              for (const item of productGroup) {
                dataProduct.push(item);
              }
            }
          } 
        } 
      }
    } 
    else {

      const productGroup = await checkProduct(
        basket_product_type_id,
        coupon,
        body
      );
      if (productGroup.length > 0) {
        for (const item of productGroup) {
          dataProduct.push(item);
        }
      }
    }
    if (dataProduct.length > 0) {
      return dataProduct;
    }else{
      return false; 
    }
  } catch (error) {
    console.error("Error checking expired coupons:", error);
    throw error; // ส่งต่อข้อผิดพลาดถ้าจำเป็น
  }
}
async function checkProduct(basket_product_type_id, coupon, body) {
  try {
    // แบบ ราคารวม  -----------------------

    // if (basket_product_type_id.length > 0) {
    let totalData = [];
    let statusProduct = [];
    let list_products_id = [];
    let list_products_id_JTR = [];
    let No_products_id = [];

    let sqlProduct = `
                SELECT 
                    *
                FROM coupons_products
                WHERE coupons_id = ?`;
    const [UserProduct] = await pool.query(sqlProduct, [coupon.coupons_id]);
    let sqlNoProduct = `
                SELECT 
                    *
                FROM coupons_products_no
                WHERE coupons_id = ?`;
    const [NoProduct] = await pool.query(sqlNoProduct, [coupon.coupons_id]);

    let array_status_checkbox = coupon.status_checkbox.split(",").map(Number);
    //------------------------status_checkbox----------------------------
    if (array_status_checkbox[1] === 2) { 
      let semiStatusCheckbox = [];
      for (const i of body) {
   
        let sqlForBaseketType = `
                Select 
                  basket_product_type.basket_product_type_id ,
                  basket_product_type.count ,
                  basket_product_type.product_plan_id ,
                  products.promotion_start_date,
                  products.promotion_end_date,
                  products.promotion_start_time,
                  products.promotion_end_time,
                  products_plans.initial_price ,
                  products_plans.price ,
                  products_plans.flash_sale_price
                FROM basket_product_type
                    INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                    INNER JOIN products ON products_plans.products_id = products.products_id 
                WHERE basket_product_id = ? `;
        let [basketType] = await pool.query(sqlForBaseketType, [
          i.basket_product_id,
        ]);
        if (basketType.length === 0) {
          continue;
        }  
     
        for (const ii of basketType) {
          let sql = `
                  SELECT
                        products.products_id,
                        promotion_start_date,
                        promotion_start_time,
                        promotion_end_date,
                        promotion_end_time
                            FROM products
                            INNER JOIN products_plans ON products.products_id = products_plans.products_id
                            WHERE products_plans.products_plans_id = ?`;
          const [promotion] = await pool.query(sql, [ii.product_plan_id]);
          const promotionStartDate = moment(ii.promotion_start_date).format(
            "YYYY-MM-DD"
          );
          const promotionStartTime = ii.promotion_start_time;

          const promotionEndDate = moment(ii.promotion_end_date).format(
            "YYYY-MM-DD"
          );
          const promotionEndTime = ii.promotion_end_time;
          let promotion_start_datetime = null;
          let promotion_end_datetime = null;
          if (promotionStartDate && promotionStartTime) {
            const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
            promotion_start_datetime = moment(
              startDateTime,
              moment.ISO_8601
            ).format("YYYY-MM-DDTHH:mm:ss");
          } else {
            promotion_start_datetime = null;
          }

          if (promotionEndDate && promotionEndTime) {
            const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
            promotion_end_datetime = moment(
              endDateTime,
              moment.ISO_8601
            ).format("YYYY-MM-DDTHH:mm:ss");
          } else {
            promotion_end_datetime = null;
          }
        

          const now = moment();
          // let diffDay = moment(new Date()).diff(
          //   moment(plan.updated_at),
          //   "days"
          // );
          let isPromotionPeriod =
          promotion_start_datetime &&
          promotion_end_datetime &&
            now.isBetween(
              promotion_start_datetime,
              promotion_end_datetime
            );
            // console.log("isPromotionPeriod: ",isPromotionPeriod)
            // console.log("ii.price: ",ii.price)
          if (isPromotionPeriod  && ii.flash_sale_price > 0) {
            semiStatusCheckbox.push(false); 
            // break
          } else if(ii.price > 0){
     
            semiStatusCheckbox.push(false);
            // break
          } else {
            semiStatusCheckbox.push(true); 
          }
        }
      
      
      }
      if(semiStatusCheckbox.length > 0){
        if(semiStatusCheckbox.every((status) => status === true)){
          statusProduct.push(true);
        }
        else{
          statusProduct.push(false);
        }
  
      }

    } else {
      statusProduct.push(true);
    }

    if (UserProduct.length > 0) {
      // console.log(5.1)

      for (const ii of UserProduct) {
        let sql = `
                    SELECT 
                        products_id,
                        products_plans_id
                    FROM list_products
                    WHERE list_products_id = ?`;
        const [datalist] = await pool.query(sql, [ii.list_products_id]);
        // console.log("datalist: ",datalist)
        if(datalist.length > 0){
        if (datalist[0].products_plans_id == 0) {
          let sql1 = `
                        SELECT 
                            source
                        FROM products
                        WHERE products_id = ? `;
          const [dataJTR] = await pool.query(sql1, [datalist[0].products_id]);
          let sql = ` SELECT 
                            products_plans_id,
                            products_id
                        FROM products_plans
                        WHERE products_id = ? AND deleted_at IS NULL`;
          const [dataPlan] = await pool.query(sql, [datalist[0].products_id]);


          if (dataJTR[0].source === "jtr") {
            list_products_id_JTR.push(datalist[0].products_id);
          } else {
            for (const item of dataPlan) {
              list_products_id.push(item.products_plans_id);
            }
          }
        } else {
          list_products_id.push(datalist[0].products_plans_id);
        }
        }
      }

      if (body&&body.length > 0) {
        const data = [];  
     
        let semiStatusForProducts = [];
        for (const item of body) {
          let sqlForBaseketType = `
                  Select 
                    basket_product_type.basket_product_type_id ,
                    basket_product_type.count ,
                    basket_product_type.product_plan_id ,
                    products.promotion_start_date,
                    products.promotion_end_date,
                    products.promotion_start_time,
                    products.promotion_end_time,
                    products_plans.initial_price ,
                    products_plans.price ,
                    products_plans.flash_sale_price ,
                    products.source 
                  FROM basket_product_type
                      INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                      INNER JOIN products ON products_plans.products_id = products.products_id 
                  WHERE basket_product_id = ? `;
          let [basketType] = await pool.query(sqlForBaseketType, [
            item.basket_product_id,
          ]);
          if (basketType.length === 0) {
            continue;
          }
          if(list_products_id.length > 0){ 
          for (const i of basketType) {
            // if (i.source === "jtr") {
            //     data.push(i.product_plan_id);
            //   // statusProduct.push(true);
            //   semiStatusForProducts.push(true);
            //   // break  // หยุดการทำงานของลูปภายในแล้วไปยังลูปภายนอก
            // } else { 
              // หาก `list_products_id` เป็น `0` หรือมี `productId` อยู่ในนั้น จะเป็น True
              const isPresent =
                list_products_id.includes(0) ||
                list_products_id.includes(i.product_plan_id);
                   semiStatusForProducts.push(isPresent);

              // ถ้าต้องการให้ลูปหยุดทำงานเมื่อเจอ isPresent === true
              if (isPresent === true) {
                break; // หยุดการทำงานของลูปภายในแล้วไปยังลูปภายนอก
              }
            // }
          }
         }
         if (list_products_id_JTR.length > 0 ) {
          const dataJTR = [];

          for (const itemJTR of basketType) {
            let sql = `
             SELECT 
                products_id
             FROM products_plans 
             WHERE products_plans_id = ? ` ;
            const [data] = await pool.query(sql, [itemJTR.product_plan_id]);
            dataJTR.push(data[0].products_id);
          }

          // ตรวจสอบว่า บางค่าใน `list_products_id` ต้องมีอยู่ใน `data`
          const isPresent = list_products_id_JTR.some((id) =>
            dataJTR.includes(id)
          );

          
    
          semiStatusForProducts.push(isPresent);
        } 
            if (semiStatusForProducts.length > 0) {
            if (
              semiStatusForProducts.some((status) => status === true)
            ) {
              break
            }
          }
        }   
          if (semiStatusForProducts.length > 0) {
            if (
              semiStatusForProducts.some((status) => status === true)
            ) {
              statusProduct.push(semiStatusForProducts.some((status) => status === true));
            }else {
              statusProduct.push(false);
            }
          }
        
        // if (data.length > 0) {
          if (data.length > 0) {
          if (list_products_id_JTR.length > 0 ) {
            const dataJTR = [];
 
            for (const item of data) {
              let sql = `
               SELECT 
                  products_id
               FROM products_plans 
               WHERE products_plans_id = ? ` ;
              const [data] = await pool.query(sql, [item]);
              dataJTR.push(data[0].products_id);
            }

            // ตรวจสอบว่า บางค่าใน `list_products_id` ต้องมีอยู่ใน `data`
            const isPresent = list_products_id_JTR.some((id) =>
              dataJTR.includes(id)
            );
 
            
      
            statusProduct.push(isPresent);
          } 
       
          // else {
          //   // ตรวจสอบว่า บางค่าใน `list_products_id` ต้องมีอยู่ใน `data`
          //   const isPresent = list_products_id.some((id) => data.includes(id));
     
          //   statusProduct.push(isPresent);
          // }
        }
      } else {
        statusProduct.push(false);
      }

    } else if (NoProduct.length > 0) {

      for (const ii of NoProduct) {
        let sql = `
                    SELECT
                        products_id,
                        products_plans_id
                    FROM list_products
                    WHERE list_products_id = ?`;
        const [data] = await pool.query(sql, [ii.list_products_id]);
        if(data.length > 0){
        if (data[0].products_plans_id == 0) {
          let sql = `
                        SELECT 
                            products_plans_id
                        FROM products_plans
                        WHERE products_id = ?`;
          const [data1] = await pool.query(sql, [data[0].products_id]);
          for (const item of data1) {
            No_products_id.push(item.products_plans_id);
          }
        } else {
          No_products_id.push(data[0].products_plans_id);
        }
        }
      }

      if (body.length > 0) {
        const data = [];
        for (const item of body) {
          let sqlForBaseketType = `
                    Select 
                      basket_product_type.basket_product_type_id ,
                      basket_product_type.count ,
                      basket_product_type.product_plan_id ,
                      products.promotion_start_date,
                      products.promotion_end_date,
                      products.promotion_start_time,
                      products.promotion_end_time,
                      products_plans.initial_price ,
                      products_plans.price ,
                      products_plans.flash_sale_price
                    FROM basket_product_type
                        INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                        INNER JOIN products ON products_plans.products_id = products.products_id 
                    WHERE basket_product_id = ? `;
          let [basketType] = await pool.query(sqlForBaseketType, [
            item.basket_product_id,
          ]);
          if (basketType.length === 0) {
            continue;
          }

          for (const i of basketType) {
            if (coupon.discount_type === 5) {
              if (body.length > 1) {
                data.push(i.product_plan_id);
              } else {
                statusProduct.push(false);
              }
            } else {
              // หาก `list_products_id` เป็น `0` หรือมี `productId` อยู่ในนั้น จะเป็น True
              const isPresent =
                No_products_id.includes(0) ||
                !No_products_id.includes(i.product_plan_id);

              statusProduct.push(isPresent);

            }
          }
        }

        if (data.length > 0) {
          // ตรวจสอบว่า ทุกค่าใน `list_products_id` ไม่มีอยู่ใน `data`
          const isPresent = No_products_id.every((id) => !data.includes(id));

          statusProduct.push(isPresent);
        }
      } else {
        statusProduct.push(false); 
      }
    } else {
      // console.log(5.3)
      statusProduct.push(true);
    }

    // เช็ค statusProduct ว่าเป็น true ทั้งหมดรึไหม่

    const allTrue = statusProduct.every((status) => status === true);
    if (allTrue == true) {
      // console.log("totalData: ",totalData)
      totalData.push({
        basket_product_type_id: basket_product_type_id,
        coupon: coupon,
      });
      // console.log("totalData: ",totalData)
      return totalData;
    } else {
      return false;
    }
 
  } catch (error) {
    console.error("Error checking expired coupons:", error);
    throw error; // ส่งต่อข้อผิดพลาดถ้าจำเป็น
  }
}
async function checkLimit_productAndLimitOrder(
  basket_product_type_id,
  coupon,
  body
) {
  try {
    let dataProduct = [];
    let userID = [];
    // console.log(
    // "basket_product_type_id:", basket_product_type_id,
    // "coupon:", coupon,
    // "body:", body,
    // "body[0].basket_product_type[0]:", body[0].basket_product_type
    // );
    if (body.length > 0) {

      for (const item of body) {
        let sqlForBaseketType = ` 
                Select 
                  basket_product_type.basket_product_type_id ,
                  basket_product_type.count ,
                  basket_product_type.product_plan_id ,
                  products.promotion_start_date,
                  products.promotion_end_date,
                  products.promotion_start_time,
                  products.promotion_end_time,
                  products_plans.initial_price ,
                  products_plans.price ,
                  products_plans.flash_sale_price
                FROM basket_product_type
                    INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                    INNER JOIN products ON products_plans.products_id = products.products_id 
                WHERE basket_product_id = ? `;
        let [basketType] = await pool.query(sqlForBaseketType, [
          item.basket_product_id,
        ]);
        let totalCount = 0;
        let sumPrice = 0;
        let basket_product_type_id = [];
        if (basketType.length === 0) {
          continue;
        }
        // for (const i of basketType) {
        //     let price = checkPricePromtion(i);
        //   const sumPrice = price * i.count;
        //   if (
        //     coupon.coupons.limit_product <= i.count ||
        //     coupon.coupons.limit_product == null
        //   ) {
        //     console.log("เข้า limit_product", sumPrice);
        //     if (
        //       coupon.coupons.minimum_order <= sumPrice &&
        //       coupon.coupons.maximum_order >= sumPrice
        //     ) {
        //       console.log("เข้า minimum_order");
        //       let array_status_checkbox = coupon.coupons.status_checkbox
        //         .split(",")
        //         .map(Number);

        //       let promotion_start = 1;
        //       if (array_status_checkbox[1] === 2) {
        //         if (promotion_start) {
        //           let sql = `
        //                SELECT
        //                    products.products_id,
        //                    promotion_start_date,
        //                    promotion_start_time,
        //                    promotion_end_date,
        //                    promotion_end_time
        //                    FROM products
        //                    INNER JOIN products_plans ON products.products_id = products_plans.products_id
        //                    WHERE products_plans.products_plans_id = ?`;
        //           // console.log("products_plans_id: ",i.products_plans_id)
        //           const [promotion] = await pool.query(sql, [
        //             i.products_plans_id,
        //           ]);
        //           if (promotion[0].promotion_start_date != null) {
        //             promotion_start = 0;
        //           }
        //         }
        //       }
        //       if (promotion_start === 1) {
        //         // หาก `list_products_id` เป็น `0` หรือมี `productId` อยู่ในนั้น จะเป็น True
        //         userID.push(i.basket_product_type_id);
        //       }
        //     }
        //   }
        // }
        for (const i of body) {
          let sqlForBaseketType = `
                Select 
                  basket_product_type.basket_product_type_id ,
                  basket_product_type.count ,
                  basket_product_type.product_plan_id ,
                  products.promotion_start_date,
                  products.promotion_end_date,
                  products.promotion_start_time,
                  products.promotion_end_time,
                  products_plans.initial_price ,
                  products_plans.price ,
                  products_plans.flash_sale_price
                FROM basket_product_type
                     INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                    INNER JOIN products ON products_plans.products_id = products.products_id 
                WHERE basket_product_id = ? `;
          let [basketType] = await pool.query(sqlForBaseketType, [
            i.basket_product_id,
          ]);
          if (basketType.length === 0) {
            continue;
          }
          for (const ii of basketType) {
            let price = checkPricePromtion(ii);
            if (ii.count > 0) {
              totalCount = totalCount + ii.count;
              sumPrice = sumPrice + price * ii.count;
              basket_product_type_id.push(ii.basket_product_type_id);
            }
          }
        }
      }
      if (userID.length > 0) {
        dataProduct.push({
          basket_product_type_id: userID,
          coupon: coupon.coupons,
        });
      }
    }
    return dataProduct;
  } catch (error) {
    console.error("Error checking expired coupons:", error);
    throw error; // ส่งต่อข้อผิดพลาดถ้าจำเป็น
  }
}
const filterForBaseketProductType = (basket_product) => {
  const groupedForbasket_product_type_id = basket_product.flatMap((e) =>
    e.basket_product_type.map((id) => ({
      basket_product_type_id: id.basket_product_type_id, // เอาค่า basket_product_type_id จาก id
      type_product_id: id.type_product_id, // เอาค่า type_product_id จาก id
      name: id.name, // เอาค่าชื่อประเภท
      sub_type_name: id.sub_type_name, // เอาค่าชื่อประเภทย่อย
      product_plan_id: id.product_plan_id, // เอาค่า product_plan_id จาก id
      day: id.day, // เอาค่าระยะเวลา (เช่น '5DAYS')
      list_package_product_id: id.list_package_product_id, // เอาค่าของ list_package_product_id
      count: id.count, // เอาค่าของจำนวน
      price: id.price, // เอาค่าราคา
      product_id: e.product_id, // รวม product_id จาก e
      user_id: e.user_id, // ถ้ามีข้อมูล user_id จาก e
      source: e.source, // ถ้ามีข้อมูล source จาก e
    }))
  );

  return groupedForbasket_product_type_id;
};
const couponController = {
  getCoponList: async (req, res) => {
    try {
      const userID = req.params.userID;
      let data = [];
      if (userID == 0) {
        // data = await prisma.coupons.findMany({
        //     where: {
        //         status: parseInt(1),
        //         status_to_home: parseInt(1)
        //     }
        // });

        // -- เงื่อนไขเริ่มต้น: ต้องถึงหรือผ่านวันที่และเวลาเริ่มต้นแล้ว
        // (coupon_start_date < CURDATE() OR
        // (coupon_start_date = CURDATE() AND coupon_start_time <= CURTIME()))
        // -- เงื่อนไขสิ้นสุด: ยังไม่หมดอายุ
        // AND coupon_end_date >= CURDATE()
        // AND coupon_end_time >= CURTIME()

        let sql = `
                SELECT 
                     *
                FROM coupons
                INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                WHERE
                    CONCAT(coupon_start_date, ' ', coupon_start_time) < NOW()
                    AND CONCAT(coupon_end_date, ' ', coupon_end_time) > NOW()
                    AND special_coupon = 1 
                    AND status = 1
                    AND status_to_home = 1`;
        const [coupon] = await pool.query(sql);
        data = [...coupon];
      } else {
        const coponUser = await prisma.users_applications_coupons.findMany({
          where: {
            users_applications_id: parseInt(userID),
          },
        });
        let sql = `
                SELECT 
                    coupons.*,
                    coupon_type.id,
                    coupon_type.name,
                    coupon_end_time 
                FROM coupons
                INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                WHERE
                CONCAT(coupon_start_date, ' ', coupon_start_time) < NOW()
                AND CONCAT(coupon_end_date, ' ', coupon_end_time) > NOW()
                AND special_coupon = 1 
                AND status = 1
                AND status_to_home = 1`;
        const [coupon] = await pool.query(sql);

        // สร้าง Set ของ coupons_id ที่มาจาก coponUser เพื่อใช้ในการตรวจสอบ
        const coponUserIds = new Set(coponUser.map((item) => item.coupons_id));
        // กรองเอาข้อมูลจาก coupon (ข้อมูลที่ไม่เหมือนกัน)
        const MismatchingCoupons = coupon.filter(
          (item) => !coponUserIds.has(item.coupons_id)
        );
        // กรองเอาข้อมูลจาก coupon (ข้อมูลที่เหมือนกัน)
        const matchingCoupons = coupon.filter((item) =>
          coponUserIds.has(item.coupons_id)
        );
        // ข้อมูลเหมือนกัน

        const formatCoupon = (item, statusUse) => ({
          coupons_id: item.coupons_id,
          coupon_name: item.coupon_name,
          discount_type: item.discount_type,
          discount_type_name: item.name,
          discount_amount: item.discount_amount,
          coupon_start_date: item.coupon_start_date,
          coupon_start_time: item.coupon_start_time,
          coupon_end_date: item.coupon_end_date,
          coupon_end_time: item.coupon_end_time,
          limit_per_coupon: item.limit_per_coupon,
          limit_per_person: item.limit_per_person,
          limit_product: item.limit_product,
          remaining_coupons: item.remaining_coupons,
          maximum_order: item.maximum_order,
          minimum_order: item.minimum_order,
          detail: item.detail,
          status_checkbox: item.status_checkbox,
          special_coupon: item.special_coupon,
          status: item.status,
          statusUse: statusUse,
          created_at: item.created_at,
          updated_at: item.updated_at,
        });
        data = [
          ...matchingCoupons.map((item) => formatCoupon(item, 1)),
          ...MismatchingCoupons.map((item) => formatCoupon(item, 0)),
        ];
      }
      data.sort(
        (a, b) => new Date(a.coupon_start_date) - new Date(b.coupon_start_date)
      );
      if (!data || data.length < 0) {
        return res.status(404).json({ success: false, error: "No data found" });
      } else {
        return res.status(200).json({
          success: true,
          message: "Successfully",
          data: data,
          totelData: data.length,
        });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error : ", error });
    }
  }, 
  getCoponUser: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }
        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const userID = sessionData.profile_id;
        const [rows] = await pool.query(
          `
                    DELETE users_applications_coupons
                    FROM users_applications_coupons
                    INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
                    WHERE
                    CONCAT(coupon_end_date, ' ', coupon_end_time) < NOW()
                    AND users_applications_coupons.users_applications_id = ? 
                `,
          [userID]
        );

        let sql = `
                    SELECT 
                        coupons.coupons_id,
                        coupons.discount_type,
                        coupon_type.name AS discount_type_name,
                        coupon_name,
                        coupons.discount_amount,
                        coupons.max_discount,
                        coupons.coupon_start_date,
                        coupons.coupon_start_time,
                        coupons.coupon_end_date,
                        coupons.coupon_end_time,
                        coupons.limit_per_coupon,
                        coupons.limit_per_person,
                        coupons.limit_product,
                        coupons.remaining_coupons,
                        coupons.maximum_order,
                        coupons.minimum_order,
                        coupons.detail,
                        coupons.status_checkbox,
                        coupons.type_esim,
                        coupons.special_coupon,
                        coupons.status,
                        coupons.created_at,
                        coupons.updated_at
                    FROM users_applications_coupons
                    INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
                    INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                    WHERE users_applications_coupons.users_applications_id = ? 
                    AND coupons.status = ? 
                    `;
        const [data] = await pool.query(sql, [userID, 1]);
        if (!data || data.length == 0) {
          return res
            .status(404)
            .json({ success: false, error: "No data found" });
        } else {
          return res.status(200).json({
            success: true,
            message: "Successfully",
            data: data,
            totelData: data.length,
          });
        }
      });
    } catch (error) {
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  getCoponID: async (req, res) => {
    try {
      const id = req.params.id;
      const name = req.params.name;
      const data = await prisma.coupons.findUnique({
        where: {
          coupons_id: parseInt(id),
        },
      });
      if (!data || data.length == 0) {
        return res.status(404).json({ success: false, error: "No data found" });
      } else {
        return res.status(200).json({
          success: true,
          message: "Successfully",
          data: data,
          totelData: data.length,
        });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  getSearch: async (req, res) => {
    try {
      const {platform} = req.body 

      if(platform == "website"){
       req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }
        if (!sessionData) {
          return res.status(404).json("Session not found");
        }
        const userID = sessionData.profile_id;
        const name = req.body.name;
        const row = await prisma.coupons.findFirst({
          select: {
            coupons_id: true,
          },
          where: {
            coupon_name: name,
          },
        });
    
        if(!row || row === null ){
         return res.status(404).json({ success: false, error: "ไม่พบคูปองในระบบ" });
        }
        let data = "";
        let sql = `
            SELECT 
                *
            FROM users_applications_coupons
            WHERE users_applications_id = ? AND coupons_id = ?`;
        const [userCopon] = await pool.query(sql, [userID, row.coupons_id]);
        if (userCopon.length == 0) {
          const copon = await prisma.coupons.findFirst({
            where: {
              coupons_id: parseFloat(row.coupons_id),
            },
          });
          if (copon) {
            if (
              copon.remaining_coupons > 0 ||
              copon.remaining_coupons == null
            ) {
              data = await prisma.users_applications_coupons.create({
                data: {
                  users_applications_id: parseFloat(userID),
                  coupons_id: parseFloat(row.coupons_id),
                },
              });
              update = await prisma.coupons.update({
                where: {
                  coupons_id: parseFloat(row.coupons_id),
                },
                data: {
                  remaining_coupons: copon.remaining_coupons - 1,
                },
              });
            } else {
              return res
                .status(200)
                .json({ success: false, error: "คูปองหมดแล้ว" });
            }
          } else {
            return res
              .status(200)
              .json({ success: false, error: "ไม่พบคูปองในระบบ" });
          }
        }
        if (!data || data.length == 0) {
          return res
            .status(200)
            .json({ success: false, error: "คุณเก็บคูปองเรียบร้อยแล้ว" });
        } else {
          return res.status(200).json({
            success: true,
            message: "คุณเก็บคูปองสำเร็จแล้ว",
            data: data,
            totelData: data.length,
          });
        }
      });
      }else if(platform === "mobile") {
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
        let decoded ;
        try {
          decoded = jwt.verify(token_key, process.env.SECRETKEY);
        } catch (err) {
          return res.status(400).json({
            error: "Token has expired or is invalid. Please try again.",
          });
        } 

        const userID = decoded.profile_id;
        const name = req.body.name;
        const row = await prisma.coupons.findFirst({
          select: {
            coupons_id: true,
          },
          where: {
            coupon_name: name,
          },
        });

        if(!row || row === null ){
          return res.status(404).json({ success: false, error: "ไม่พบคูปองในระบบ" });
         }
        let data = "";
        let sql = `
            SELECT 
                *
            FROM users_applications_coupons
            WHERE users_applications_id = ? AND coupons_id = ?`;
        const [userCopon] = await pool.query(sql, [userID, row.coupons_id]);
        if (userCopon.length == 0) {
          const copon = await prisma.coupons.findFirst({
            where: {
              coupons_id: parseFloat(row.coupons_id),
            },
          });
          if (copon) {
            if (
              copon.remaining_coupons > 0 ||
              copon.remaining_coupons == null
            ) {
              data = await prisma.users_applications_coupons.create({
                data: {
                  users_applications_id: parseFloat(userID),
                  coupons_id: parseFloat(row.coupons_id),
                },
              });
              update = await prisma.coupons.update({
                where: {
                  coupons_id: parseFloat(row.coupons_id),
                },
                data: {
                  remaining_coupons: copon.remaining_coupons - 1,
                },
              });
            } else {
              return res
                .status(200)
                .json({ success: false, error: "คูปองหมดแล้ว" });
            }
          } else {
            return res
              .status(200)
              .json({ success: false, error: "ไม่พบคูปองในระบบ" });
          }
        }
        if (!data || data.length == 0) {
          return res
            .status(200)
            .json({ success: false, error: "คุณเก็บคูปองเรียบร้อยแล้ว" });
        } else {
          return res.status(200).json({
            success: true,
            message: "คุณเก็บคูปองสำเร็จแล้ว",
            data: data,
            totelData: data.length,
          });
        }
      }else{
        res.status(404).json({ success: false, error: "No data found" });
      }

    } catch (error) {
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  addCopons: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }
        if (!sessionData) {
          return res.status(404).json("Session not found");
        }
        const body = req.body;
        const userID = sessionData.profile_id;
        // const userID = 71
        // console.log("userID: ",userID)
        // console.log("body: ",body)
        let data = "";
        let sql = `
                SELECT 
                    *
                FROM users_applications_coupons
                WHERE users_applications_id = ? AND coupons_id = ?`;
        const [userCopon] = await pool.query(sql, [userID, body.coupons_id]);
        if (userCopon && userCopon.length == 0) {
          const copon = await prisma.coupons.findFirst({
            where: {
              coupons_id: parseFloat(body.coupons_id),
            },
          });
          if (copon) {
            if (
              copon.remaining_coupons > 0 ||
              copon.remaining_coupons == null
            ) {
              data = await prisma.users_applications_coupons.create({
                data: {
                  users_applications_id: parseFloat(userID),
                  coupons_id: parseFloat(body.coupons_id),
                },
              });
              update = await prisma.coupons.update({
                where: {
                  coupons_id: parseFloat(body.coupons_id),
                },
                data: {
                  remaining_coupons: copon.remaining_coupons - 1,
                },
              });
            } else {
              return res
                .status(404)
                .json({ success: false, error: "คูปองหมดแล้ว" });
            }
          } else {
            return res
              .status(404)
              .json({ success: false, error: "ไม่พบคูปองในระบบ" });
          }
        }
        if (!data || data.length == 0) {
          return res
            .status(404)
            .json({ success: false, error: "คุณได้หยิบคูปองแล้ว" });
        } else {
          return res.status(200).json({
            success: true,
            message: "สำเร็จ",
            data: data,
            totelData: data.length,
          });
        }
      });
    } catch (error) {
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  getCoponUserMoblie: async (req, res) => {
    try {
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
            let sql = `
            SELECT 
                coupons.coupons_id,
                coupons.discount_type,
                coupon_type.name AS discount_type_name,
                coupon_name,
                coupons.discount_amount,
                coupons.max_discount,
                coupons.coupon_start_date,
                coupons.coupon_start_time,
                coupons.coupon_end_date,
                coupons.coupon_end_time,
                coupons.limit_per_coupon,
                coupons.limit_per_person,
                coupons.limit_product,
                coupons.remaining_coupons,
                coupons.maximum_order,
                coupons.minimum_order,
                coupons.detail,
                coupons.status_checkbox,
                coupons.type_esim,
                coupons.special_coupon,
                coupons.status,
                coupons.created_at,
                coupons.updated_at
            FROM users_applications_coupons
            INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
            INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
            WHERE users_applications_coupons.users_applications_id = ? 
            AND coupons.status = ? 
            `;
      const [data] = await pool.query(sql, [userID, 1]);
      if (!data || data.length == 0) {
        return res.status(404).json({ success: false, error: "No data found" });
      } else {
        return res.status(200).json({
          success: true,
          message: "Successfully",
          data: data,
          totelData: data.length,
        });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  addCoponsMoblie: async (req, res) => {
    try {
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
      const body = req.body;
      const userID = decoded.profile_id;
      // const userID = 31
      // console.log("userID: ",userID)
      let data = "";
      const copon = await prisma.users_applications_coupons.findFirst({
        where: {
          users_applications_id: parseFloat(userID),
          coupons_id: parseFloat(body.coupons_id),
        },
      });
      if (!copon) {
        const copon2 = await prisma.coupons.findFirst({
          where: {
            coupons_id: parseFloat(body.coupons_id),
          },
        });
        // console.log("copon2: ",copon2)
        if (copon2) {
          if (copon2.remaining_coupons > 0) {
            data = await prisma.users_applications_coupons.create({
              data: {
                users_applications_id: parseFloat(userID),
                coupons_id: parseFloat(body.coupons_id),
              },
            });
            update = await prisma.coupons.update({
              where: {
                coupons_id: parseFloat(body.coupons_id),
              },
              data: {
                remaining_coupons: copon2.remaining_coupons - 1,
              },
            });
          } else {
            return res
              .status(404)
              .json({ success: false, error: "คูปองหมดแล้ว" });
          }
        } else {
          return res
            .status(404)
            .json({ success: false, error: "This coupon was not found" });
        }
      }
      if (!data || data.length == 0) {
        return res
          .status(404)
          .json({ success: false, error: "This coupon already exists" });
      } else {
        return res.status(200).json({
          success: true,
          message: "Successfully",
          data: data,
          totelData: data.length,
        });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  checkCoupon: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }
        if (!sessionData) {
          return res.status(404).json("Session not found");
        }
        const body = req.body;
        const userID = sessionData.profile_id;
        let data = [];
        let dataCheck = [];
        let sql = `
                SELECT 
                    users_applications_coupons.users_applications_coupons_id,
                    users_applications_coupons.users_applications_id,
                    users_applications_coupons.coupons_id,
                    users_applications_coupons.used_at,
                    users_applications_coupons.usage,
                    users_applications_coupons.status,
                    users_applications_coupons.created_at AS user_coupon_created_at,
                    users_applications_coupons.updated_at AS user_coupon_updated_at,
                    coupons.coupons_id AS coupons_coupons_id,
                    coupons.coupon_name,
                    coupons.discount_type,
                    coupon_type.name AS discount_name,
                    coupons.discount_amount,
                    coupons.max_discount,
                    coupons.coupon_start_date,
                    coupons.coupon_start_time,
                    coupons.coupon_end_date,
                    coupons.coupon_end_time,
                    coupons.limit_per_coupon,
                    coupons.limit_per_person,
                    coupons.limit_product,
                    coupons.remaining_coupons,
                    coupons.maximum_order,
                    coupons.minimum_order,
                    coupons.detail,
                    coupons.status_checkbox,
                    coupons.status AS coupons_status,
                    coupons.created_at AS coupon_created_at,
                    coupons.updated_at AS coupon_updated_at
                FROM users_applications_coupons
                INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
                INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                WHERE users_applications_coupons.users_applications_id = ?`;
        const [row] = await pool.query(sql, [userID]);
        const select = [];
        for (const item of row) {
          select.push({
            users_applications_coupons_id: item.users_applications_coupons_id,
            users_applications_id: item.users_applications_id,
            coupons_id: item.coupons_id,
            used_at: item.used_at,
            usage: item.usage,
            status: item.status,
            created_at: item.user_coupon_created_at,
            updated_at: item.user_coupon_updated_at,
            coupons: {
              coupons_id: item.coupons_coupons_id,
              coupon_name: item.coupon_name,
              discount_type: item.discount_type,
              discount_name: item.discount_name,
              discount_amount: item.discount_amount,
              max_discount: item.max_discount,
              coupon_start_date: item.coupon_start_date,
              coupon_start_time: item.coupon_start_time,
              coupon_end_date: item.coupon_end_date,
              coupon_end_time: item.coupon_end_time,
              limit_per_coupon: item.limit_per_coupon,
              limit_per_person: item.limit_per_person,
              limit_product: item.limit_product,
              remaining_coupons: item.remaining_coupons,
              maximum_order: item.maximum_order,
              minimum_order: item.minimum_order,
              detail: item.detail,
              status_checkbox: item.status_checkbox,
              status: item.coupons_status,
              created_at: item.coupon_created_at,
              updated_at: item.coupon_updated_at,
            },
          });
        }
        const coupon = select;
        if (coupon.length > 0) {
          for (const item of coupon) {
            if (item.coupons.status == 1) {
              const totalCoupon = await checkExpiration(item, body);
              if (totalCoupon) {
                dataCheck.push(totalCoupon);
              }
            } else {
              if (item.users_applications_coupons_id) {
                const sqlUpdate =
                  "UPDATE users_applications_coupons SET status = ? WHERE users_applications_coupons_id = ?";
                const value = [0, item.users_applications_coupons_id];
                await pool.query(sqlUpdate, value);
              }
            }
          }
        }
      
        if (dataCheck.length > 0) {
          for (const item of dataCheck) {
            for (const i of item) {
              // Check Date
              const bangkokOffset = 7 * 60; // Bangkok is UTC+7
              let startDate = new Date(
                new Date(i.coupon.coupon_start_date).getTime() +
                  bangkokOffset * 60 * 1000
              );
              let endDate = new Date(
                new Date(i.coupon.coupon_end_date).getTime() +
                  bangkokOffset * 60 * 1000
              );
              startDate = startDate.toISOString().split("T")[0];
              endDate = endDate.toISOString().split("T")[0];
              const group_product = await prisma.coupons_group_product.findMany({
                where: {
                    coupons_id: parseInt(i.coupon.coupons_id), // เงื่อนไขการค้นหา
                },
                select: {
                    main_categories: {
                        select: {
                            main_categories_id: true,
                            name: true,
                        },
                    },
                },
            });
              const checkboxID = i.coupon.status_checkbox
                .split(",")
                .map((id) => parseInt(id.trim(), 10));
              const [checkbox] = await pool.query(
                `
                              SELECT 
                                id,
                                name
                              FROM coupon_checkbox
                              WHERE id IN (?)`,
                [checkboxID]
              );
              data.push({
                basket_product_type_id: i.basket_product_type_id,
                coupon: {
                  coupons_id: i.coupon.coupons_id,
                  coupon_name: i.coupon.coupon_name,
                  category_id: i.coupon.category_id,
                  discount_type: i.coupon.discount_type,
                  discount_name: i.coupon.discount_name,
                  discount_amount: i.coupon.discount_amount,
                  max_discount: i.coupon.max_discount,
                  coupon_start_date: startDate,
                  coupon_start_time: i.coupon.coupon_start_time,
                  coupon_end_date: endDate,
                  coupon_end_time: i.coupon.coupon_end_time,
                  limit_per_coupon: i.coupon.limit_per_coupon,
                  limit_per_person: i.coupon.limit_per_person,
                  limit_product: i.coupon.limit_product,
                  remaining_coupons: i.coupon.remaining_coupons,
                  maximum_order: i.coupon.maximum_order,
                  minimum_order: i.coupon.minimum_order,
                  detail: i.coupon.detail,
                  group_product: group_product,
                  status_checkbox: checkbox,
                  status: i.coupon.status,
                  created_at: i.coupon.created_at,
                  updated_at: i.coupon.updated_at,
                },
                is_operational: i.is_operational,
              });
            }
          }
        }
        //  else {
        //   data.push({ success: false, message: "ไม่มีคูปองที่ใช้งานได้" });
        // }
        if (!data || data.length == 0) {
          return res
            .status(200)
            .json({ success: false, error: "No data found" ,data:[] });
        } else {
          return res.status(200).json({
            success: true,
            message: "Successfully",
            data: data,
            total: data.length,
          });
        }
      });
    } catch (error) {
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  checkCouponID: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }
        if (!sessionData) {
          return res.status(404).json("Session not found");
        }
        const body = req.body;
        const userID = sessionData.profile_id;
        // const userID = 31;
        let data = [];
        let dataCheck = [];
        let sql = `
                SELECT 
                    users_applications_coupons.users_applications_coupons_id,
                    users_applications_coupons.users_applications_id,
                    users_applications_coupons.coupons_id,
                    users_applications_coupons.used_at,
                    users_applications_coupons.usage,
                    users_applications_coupons.created_at AS user_coupon_created_at,
                    users_applications_coupons.updated_at AS user_coupon_updated_at,
                    coupons.coupons_id AS coupons_coupons_id,
                    coupons.coupon_name,
                    coupons.discount_type,
                    coupon_type.name AS discount_name,
                    coupons.discount_amount,
                    coupons.max_discount,
                    coupons.coupon_start_date,
                    coupons.coupon_start_time,
                    coupons.coupon_end_date,
                    coupons.coupon_end_time,
                    coupons.limit_per_coupon,
                    coupons.limit_per_person,
                    coupons.limit_product,
                    coupons.remaining_coupons,
                    coupons.maximum_order,
                    coupons.minimum_order,
                    coupons.detail,
                    coupons.status_checkbox,
                    coupons.status AS coupons_status,
                    coupons.created_at AS coupon_created_at,
                    coupons.updated_at AS coupon_updated_at
                FROM users_applications_coupons
                INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
                INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                WHERE users_applications_coupons.users_applications_id = ? AND coupons.coupon_name = ?`;
        const [row] = await pool.query(sql, [userID, body.coupon_name]);

        const select = [];
        if (row.length > 0) {
          for (const item of row) {
            select.push({
              users_applications_coupons_id: item.users_applications_coupons_id,
              users_applications_id: item.users_applications_id,
              coupons_id: item.coupons_id,
              used_at: item.used_at,
              usage: item.usage,
              status: item.status,
              created_at: item.user_coupon_created_at,
              updated_at: item.user_coupon_updated_at,
              coupons: {
                coupons_id: item.coupons_coupons_id,
                coupon_name: item.coupon_name,
                discount_type: item.discount_type,
                discount_name: item.discount_name,
                discount_amount: item.discount_amount,
                max_discount: item.max_discount,
                coupon_start_date: item.coupon_start_date,
                coupon_start_time: item.coupon_start_time,
                coupon_end_date: item.coupon_end_date,
                coupon_end_time: item.coupon_end_time,
                limit_per_coupon: item.limit_per_coupon,
                limit_per_person: item.limit_per_person,
                limit_product: item.limit_product,
                remaining_coupons: item.remaining_coupons,
                maximum_order: item.maximum_order,
                minimum_order: item.minimum_order,
                detail: item.detail,
                status_checkbox: item.status_checkbox,
                status: item.coupons_status,
                created_at: item.coupon_created_at,
                updated_at: item.coupon_updated_at,
              },
            });
          }
        } else {
          let sql = `
                    SELECT
                        coupons.coupons_id AS coupons_coupons_id,
                        coupons.coupon_name,
                        coupons.discount_type,
                        coupon_type.name AS discount_name,
                        coupons.discount_amount,
                        coupons.max_discount,
                        coupons.coupon_start_date,
                        coupons.coupon_start_time,
                        coupons.coupon_end_date,
                        coupons.coupon_end_time,
                        coupons.limit_per_coupon,
                        coupons.limit_per_person,
                        coupons.limit_product,
                        coupons.remaining_coupons,
                        coupons.maximum_order,
                        coupons.minimum_order,
                        coupons.detail,
                        coupons.status_checkbox,
                        coupons.status AS coupons_status,
                        coupons.created_at AS coupon_created_at,
                        coupons.updated_at AS coupon_updated_at
                    FROM coupons
                    INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                    WHERE coupons.coupon_name = ?`;
          const [row2] = await pool.query(sql, [body.coupon_name]);
          if (row2.length > 0) {
            for (const item of row2) {
              // console.log("coupons_id: ", item.coupons_coupons_id)
              await pool.query(
                `INSERT INTO users_applications_coupons (users_applications_id, coupons_id) VALUES (?, ?)`,
                [userID, item.coupons_coupons_id]
              );
              select.push({
                users_applications_coupons_id: null,
                usage: 0,
                coupons: {
                  coupons_id: item.coupons_coupons_id,
                  coupon_name: item.coupon_name,
                  discount_type: item.discount_type,
                  discount_name: item.discount_name,
                  discount_amount: item.discount_amount,
                  max_discount: item.max_discount,
                  coupon_start_date: item.coupon_start_date,
                  coupon_start_time: item.coupon_start_time,
                  coupon_end_date: item.coupon_end_date,
                  coupon_end_time: item.coupon_end_time,
                  limit_per_coupon: item.limit_per_coupon,
                  limit_per_person: item.limit_per_person,
                  limit_product: item.limit_product,
                  remaining_coupons: item.remaining_coupons,
                  maximum_order: item.maximum_order,
                  minimum_order: item.minimum_order,
                  detail: item.detail,
                  status_checkbox: item.status_checkbox,
                  status: item.coupons_status,
                  created_at: item.coupon_created_at,
                  updated_at: item.coupon_updated_at,
                },
              });
            }
          }
        }
        const coupon = select;
        if (coupon.length > 0) {
          for (const item of coupon) {
            if (item.coupons.status == 1) {
              const totalCoupon = await checkExpiration(item, body.dataProduct);
              if (totalCoupon) {
                // console.log("totalCoupon: ",totalCoupon)
                // const coupons_id = totalCoupon[0].coupon.coupons_id
                // if(item.users_applications_coupons_id == null && totalCoupon[0].is_operational == 1){
                //     await pool.query(
                //         `INSERT INTO users_applications_coupons (users_applications_id, coupons_id) VALUES (?, ?)`,
                //         [userID, coupons_id]
                //     );
                // }
                dataCheck.push(totalCoupon);
              }
            }
          }
        }
        if (dataCheck.length > 0) {
          for (const item of dataCheck) {
            for (const i of item) {
              const checkboxID = i.coupon.status_checkbox
                .split(",")
                .map((id) => parseInt(id.trim(), 10));
              const [checkbox] = await pool.query(
                `
                              SELECT 
                                id,
                                name
                              FROM coupon_checkbox
                              WHERE id IN (?)`,
                [checkboxID]
              );
              data.push({
                basket_product_type_id: i.basket_product_type_id,
                coupon: {
                  coupons_id: i.coupon.coupons_id,
                  coupon_name: i.coupon.coupon_name,
                  discount_type: i.coupon.discount_type,
                  discount_name: i.coupon.discount_name,
                  discount_amount: i.coupon.discount_amount,
                  max_discount: i.coupon.max_discount,
                  coupon_start_date: i.coupon.coupon_start_date,
                  coupon_start_time: i.coupon.coupon_start_time,
                  coupon_end_date: i.coupon.coupon_end_date,
                  coupon_end_time: i.coupon.coupon_end_time,
                  limit_per_coupon: i.coupon.limit_per_coupon,
                  limit_per_person: i.coupon.limit_per_person,
                  limit_product: i.coupon.limit_product,
                  remaining_coupons: i.coupon.remaining_coupons,
                  maximum_order: i.coupon.maximum_order,
                  minimum_order: i.coupon.minimum_order,
                  detail: i.coupon.detail,
                  status_checkbox: checkbox,
                  status: i.coupon.status,
                  created_at: i.coupon.created_at,
                  updated_at: i.coupon.updated_at,
                },
                is_operational: i.is_operational,
              });
            }
          }
        }
            // else {
            //   data.push({ success: false, message: "ไม่มีคูปองที่ใช้งานได้" });
            // }

        if (!data || data.length == 0) {
          return res
            .status(200)
            .json({ success: false, error: "No data found" ,data:[] });
        } else {
          return res
            .status(200)
            .json({ success: true, message: "Successfully", data: data });
        }
      });
    } catch (error) {
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  checkCouponMoblie: async (req, res) => {
    try {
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
      const body = req.body;
      const userID = decoded.profile_id;

      let data = [];
      let dataCheck = [];
      let sql = `
              SELECT 
                  users_applications_coupons.users_applications_coupons_id,
                  users_applications_coupons.users_applications_id,
                  users_applications_coupons.coupons_id,
                  users_applications_coupons.used_at,
                  users_applications_coupons.usage,
                  users_applications_coupons.status,
                  users_applications_coupons.created_at AS user_coupon_created_at,
                  users_applications_coupons.updated_at AS user_coupon_updated_at,
                  coupons.coupons_id AS coupons_coupons_id,
                  coupons.coupon_name,
                  coupons.discount_type,
                  coupon_type.name AS discount_name,
                  coupons.discount_amount,
                  coupons.max_discount,
                  coupons.coupon_start_date,
                  coupons.coupon_start_time,
                  coupons.coupon_end_date,
                  coupons.coupon_end_time,
                  coupons.limit_per_coupon,
                  coupons.limit_per_person,
                  coupons.limit_product,
                  coupons.remaining_coupons,
                  coupons.maximum_order,
                  coupons.minimum_order,
                  coupons.detail,
                  coupons.status_checkbox,
                  coupons.status AS coupons_status,
                  coupons.created_at AS coupon_created_at,
                  coupons.updated_at AS coupon_updated_at
              FROM users_applications_coupons
              INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
              INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
              WHERE users_applications_coupons.users_applications_id = ?`;
      const [row] = await pool.query(sql, [userID]);
      const select = [];
      for (const item of row) {
        select.push({
          users_applications_coupons_id: item.users_applications_coupons_id,
          users_applications_id: item.users_applications_id,
          coupons_id: item.coupons_id,
          used_at: item.used_at,
          usage: item.usage,
          status: item.status,
          created_at: item.user_coupon_created_at,
          updated_at: item.user_coupon_updated_at,
          coupons: {
            coupons_id: item.coupons_coupons_id,
            coupon_name: item.coupon_name,
            discount_type: item.discount_type,
            discount_name: item.discount_name,
            discount_amount: item.discount_amount,
            max_discount: item.max_discount,
            coupon_start_date: item.coupon_start_date,
            coupon_start_time: item.coupon_start_time,
            coupon_end_date: item.coupon_end_date,
            coupon_end_time: item.coupon_end_time,
            limit_per_coupon: item.limit_per_coupon,
            limit_per_person: item.limit_per_person,
            limit_product: item.limit_product,
            remaining_coupons: item.remaining_coupons,
            maximum_order: item.maximum_order,
            minimum_order: item.minimum_order,
            detail: item.detail,
            status_checkbox: item.status_checkbox,
            status: item.coupons_status,
            created_at: item.coupon_created_at,
            updated_at: item.coupon_updated_at,
          },
        });
      }
      const coupon = select;
      if (coupon.length > 0) {
        for (const item of coupon) {
          if (item.coupons.status == 1) {
            const totalCoupon = await checkExpiration(item, body);
            if (totalCoupon) {
              dataCheck.push(totalCoupon);
            }
          } else {
            if (item.users_applications_coupons_id) {
              const sqlUpdate =
                "UPDATE users_applications_coupons SET status = ? WHERE users_applications_coupons_id = ?";
              const value = [0, item.users_applications_coupons_id];
              await pool.query(sqlUpdate, value);
            }
          }
        }
      }
      if (dataCheck.length > 0) {
        for (const item of dataCheck) {
          for (const i of item) {
            // Check Date
            const bangkokOffset = 7 * 60; // Bangkok is UTC+7
            let startDate = new Date(
              new Date(i.coupon.coupon_start_date).getTime() +
                bangkokOffset * 60 * 1000
            );
            let endDate = new Date(
              new Date(i.coupon.coupon_end_date).getTime() +
                bangkokOffset * 60 * 1000
            );
            startDate = startDate.toISOString().split("T")[0];
            endDate = endDate.toISOString().split("T")[0];
            const group_product = await prisma.coupons_group_product.findMany(
              {
                where: {
                  coupons_id: parseInt(i.coupon.coupons_id), // เงื่อนไขการค้นหา
                },
                select: {
                  main_categories: {
                    select: {
                      main_categories_id: true,
                      name: true,
                    },
                  },
                },
              }
            );
            const checkboxID = i.coupon.status_checkbox
              .split(",")
              .map((id) => parseInt(id.trim(), 10));
            const [checkbox] = await pool.query(
              `
                            SELECT 
                              id,
                              name
                            FROM coupon_checkbox
                            WHERE id IN (?)`,
              [checkboxID]
            );
            data.push({
              basket_product_type_id: i.basket_product_type_id,
              coupon: {
                coupons_id: i.coupon.coupons_id,
                coupon_name: i.coupon.coupon_name,
                category_id: i.coupon.category_id,
                discount_type: i.coupon.discount_type,
                discount_name: i.coupon.discount_name,
                discount_amount: i.coupon.discount_amount,
                max_discount: i.coupon.max_discount,
                coupon_start_date: startDate,
                coupon_start_time: i.coupon.coupon_start_time,
                coupon_end_date: endDate,
                coupon_end_time: i.coupon.coupon_end_time,
                limit_per_coupon: i.coupon.limit_per_coupon,
                limit_per_person: i.coupon.limit_per_person,
                limit_product: i.coupon.limit_product,
                remaining_coupons: i.coupon.remaining_coupons,
                maximum_order: i.coupon.maximum_order,
                minimum_order: i.coupon.minimum_order,
                detail: i.coupon.detail,
                group_product: group_product,
                status_checkbox: checkbox,
                status: i.coupon.status,
                created_at: i.coupon.created_at,
                updated_at: i.coupon.updated_at,
              },
              is_operational: i.is_operational,
            });
          }
        }
      } else {
        data.push({success: false, message: "ไม่มีคูปองที่ใช้งานได้" });
      }

      if (!data || data.length == 0) {
        return res
          .status(404)
          .json({ success: false, error: "No data found" });
      } else {
        return res.status(200).json({
          success: true,
          message: "Successfully",
          data: data,
          total: data.length,
        });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  checkCouponIDMoblie: async (req, res) => {
    try {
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
      const body = req.body;
      const userID = sessionData.profile_id;
      // const userID = 31;

      let data = [];
      let dataCheck = [];
      let sql = `
                SELECT 
                    users_applications_coupons.users_applications_coupons_id,
                    users_applications_coupons.users_applications_id,
                    users_applications_coupons.coupons_id,
                    users_applications_coupons.used_at,
                    users_applications_coupons.usage,
                    users_applications_coupons.created_at AS user_coupon_created_at,
                    users_applications_coupons.updated_at AS user_coupon_updated_at,
                    coupons.coupons_id AS coupons_coupons_id,
                    coupons.coupon_name,
                    coupons.discount_type,
                    coupon_type.name AS discount_name,
                    coupons.discount_amount,
                    coupons.max_discount,
                    coupons.coupon_start_date,
                    coupons.coupon_start_time,
                    coupons.coupon_end_date,
                    coupons.coupon_end_time,
                    coupons.limit_per_coupon,
                    coupons.limit_per_person,
                    coupons.limit_product,
                    coupons.remaining_coupons,
                    coupons.maximum_order,
                    coupons.minimum_order,
                    coupons.detail,
                    coupons.status_checkbox,
                    coupons.status AS coupons_status,
                    coupons.created_at AS coupon_created_at,
                    coupons.updated_at AS coupon_updated_at
                FROM users_applications_coupons
                INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
                INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                WHERE users_applications_coupons.users_applications_id = ? AND coupons.coupon_name = ?`;
      const [row] = await pool.query(sql, [userID, body.coupon_name]);
      // console.log("row-1.1",row)
      const select = [];
      if (row.length > 0) {
        for (const item of row) {
          select.push({
            users_applications_coupons_id: item.users_applications_coupons_id,
            users_applications_id: item.users_applications_id,
            coupons_id: item.coupons_id,
            used_at: item.used_at,
            usage: item.usage,
            status: item.status,
            created_at: item.user_coupon_created_at,
            updated_at: item.user_coupon_updated_at,
            coupons: {
              coupons_id: item.coupons_coupons_id,
              coupon_name: item.coupon_name,
              discount_type: item.discount_type,
              discount_name: item.discount_name,
              discount_amount: item.discount_amount,
              max_discount: item.max_discount,
              coupon_start_date: item.coupon_start_date,
              coupon_start_time: item.coupon_start_time,
              coupon_end_date: item.coupon_end_date,
              coupon_end_time: item.coupon_end_time,
              limit_per_coupon: item.limit_per_coupon,
              limit_per_person: item.limit_per_person,
              limit_product: item.limit_product,
              remaining_coupons: item.remaining_coupons,
              maximum_order: item.maximum_order,
              minimum_order: item.minimum_order,
              detail: item.detail,
              status_checkbox: item.status_checkbox,
              status: item.coupons_status,
              created_at: item.coupon_created_at,
              updated_at: item.coupon_updated_at,
            },
          });
        }
      } else {
        let sql = `
                    SELECT
                        coupons.coupons_id AS coupons_coupons_id,
                        coupons.coupon_name,
                        coupons.discount_type,
                        coupon_type.name AS discount_name,
                        coupons.discount_amount,
                        coupons.max_discount,
                        coupons.coupon_start_date,
                        coupons.coupon_start_time,
                        coupons.coupon_end_date,
                        coupons.coupon_end_time,
                        coupons.limit_per_coupon,
                        coupons.limit_per_person,
                        coupons.limit_product,
                        coupons.remaining_coupons,
                        coupons.maximum_order,
                        coupons.minimum_order,
                        coupons.detail,
                        coupons.status_checkbox,
                        coupons.status AS coupons_status,
                        coupons.created_at AS coupon_created_at,
                        coupons.updated_at AS coupon_updated_at
                    FROM coupons
                    INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
                    WHERE coupons.coupon_name = ?`;
        const [row2] = await pool.query(sql, [body.coupon_name]);
        // console.log("row-1.2: ",row2)
        if (row2.length > 0) {
          for (const item of row2) {
            select.push({
              users_applications_coupons_id: null,
              usage: 0,
              status: 1,
              coupons: {
                coupons_id: item.coupons_coupons_id,
                coupon_name: item.coupon_name,
                discount_type: item.discount_type,
                discount_name: item.discount_name,
                discount_amount: item.discount_amount,
                max_discount: item.max_discount,
                coupon_start_date: item.coupon_start_date,
                coupon_start_time: item.coupon_start_time,
                coupon_end_date: item.coupon_end_date,
                coupon_end_time: item.coupon_end_time,
                limit_per_coupon: item.limit_per_coupon,
                limit_per_person: item.limit_per_person,
                limit_product: item.limit_product,
                remaining_coupons: item.remaining_coupons,
                maximum_order: item.maximum_order,
                minimum_order: item.minimum_order,
                detail: item.detail,
                status_checkbox: item.status_checkbox,
                status: item.coupons_status,
                created_at: item.coupon_created_at,
                updated_at: item.coupon_updated_at,
              },
            });
          }
        }
      }
      const coupon = select;
      if (coupon.length > 0) {
        for (const item of coupon) {
          if (item.coupons.status == 1) {
            const totalCoupon = await checkExpiration(item, body.dataProduct);
            if (totalCoupon) {
              // console.log("totalCoupon: ",totalCoupon)
              const coupons_id = totalCoupon[0].coupon.coupons_id;
              if (
                item.users_applications_coupons_id == null &&
                totalCoupon[0].is_operational == 1
              ) {
                await pool.query(
                  `INSERT INTO users_applications_coupons (users_applications_id, coupons_id) VALUES (?, ?)`,
                  [userID, coupons_id]
                );
              }
              dataCheck.push(totalCoupon);
            }
          }
        }
      }
      if (dataCheck.length > 0) {
        for (const item of dataCheck) {
          for (const i of item) {
            const checkboxID = i.coupon.status_checkbox
              .split(",")
              .map((id) => parseInt(id.trim(), 10));
            const [checkbox] = await pool.query(
              `
                              SELECT 
                                id,
                                name
                              FROM coupon_checkbox
                              WHERE id IN (?)`, [checkboxID]);
            data.push({
              basket_product_type_id: i.basket_product_type_id,
              coupon: {
                coupons_id: i.coupon.coupons_id,
                coupon_name: i.coupon.coupon_name,
                discount_type: i.coupon.discount_type,
                discount_name: i.coupon.discount_name,
                discount_amount: i.coupon.discount_amount,
                max_discount: i.coupon.max_discount,
                coupon_start_date: i.coupon.coupon_start_date,
                coupon_start_time: i.coupon.coupon_start_time,
                coupon_end_date: i.coupon.coupon_end_date,
                coupon_end_time: i.coupon.coupon_end_time,
                limit_per_coupon: i.coupon.limit_per_coupon,
                limit_per_person: i.coupon.limit_per_person,
                limit_product: i.coupon.limit_product,
                remaining_coupons: i.coupon.remaining_coupons,
                maximum_order: i.coupon.maximum_order,
                minimum_order: i.coupon.minimum_order,
                detail: i.coupon.detail,
                status_checkbox: checkbox,
                status: i.coupon.status,
                created_at: i.coupon.created_at,
                updated_at: i.coupon.updated_at,
              },
              is_operational: i.is_operational,
            });
          }
        }
      }
      //  else {
      //   data.push({ success: false, message: "ไม่มีคูปองที่ใช้งานได้" });
      // }

      if (!data || data.length == 0) {
        return res.status(200).json({ success: false, error: "No data found" ,data:[] });
      } else {
        return res
          .status(200)
          .json({ success: true, message: "Successfully", data: data });
      }
    } catch (error) {
      console.error("Error executing query:", error);
      return res.status(500).json({ error: "Internal server error : ", error });
    }
  },
  getCouponHomepage: async (req, res) => {
    try {
      // Wrap session retrieval in a promise for proper async handling
      const sessionData = await new Promise((resolve, reject) => {
        req.sessionStore.get(req.sessionID, (err, sessionData) => {
          if (err) {
            console.error("Error accessing session:", err);
            reject(new Error("Internal server error"));
          } else {
            resolve(sessionData);
          }
        });
      });

      let data = [];

      if (!sessionData) {
        // Fetch all coupons if the user is not logged in
        const [coupons] = await pool.query(`
                    SELECT * FROM homepage_coupons 
                    JOIN coupons ON homepage_coupons.coupons_id = coupons.coupons_id
                    JOIN coupon_type ON
                        coupon_type.id = coupons.discount_type
                    WHERE coupon_end_date > CURDATE() 
                    AND special_coupon = 1
                    AND status = 1
                    AND status_to_home = 1
                `);
        data = coupons.map((row) => ({ ...row, is_not_login: true }));
      } else {
        // If the user is logged in
        const userID = sessionData.profile_id;

        // Fetch user-specific coupons
        const [coponUser] = await pool.query(
          "SELECT * FROM users_applications_coupons WHERE users_applications_id = ?",
          [userID]
        );

        // SQL query for valid coupons
        // const sql = `
        //     SELECT
        //         *
        //     FROM coupons
        //     WHERE coupon_end_date > CURDATE()
        //         AND special_coupon = 0
        //         AND status = 1`;
        const sql = `
                SELECT * FROM homepage_coupons 
                JOIN coupons ON 
                    homepage_coupons.coupons_id = coupons.coupons_id
                JOIN coupon_type ON
                    coupon_type.id = coupons.discount_type
                WHERE coupon_end_date > CURDATE() 
                    AND special_coupon = 1
                    AND status = 1
                    AND status_to_home = 1`;
        const [coupon] = await pool.query(sql);
  

        // Create a Set of coupons_id from coponUser for fast lookup
        const coponUserIds = new Set(coponUser.map((item) => item.coupons_id));

        // Separate coupons based on user's history
        const matchingCoupons = coupon.filter((item) =>
          coponUserIds.has(item.coupons_id)
        );
        const mismatchingCoupons = coupon.filter(
          (item) => !coponUserIds.has(item.coupons_id)
        );

        // Helper function to format coupons
        const formatCoupon = (item, statusUse) => ({
          name: item.name,
          coupons_id: item.coupons_id,
          coupon_name: item.coupon_name,
          discount_type: item.discount_type,
          discount_amount: item.discount_amount,
          coupon_start_date: item.coupon_start_date,
          coupon_start_time: item.coupon_start_time,
          coupon_end_date: item.coupon_end_date,
          coupon_end_time: item.coupon_end_time,
          limit_per_coupon: item.limit_per_coupon,
          limit_per_person: item.limit_per_person,
          limit_product: item.limit_product,
          remaining_coupons: item.remaining_coupons,
          maximum_order: item.maximum_order,
          minimum_order: item.minimum_order,
          detail: item.detail,
          status_checkbox: item.status_checkbox,
          special_coupon: item.special_coupon,
          status: item.status,
          statusUse: statusUse,
          created_at: item.created_at,
          updated_at: item.updated_at,
        });

        // Combine and format coupon data
        data = [
          ...matchingCoupons.map((item) => formatCoupon(item, 1)),
          ...mismatchingCoupons.map((item) => formatCoupon(item, 0)),
        ];
      }

      // Sort data by coupon_start_date
      data.sort(
        (a, b) => new Date(a.coupon_start_date) - new Date(b.coupon_start_date)
      );

      // Respond based on data availability
      if (data.length === 0) {
        return res
          .status(200)
          .json({ success: false, error: "No data found", data: [] });
      } else {
        return res.status(200).json({
          success: true,
          message: "Successfully",
          data: data,
          totalData: data.length,
        });
      }
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ success: false, error: "Internal server error" });
    }
  },
  getCouponCouponpage: async (req, res) => {
    try {
      // Wrap session retrieval in a promise for proper async handling
      const sessionData = await new Promise((resolve, reject) => {
        req.sessionStore.get(req.sessionID, (err, sessionData) => {
          if (err) {
            console.error("Error accessing session:", err);
            reject(new Error("Internal server error"));
          } else {
            resolve(sessionData);
          }
        });
      });

      let data = [];

      if (!sessionData) {
        // Fetch all coupons if the user is not logged in
        const [coupons] = await pool.query(`
                    SELECT 
                        *
                    FROM coupons
                    JOIN coupon_type ON
                        coupon_type.id = coupons.discount_type
                    WHERE coupon_end_date > CURDATE() 
                        AND special_coupon = 1 
                        AND status = 1`);
        data = coupons.map((row) => ({ ...row, is_not_login: true }));


      } else {
        // If the user is logged in
        const userID = sessionData.profile_id;

        // Fetch user-specific coupons
        const [coponUser] = await pool.query(
          "SELECT * FROM users_applications_coupons WHERE users_applications_id = ?",
          [userID]
        );

        // SQL query for valid coupons
        const sql = `
                    SELECT 
                        *
                    FROM coupons
                    JOIN coupon_type ON
                        coupon_type.id = coupons.discount_type
                    WHERE coupon_end_date > CURDATE() 
                        AND special_coupon = 1
                        AND status = 1`;
        // const sql = `
        // SELECT * FROM coupons
        // WHERE coupon_end_date > CURDATE()
        //     AND status = 1`;
        const [coupon] = await pool.query(sql);

        // Create a Set of coupons_id from coponUser for fast lookup
        const coponUserIds = new Set(coponUser.map((item) => item.coupons_id));

        // Separate coupons based on user’s history
        const matchingCoupons = coupon.filter((item) =>
          coponUserIds.has(item.coupons_id)
        );
        const mismatchingCoupons = coupon.filter(
          (item) => !coponUserIds.has(item.coupons_id)
        );

        // Helper function to format coupons
        const formatCoupon = (item, statusUse) => ({
          name: item.name,
          coupons_id: item.coupons_id,
          coupon_name: item.coupon_name,
          discount_type: item.discount_type,
          discount_amount: item.discount_amount,
          coupon_start_date: item.coupon_start_date,
          coupon_start_time: item.coupon_start_time,
          coupon_end_date: item.coupon_end_date,
          coupon_end_time: item.coupon_end_time,
          limit_per_coupon: item.limit_per_coupon,
          limit_per_person: item.limit_per_person,
          limit_product: item.limit_product,
          remaining_coupons: item.remaining_coupons,
          maximum_order: item.maximum_order,
          minimum_order: item.minimum_order,
          detail: item.detail,
          status_checkbox: item.status_checkbox,
          special_coupon: item.special_coupon,
          status: item.status,
          statusUse: statusUse,
          created_at: item.created_at,
          updated_at: item.updated_at,
        });

        // Combine and format coupon data
        data = [
          ...matchingCoupons.map((item) => formatCoupon(item, 1)),
          ...mismatchingCoupons.map((item) => formatCoupon(item, 0)),
        ];
      }

      // Sort data by coupon_start_date
      data.sort(
        (a, b) => new Date(a.coupon_start_date) - new Date(b.coupon_start_date)
      );

      // Respond based on data availability
      if (data.length === 0) {
        return res
          .status(200)
          .json({ success: false, error: "No data found", data: [] });
      } else {
        return res.status(200).json({
          success: true,
          message: "Successfully",
          data: data,
          totalData: data.length,
        });
      }
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ success: false, error: "Internal server error" });
    }
  },
  useForCoupon: async (req, res) => {
    try {
      const { data, platform } = req.body;

      let datalist = []; 
      let discountFinal = 0;
      let coupons_receipt = 0;
      let coupons_receipt_vat = 0;
      let finalPrice = 0;

      let sql2 = `
            SELECT 
            basket_product.basket_product_id,
            basket_product.user_id,
            basket_product.product_id,
            products.product_params,
            products.product_name,
            products.id_api,
            products.source ,
            basket_product.date_use,
            basket_product.time,
            basket_product.day,
            basket_product.package_product_id,
            basket_product.trip_planner_id
        FROM basket_product
        LEFT JOIN products ON basket_product.product_id = products.products_id 
        WHERE basket_product.basket_product_id = ?;
    `;

      const products = data.products_list_inCart;
      const coupons_list = data.coupons_list;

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
          if (products && products.length > 0) {
            for (const item of products) {
  
              const [row3] = await pool.query(sql2, [item.basket_product_id]);

              if (row3 && row3.length > 0) {
                if (row3 && row3[0].trip_planner_id) {
                  const [trip_planner_detail] = await pool.query(
                    `
                SELECT * FROM trip_planner WHERE trip_planner_id = ?
              `,
                    [row3[0].trip_planner_id]
                  );

                  let sql2 = `
                    SELECT 
                  basket_product_package.basket_product_package_id,
                  basket_product_package.product_id,
                  products.product_params,
                  products.product_name,
                  products.id_api,
                  products.source ,
                  products.status_vat,
                  products.status_confirm ,
                  products.status ,
                  basket_product_tripplanner.from_id,
                  basket_product_tripplanner.date_use,
                  basket_product_tripplanner.time,
                  basket_product_tripplanner.day,
                  basket_product_tripplanner.package_product_id,
                  form_product.name as form_name,
                  basket_product_tripplanner.created_at,
                  basket_product_tripplanner.updated_at
              FROM basket_product_tripplanner
              INNER JOIN products ON basket_product_tripplanner.product_id = products.products_id
              INNER JOIN form_product ON basket_product_tripplanner.from_id = form_product.form_product_id
              WHERE basket_product_tripplanner.basket_product_id = ?;
            `;
                  const [row2] = await pool.query(sql2, [
                    row3[0].basket_product_id,
                  ]);
                  for (const basket_product_tripplanner of row2) {
                    const [basket_product_type_tripplanner] = await pool.query(
                      `
                      SELECT 
                      basket_product_type_tripplanner.basket_product_type_tripplanner_id,
                      basket_product_type_tripplanner.type_product_id,
                      type_product.name,
                      products_plans.name AS sub_type_name,
                      basket_product_type_tripplanner.product_plan_id,
                      products_plans.day,
                      basket_product_type_tripplanner.list_package_product_id,
                      basket_product_type_tripplanner.count,
                      basket_product_type_tripplanner.day_use,
                      basket_product_type_tripplanner.time_use,
                      basket_product_type_tripplanner.created_at,
                      basket_product_type_tripplanner.updated_at,
                      products.promotion_start_date,
                      products.promotion_end_date,
                      products.promotion_start_time,
                      products.promotion_end_time,
                      products.status_confirm ,
                      products.status ,
                      products_plans.initial_price,
                      products_plans.price,
                      products_plans.flash_sale_price,
                      sub_type_product_summary.max_age,
                      sub_type_product_summary.min_age,
                      vc_packages.name AS vacay_name
                    FROM basket_product_type_tripplanner
                    LEFT JOIN type_product ON basket_product_type_tripplanner.type_product_id = type_product.type_product_id
                    LEFT JOIN (
                     SELECT type_product_id, MAX(max_age) AS max_age, MIN(min_age) AS min_age
                     FROM sub_type_product
                     GROUP BY type_product_id
                    ) sub_type_product_summary ON basket_product_type_tripplanner.type_product_id = sub_type_product_summary.type_product_id
                    LEFT JOIN products_plans ON basket_product_type_tripplanner.product_plan_id = products_plans.products_plans_id
                    LEFT JOIN products ON products_plans.products_id = products.products_id 
                    LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                    WHERE basket_product_type_tripplanner.basket_product_tripplanner_id = ?;
                  `,
                      [basket_product_tripplanner.basket_product_tripplanner_id]
                    );

                    let planData = await Promise.all(
                      basket_product_type_tripplanner.map(async (plan) => {
                        const promotionStartDate = moment(
                          plan.promotion_start_date
                        ).format("YYYY-MM-DD");
                        const promotionStartTime = plan.promotion_start_time;

                        const promotionEndDate = moment(
                          plan.promotion_end_date
                        ).format("YYYY-MM-DD");
                        const promotionEndTime = plan.promotion_end_time;

                        if (promotionStartDate && promotionStartTime) {
                          const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                          plan.promotion_start_datetime = moment(
                            startDateTime,
                            moment.ISO_8601
                          ).format("YYYY-MM-DDTHH:mm:ss");
                        } else {
                          plan.promotion_start_datetime = null;
                        }

                        if (promotionEndDate && promotionEndTime) {
                          const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                          plan.promotion_end_datetime = moment(
                            endDateTime,
                            moment.ISO_8601
                          ).format("YYYY-MM-DDTHH:mm:ss");
                        } else {
                          plan.promotion_end_datetime = null;
                        }

                        const now = moment();
                        let diffDay = moment(new Date()).diff(
                          moment(plan.updated_at),
                          "days"
                        );
                        let isPromotionPeriod =
                          plan.promotion_start_datetime &&
                          plan.promotion_end_datetime &&
                          now.isBetween(
                            plan.promotion_start_datetime,
                            plan.promotion_end_datetime
                          );

                        if (isPromotionPeriod && plan.flash_sale_price > 0) {
                          plan.product_price = plan.flash_sale_price;
                        } else {
                          if (
                            plan.price === "0.00" ||
                            plan.price === "0" ||
                            diffDay > 7
                          ) {
                            plan.product_price = plan.initial_price;
                          } else {
                            plan.product_price = plan.price;
                          }
                        }

                        // daysSet.add(plan.day);
                        // daysSet.add(`${plan.product_id}_${plan.day}`);

                        return {
                          basket_product_type_tripplanner_id:
                            plan.basket_product_type_tripplanner_id,
                          type_product_id: plan.type_product_id,
                          name: plan.name,
                          vacay_name: plan.vacay_name,
                          sub_type_name: plan.sub_type_name,
                          max_age: plan.max_age || 0,
                          min_age: plan.min_age || 0,
                          product_plan_id: plan.product_plan_id,
                          day: plan.day,
                          count: plan.count,
                          price: plan.product_price,
                          day_use: plan.day_use,
                          from_id: item.from_id,
                          form_name: item.form_name,
                          status_vat: item.status_vat,
                          created_at: plan.created_at,
                          updated_at: plan.updated_at,
                        };
                      })
                    );
                    if (basket_product_tripplanner.source === "airalo") {
                      const [result] = await pool.query(
                        "SELECT * FROM arl_operators   WHERE id = ?",
                        [basket_product_tripplanner.id_api]
                      );
                      if (result.length > 0) {
                        basket_product_tripplanner.url_img = result[0].image;
                      } else {
                        basket_product_tripplanner.url_img = null;
                      }
                    } else {
                      const [result] = await pool.query(
                        "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                        [basket_product_tripplanner.product_id]
                      );
                      if (result.length > 0) {
                        basket_product_tripplanner.url_img = result[0].url_img;
                      } else {
                        const [result_none_status_home] = await pool.query(
                          "SELECT * FROM product_cover_img WHERE products_id = ?",
                          [basket_product_tripplanner.product_id]
                        );
                        if (
                          result_none_status_home &&
                          result_none_status_home.length > 0
                        ) {
                          basket_product_tripplanner.url_img =
                            result_none_status_home[0].url_img;
                        } else {
                          basket_product_tripplanner.url_img = null;
                        }
                      }
                    }
                    basket_product_tripplanner.basket_product_type_tripplanner =
                      planData;
                  }

                  datalist.push({
                    basket_product_id: row3[0].basket_product_id,
                    user_id: row3[0].user_id,
                    product_id: row3[0].product_id,
                    product_params: row3[0].product_params,
                    product_name: row3[0].product_name,
                    id_api: row3[0].id_api,
                    vacay_name: row3[0].vacay_name,
                    from_id: row3[0].from_id,
                    form_name: row3[0].form_name,
                    day: row3[0].day,
                    date_use: row3[0].date_use,
                    time: row3[0].time,
                    status_check_can_be_booking:
                      row3[0].status_check_can_be_booking,
                    package_product_id: row3[0].package_product_id,
                    trip_planner_id: row3[0].trip_planner_id,
                    trip_planner_detail: trip_planner_detail,
                    created_at: row3[0].created_at,
                    updated_at: row3[0].updated_at,
                    url_img: row3[0].url_img,
                    source: row3[0].source,
                    status_vat: item.status_vat,
                    status_confirm: row3[0].status_confirm,
                    status: row3[0].status,
                    basket_product_tripplanner: row2,
                  });
                } else if (row3 && row3[0].package_product_id) {
                  // package_product
                  const [package_detail] = await pool.query(
                    `SELECT package_product_id,
               name,package_product_params,final_discount  FROM package_product WHERE package_product_id = ? 
                  AND status = 1 AND status_confirm = 1`,
                    [row3[0].package_product_id]
                  );
                  let sql_products_package = `
                  SELECT 
                  basket_product_package.basket_product_package_id,
                  basket_product_package.product_id,
                  products.product_params,
                  products.product_name,
                  products.id_api,
                  products.source ,
                  products.status_vat,
                  products.status_confirm ,
                  products.status ,
                  basket_product_package.form_id ,
                  basket_product_package.date_use,
                  basket_product_package.time,
                  basket_product_package.day,
                  basket_product_package.package_product_id,
                  basket_product_package.created_at,
                  basket_product_package.updated_at
              FROM basket_product_package
              INNER JOIN products ON basket_product_package.product_id = products.products_id
              INNER JOIN form_product ON basket_product_package.form_id = form_product.form_product_id
              WHERE basket_product_package.basket_product_id = ?;
                  `;

                  const [row_products_package] = await pool.query(
                    sql_products_package,
                    [row3[0].basket_product_id]
                  );
                  if (package_detail.length === 0) {
                    await deleteBasketForPackage(row3[0].basket_product_id);
                    isChanged = true;
                    continue;
                  }
                  if (row_products_package && row_products_package.length > 0) {
                    for (const basket_product_package of row_products_package) {
                      const [searchForm] = await pool.query(
                        `SELECT  
                        form_product_id,
                        form_product.name as form_name,
                        form_product.type1,
                        form_product.type2,
                        form_product.type3,
                        form_product.type4,
                        form_product.type5,
                        form_product.type6,
                        form_product. type7,
                        form_product.type8 FROM form_product WHERE  form_product_id = ? `,
                        [basket_product_package.form_id]
                      );
                      const [basket_product_type_package] = await pool.query(
                        `
                        SELECT 
                        basket_product_type_package.basket_product_type_package_id,
                        basket_product_type_package.type_product_id,
                        type_product.name,
                        products_plans.name AS sub_type_name,
                        basket_product_type_package.product_plan_id,
                        products_plans.day,
                        basket_product_type_package.count,
                        basket_product_type_package.day_use,
                        basket_product_type_package.time_use,
                        basket_product_type_package.created_at,
                        basket_product_type_package.updated_at,
                        products.promotion_start_date,
                        products.promotion_end_date,
                        products.promotion_start_time,
                        products.promotion_end_time,
                        products.status_confirm ,
                        products.status ,
                        products_plans.initial_price,
                        products_plans.price,
                        products_plans.flash_sale_price,
                        sub_type_product_summary.max_age,
                        sub_type_product_summary.min_age,
                        vc_packages.name AS vacay_name
                      FROM basket_product_type_package
                      LEFT JOIN type_product ON basket_product_type_package.type_product_id = type_product.type_product_id
                      LEFT JOIN (
                      SELECT type_product_id, MAX(max_age) AS max_age, MIN(min_age) AS min_age
                      FROM sub_type_product
                      GROUP BY type_product_id
                      ) sub_type_product_summary ON basket_product_type_package.type_product_id = sub_type_product_summary.type_product_id
                      LEFT JOIN products_plans ON basket_product_type_package.product_plan_id = products_plans.products_plans_id
                      LEFT JOIN products ON products_plans.products_id = products.products_id 
                      LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                      WHERE basket_product_type_package.basket_product_package_id = ?;
                    `,
                        [basket_product_package.basket_product_package_id]
                      );
                      if (
                        basket_product_type_package &&
                        basket_product_type_package.length > 0
                      ) {
                        let planData = await Promise.all(
                          basket_product_type_package.map(async (plan) => {
                            const [list_products_to_package] = await pool.query(
                              `SELECT * FROM package_product_list 
                        WHERE package_product_id = ? AND 
                          products_id = ? AND products_plans_id = ?`,
                              [
                                row3[0].package_product_id,
                                basket_product_package.product_id,
                                plan.product_plan_id,
                              ]
                            );

                            // daysSet.add(plan.day);
                            daysSet.add(`${plan.product_id}_${plan.day}`);
                            if (
                              list_products_to_package &&
                              list_products_to_package.length > 0
                            ) {
                              return {
                                basket_product_type_package_id:
                                  plan.basket_product_type_package_id,
                                type_product_id: plan.type_product_id,
                                name: plan.name,
                                vacay_name: plan.vacay_name,
                                sub_type_name: plan.sub_type_name,
                                max_age: plan.max_age || 0,
                                min_age: plan.min_age || 0,
                                product_plan_id: plan.product_plan_id,
                                day: plan.day,
                                count: plan.count,
                                price:
                                  list_products_to_package[0].initial_price,
                                discount:
                                  list_products_to_package[0].discount > 0
                                    ? list_products_to_package[0].discount
                                    : list_products_to_package[0].discount_baht,
                                day_use: plan.day_use,
                                form_id: row3[0].form_id,
                                form_name: row3[0].form_name,
                                status_vat: row3[0].status_vat,
                                created_at: plan.created_at,
                                updated_at: plan.updated_at,
                              };
                            } else {
                              await deleteBasketForPackage(
                                row3[0].basket_product_id
                              );
                              isChanged = true;
                            }
                          })
                        );
                        if (basket_product_package.source === "airalo") {
                          const [result] = await pool.query(
                            "SELECT * FROM arl_operators   WHERE id = ?",
                            [basket_product_package.id_api]
                          );

                          if (result.length > 0) {
                            basket_product_package.url_img = result[0].image;
                          } else {
                            basket_product_package.url_img = null;
                          }
                        } else {
                          const [result] = await pool.query(
                            "SELECT * FROM product_cover_img   WHERE products_id = ? AND status_home = 1",
                            [basket_product_package.product_id]
                          );

                          if (result.length > 0) {
                            basket_product_package.url_img = result[0].url_img;
                          } else {
                            basket_product_package.url_img = null;
                          }
                        }
                        basket_product_package.basket_product_type_package =
                          planData;
                        basket_product_package.form_name =
                          searchForm[0].form_name;
                        basket_product_package.form_product_id =
                          searchForm[0].form_product_id;
                        basket_product_package.productForm = searchForm[0];
                      } else {
                        await deleteBasketForPackage(row3[0].basket_product_id);
                        isChanged = true;
                        continue;
                      }
                    }
                  } else {
                    await deleteBasketForPackage(row3[0].basket_product_id);
                    isChanged = true;
                    continue;
                  }

                  datalist.push({
                    basket_product_id: row3[0].basket_product_id,
                    user_id: row3[0].user_id,
                    product_id: row3[0].product_id,
                    product_params: row3[0].product_params,
                    product_name: row3[0].product_name,
                    id_api: row3[0].id_api,
                    vacay_name: row3[0].vacay_name,
                    from_id: row3[0].from_id,
                    form_name: row3[0].form_name,
                    day: row3[0].day,
                    date_use: row3[0].date_use,
                    time: row3[0].time,
                    status_check_can_be_booking:
                      row3[0].status_check_can_be_booking,
                    package_product_id: row3[0].package_product_id,
                    // trip_planner_id: row3[0].trip_planner_id,
                    package_detail: package_detail,
                    created_at: row3[0].created_at,
                    updated_at: row3[0].updated_at,
                    url_img: row3[0].url_img,
                    source: row3[0].source,
                    status_vat: row3[0].status_vat,
                    status_confirm: row3[0].status_confirm,
                    status: row3[0].status,
                    basket_product_package: row_products_package,
                  });

                  // res.status(200).json({massage:"success",value:row_products_package })
                } else {
                  let sql3 = ``;
                  let sqlForComboList = `SELECT * FROM products_group_combo_list WHERE  products_id = ? `;
                  const [searchForCombolist] = await pool.query(
                    sqlForComboList,
                    [row3[0].product_id]
                  );
                  if (searchForCombolist && searchForCombolist.length > 0) {
                    const sqlForCombo = `SELECT products_id,status_confirm,status FROM products WHERE products_id = ? `;

                    const [searchForCombo] = await pool.query(sqlForCombo, [
                      searchForCombolist[0].list_products_id,
                    ]);
                    if (searchForCombo && searchForCombo.length > 0) {
                      if (
                        searchForCombo[0].status === 1 &&
                        searchForCombo[0].status_confirm === 1
                      ) {
                        if (row3[0].source === "customize") {
                          sql3 = `
                        SELECT 
                          basket_product_type.basket_product_type_id,
                          basket_product_type.type_product_id,
                          products_plans.name AS sub_type_name,
                          basket_product_type.product_plan_id,
                          products_plans.day,
                          basket_product_type.list_package_product_id,
                          basket_product_type.count,
                          basket_product_type.day_use,
                          basket_product_type.time_use,
                          products.status_confirm ,
                          products.status ,
                          products_plans.initial_price,
                          products_plans.price,
                          products_plans.flash_sale_price,
                        FROM basket_product_type
                        INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                        INNER JOIN products ON products_plans.products_id = products.products_id 
                        LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                        WHERE basket_product_type.basket_product_id = ?;
                      `;
                        } else {
                          sql3 = `
                        SELECT 
                          basket_product_type.basket_product_type_id,
                          basket_product_type.type_product_id,
                          type_product.name,
                          products_plans.name AS sub_type_name,
                          basket_product_type.product_plan_id,
                          products_plans.day,
                          basket_product_type.list_package_product_id,
                          basket_product_type.count,
                          basket_product_type.day_use,
                          basket_product_type.time_use,
                          basket_product_type.created_at,
                          basket_product_type.updated_at,
                          products.promotion_start_date,
                          products.promotion_end_date,
                          products.promotion_start_time,
                          products.status_confirm ,
                          products.status ,
                          products.promotion_end_time,
                          products_plans.initial_price,
                          products_plans.price,
                          products_plans.flash_sale_price,
                          sub_type_product_summary.max_age,
                          sub_type_product_summary.min_age,
                          vc_packages.name AS vacay_name
                        FROM basket_product_type
                        INNER JOIN type_product ON basket_product_type.type_product_id = type_product.type_product_id
                        INNER JOIN sub_type_product ON basket_product_type.type_product_id = sub_type_product.type_product_id
                        INNER JOIN (
                        SELECT type_product_id, MAX(max_age) AS max_age, MIN(min_age) AS min_age
                        FROM sub_type_product
                        GROUP BY type_product_id
                        ) sub_type_product_summary ON basket_product_type.type_product_id = sub_type_product_summary.type_product_id
                        INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                        INNER JOIN products ON products_plans.products_id = products.products_id 
                        LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                        WHERE basket_product_type.basket_product_id = ?;
                      `;
                        }
                        const [row4] = await pool.query(sql3, [
                          row3[0].basket_product_id,
                        ]);
                        let dataItem = await Promise.all(
                          row4.map(async (plan) => {
                            const promotionStartDate = moment(
                              plan.promotion_start_date
                            ).format("YYYY-MM-DD");
                            const promotionStartTime =
                              plan.promotion_start_time;

                            const promotionEndDate = moment(
                              plan.promotion_end_date
                            ).format("YYYY-MM-DD");
                            const promotionEndTime = plan.promotion_end_time;

                            if (promotionStartDate && promotionStartTime) {
                              const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                              plan.promotion_start_datetime = moment(
                                startDateTime,
                                moment.ISO_8601
                              ).format("YYYY-MM-DDTHH:mm:ss");
                            } else {
                              plan.promotion_start_datetime = null;
                            }

                            if (promotionEndDate && promotionEndTime) {
                              const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                              plan.promotion_end_datetime = moment(
                                endDateTime,
                                moment.ISO_8601
                              ).format("YYYY-MM-DDTHH:mm:ss");
                            } else {
                              plan.promotion_end_datetime = null;
                            }

                            const now = moment();
                            let diffDay = moment(new Date()).diff(
                              moment(plan.updated_at),
                              "days"
                            );
                            let isPromotionPeriod =
                              plan.promotion_start_datetime &&
                              plan.promotion_end_datetime &&
                              now.isBetween(
                                plan.promotion_start_datetime,
                                plan.promotion_end_datetime
                              );

                            if (
                              isPromotionPeriod &&
                              plan.flash_sale_price > 0
                            ) {
                              plan.product_price = plan.flash_sale_price;
                            } else {
                              if (
                                plan.price === "0.00" ||
                                plan.price === "0" ||
                                diffDay > 7
                              ) {   
                                plan.product_price = plan.initial_price;
                              } else {
                                plan.product_price = plan.price;
                              }
                            }

                            // daysSet.add(plan.day);

                            return {
                              basket_product_type_id:
                                plan.basket_product_type_id,
                              type_product_id: plan.type_product_id,
                              name: plan.name,
                              sub_type_name: plan.sub_type_name,
                              max_age: plan.max_age || 0,
                              min_age: plan.min_age || 0,
                              product_plan_id: plan.product_plan_id,
                              day: plan.day,
                              list_package_product_id:
                                plan.list_package_product_id,
                              count: plan.count,
                              price: plan.product_price,
                              product_id: plan.product_id,
                              user_id: plan.user_id,
                              // day_use: plan.day_use,
                              // time_use: plan.time_use,
                              from_id: plan.from_id,
                              form_name: plan.form_name,
                              status_vat: plan.status_vat,
                              created_at: plan.created_at,
                              updated_at: plan.updated_at,
                            };
                          })
                        );
                       
                        datalist.push({
                          basket_product_id: item.basket_product_id,
                          user_id: row3[0].user_id,
                          product_id: row3[0].product_id,
                          product_params: row3[0].product_params,
                          product_name: row3[0].product_name,
                          day_use: row3[0].date_use,
                          time_use: row3[0].time,
                          day: row3[0].day,
                          id_api: row3[0].id_api,
                          from_id: row3[0].from_id,
                          form_name: row3[0].form_name,
                          productForm: {
                            type1: row3[0].type1,
                            type2: row3[0].type2,
                            type3: row3[0].type3,
                            type4: row3[0].type4,
                            type5: row3[0].type5,
                            type6: row3[0].type6,
                            type7: row3[0].type7,
                            type8: row3[0].type8,
                          },
                          status_check_can_be_booking:
                            row3[0].status_check_can_be_booking,
                          package_product_id: row3[0].package_product_id,
                          trip_planner_id: row3[0].trip_planner_id,
                          created_at: row3[0].created_at,
                          updated_at: row3[0].updated_at,

                          status_vat: row3[0].status_vat,
                          status_confirm: row3[0].status_confirm,
                          status: row3[0].status,
                          source: row3[0].source,
                          basket_product_type: dataItem,
                        });
                      } else {
                        //   await deleteBasketProduct(item.basket_product_id);
                        isChanged = true;
                        continue;
                      }
                    } else {
                      // await deleteBasketProduct(item.basket_product_id);
                      isChanged = true;
                      continue;
                    }
                  } else {
                    if (row3[0].source === "customize") {
                      sql3 = `
                    SELECT 
                      basket_product_type.basket_product_type_id,
                      basket_product_type.type_product_id,
                      products_plans.name AS sub_type_name,
                      basket_product_type.product_plan_id,
                      products_plans.day,
                      basket_product_type.list_package_product_id,
                      basket_product_type.count,
                      basket_product_type.day_use,
                      basket_product_type.time_use,
                      basket_product_type.created_at,
                      basket_product_type.updated_at,
                      products.promotion_start_date,
                      products.promotion_end_date,
                      products.promotion_start_time,
                      products.status_confirm ,
                      products.status ,
                      products.promotion_end_time,
                      products_plans.initial_price,
                      products_plans.price,
                      products_plans.flash_sale_price,
                      vc_packages.name AS vacay_name
                    FROM basket_product_type
                    INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                    INNER JOIN products ON products_plans.products_id = products.products_id 
                    LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                    WHERE basket_product_type.basket_product_id = ?;
                  `;
                    } else {
                      sql3 = `
                    SELECT 
                      basket_product_type.basket_product_type_id,
                      basket_product_type.type_product_id,
                      type_product.name,
                      products_plans.name AS sub_type_name,
                      basket_product_type.product_plan_id,
                      products_plans.day,
                      basket_product_type.list_package_product_id,
                      basket_product_type.count,
                      basket_product_type.day_use,
                      basket_product_type.time_use,
                      basket_product_type.created_at,
                      basket_product_type.updated_at,
                      products.promotion_start_date,
                      products.promotion_end_date,
                      products.promotion_start_time,
                      products.status_confirm ,
                      products.status ,
                      products.promotion_end_time,
                      products_plans.initial_price,
                      products_plans.price,
                      products_plans.flash_sale_price,
                      vc_packages.name AS vacay_name
                    FROM basket_product_type
                    INNER JOIN type_product ON basket_product_type.type_product_id = type_product.type_product_id
                    INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                    INNER JOIN products ON products_plans.products_id = products.products_id 
                    LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                    WHERE basket_product_type.basket_product_id = ?;
                  `;
                    }
                    const [row4] = await pool.query(sql3, [
                      row3[0].basket_product_id,
                    ]);
                    let dataItem = await Promise.all(
                      row4.map(async (plan) => {
                        const promotionStartDate = moment(
                          plan.promotion_start_date
                        ).format("YYYY-MM-DD");
                        const promotionStartTime = plan.promotion_start_time;

                        const promotionEndDate = moment(
                          plan.promotion_end_date
                        ).format("YYYY-MM-DD");
                        const promotionEndTime = plan.promotion_end_time;

                        if (promotionStartDate && promotionStartTime) {
                          const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                          plan.promotion_start_datetime = moment(
                            startDateTime,
                            moment.ISO_8601
                          ).format("YYYY-MM-DDTHH:mm:ss");
                        } else {
                          plan.promotion_start_datetime = null;
                        }

                        if (promotionEndDate && promotionEndTime) {
                          const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                          plan.promotion_end_datetime = moment(
                            endDateTime,
                            moment.ISO_8601
                          ).format("YYYY-MM-DDTHH:mm:ss");
                        } else {
                          plan.promotion_end_datetime = null;
                        }

                        const now = moment();
                        let diffDay = moment(new Date()).diff(
                          moment(plan.updated_at),
                          "days"
                        );
                        let isPromotionPeriod =
                          plan.promotion_start_datetime &&
                          plan.promotion_end_datetime &&
                          now.isBetween(
                            plan.promotion_start_datetime,
                            plan.promotion_end_datetime
                          );

                        if (isPromotionPeriod && plan.flash_sale_price > 0) {
                          plan.product_price = plan.flash_sale_price;
                        } else {
                          if (
                            plan.price === "0.00" ||
                            plan.price === "0" ||
                            diffDay > 7
                          ) {
                            plan.product_price = plan.initial_price;
                          } else {
                            plan.product_price = plan.price;
                          }
                        }

                        // daysSet.add(plan.day);
                        finalPrice +=
                          parseFloat(plan.product_price) *
                          parseInt(plan.count).toFixed(2);

                        return {
                          basket_product_type_id: plan.basket_product_type_id,
                          type_product_id: plan.type_product_id,
                          name: plan.name,
                          sub_type_name: plan.sub_type_name,
                          product_plan_id: plan.product_plan_id,
                          day: plan.day,
                          list_package_product_id: plan.list_package_product_id,
                          count: plan.count,
                          price: plan.product_price,
                          product_id: plan.product_id,
                          user_id: plan.user_id,
                          // day_use: plan.day_use,
                          // time_use: plan.time_use,
                          from_id: plan.from_id,
                          form_name: plan.form_name,
                          status_vat: plan.status_vat,
                          created_at: plan.created_at,
                          updated_at: plan.updated_at,
                        };
                      })
                    );
                    datalist.push({
                      basket_product_id: item.basket_product_id,
                      user_id: row3[0].user_id,
                      product_id: row3[0].product_id,
                      product_params: row3[0].product_params,
                      product_name: row3[0].product_name,
                      day_use: row3[0].date_use,
                      time_use: row3[0].time,
                      day: row3[0].day,
                      id_api: row3[0].id_api,
                      trip_planner_id: row3[0].trip_planner_id,
                      source: row3[0].source,
                      basket_product_type: dataItem,
                    });
                  }
                }
                // daysSet.add(`${row3[0].basket_product_id}`);
              } else {
                datalist = row3;
              }
            }
          }
          if (coupons_list && coupons_list.length > 0) {

            const priority = {
              1: 3, // ลดรายสินค้า (บาท)
              2: 4, // ลดรายสินค้า (เปอร์เซ็นต์)
              3: 6, // ลดตามใบ/จำนวน (บาท)
              4: 7, // ลดตามใบ/จำนวน (เปอร์เซ็นต์)
              5: 2, // ลดท้ายบิล (บาท)
              6: 1, // ลดท้ายบิล (เปอร์เซ็นต์)
            };

            let discountFinal = 0;
            const couponsDetails = [];

            for (const item2 of coupons_list) {
              // ค้นหาข้อมูลคูปองจากฐานข้อมูล
              const sqlForCoupons = `SELECT * FROM coupons WHERE coupons_id = ? AND status = 1`;
              const [rowForCoupons] = await pool.query(sqlForCoupons, [
                item2.coupons_id,
              ]);

              if (!rowForCoupons || rowForCoupons.length === 0) {
                console.warn("Coupon not found or inactive:", item2.coupons_id);
                continue;
              }

              const coupon = rowForCoupons[0];
              // เพิ่มคูปองที่พบลงใน array
              couponsDetails.push(coupon);
            }

            // // เรียงลำดับคูปองตาม priority ที่กำหนด
            // couponsDetails.sort(
            //   (a, b) => priority[a.discount_type] - priority[b.discount_type]
            // );


            for (const item2 of couponsDetails) {
              let listForCouponsGroup = [];
              let listForCouponsGroupNo = [];
              let listForCategoryCoupons= [];
              let listForCategoryCouponsNo= [];
              const sqlForCoupons = `SELECT * FROM coupons WHERE coupons_id = ? AND status = 1`;
              const [rowForCoupons] = await pool.query(sqlForCoupons, [
                item2.coupons_id,
              ]);

              if (!rowForCoupons || rowForCoupons.length === 0) {
                console.warn("Coupon not found or inactive:", item2.coupons_id);
                continue;
              }

              const coupon = rowForCoupons[0];

                        let sql = `
                        SELECT 
                            coupons_group_product_id,
                            coupons_id,
                            main_categories_id
                        FROM coupons_group_product
                        WHERE coupons_id = ?`;
                const [GroupCoupon] = await pool.query(sql, [item2.coupons_id]);
                let sql2 = `
                        SELECT 
                            coupons_group_product_no_id,
                            coupons_id,
                            main_categories_id
                        FROM coupons_group_product_no
                        WHERE coupons_id = ?`;
                const [GroupCouponNo] = await pool.query(sql2, [item2.coupons_id]);
              // coupons_group_product coupons_group_product_no

              const sqlForCouponsGroup = `SELECT * FROM coupons_products WHERE coupons_id = ? `;
              const sqlForCouponsGroupNo = `SELECT * FROM coupons_products_no WHERE coupons_id = ? `;
              const [rowForCouponsGroup] = await pool.query(
                sqlForCouponsGroup,
                [item2.coupons_id]
              );
              const [rowForCouponsGroupNo] = await pool.query(
                sqlForCouponsGroupNo,
                [item2.coupons_id]
              );
              if(GroupCoupon && GroupCoupon.length > 0){   

                let sql2 = `
                SELECT 
                    main_categories.main_categories_id,
                    main_categories.name,
                    main_categories.discount
                FROM main_categories
                WHERE main_categories_id = ?`;
                
                for(itemGroup of GroupCoupon){
                  const [rowListProductCategory] = await pool.query(sql2, [
                    itemGroup.main_categories_id,
                  ]);
              
                  if (rowListProductCategory && rowListProductCategory.length > 0) {
                    listForCategoryCoupons.push(rowListProductCategory[0]);
                  }
                }
              } 
              if(GroupCouponNo && GroupCouponNo.length > 0){   

                let sql2 = `
                SELECT 
                    main_categories.main_categories_id,
                    main_categories.name,
                    main_categories.discount
                FROM main_categories
                WHERE main_categories_id = ?`;

                for(itemGroupNo of GroupCouponNo){
                  const [rowListProductCategory] = await pool.query(sql2, [
                    itemGroupNo.main_categories_id,
                  ]);
                  if (rowListProductCategory && rowListProductCategory.length > 0) {
                    listForCategoryCouponsNo.push(rowListProductCategory[0]);
                  }
                }
              }
              if (rowForCouponsGroup && rowForCouponsGroup.length > 0) {
                for (itemCouponsGroup of rowForCouponsGroup) {

                  const sqlListProduct = `SELECT list_products_id,
                    products_id,products_plans_id,name_product,code_products,
                    code_products_plans FROM list_products
                     WHERE list_products_id = ? AND status = 1`;
                  const [rowListProduct] = await pool.query(sqlListProduct, [
                    itemCouponsGroup.list_products_id,
                  ]);
                  if (rowListProduct && rowListProduct.length > 0) {
                    listForCouponsGroup.push(rowListProduct[0]);
                  } else {
                    console.warn(
                      "List product not found or inactive:",
                      itemCouponsGroup.list_products_id
                    );
                  }
                }
              } 
              if (rowForCouponsGroupNo && rowForCouponsGroupNo.length > 0) {
                for (itemGroupNo of rowForCouponsGroupNo) {
                  const sqlListProduct = `SELECT list_products_id,
                    products_id,products_plans_id,name_product,code_products,
                    code_products_plans FROM list_products
                     WHERE list_products_id = ? AND status = 1`;
                  const [rowListProduct] = await pool.query(sqlListProduct, [
                    itemGroupNo.list_products_id,
                  ]);
                  if (rowListProduct && rowListProduct.length > 0) {
                    listForCouponsGroupNo.push(rowListProduct[0]);
                  } else {
                    console.warn(
                      "List product not found or inactive:",
                      itemGroupNo.list_products_id
                    );
                  }
                }
              }

              let resulFilterProduct = filterForBaseketProductType(datalist);

              if (listForCategoryCouponsNo && listForCategoryCouponsNo.length > 0){ 
               if (listForCouponsGroupNo && listForCouponsGroupNo.length > 0) {
                resulFilterProduct = resulFilterProduct.filter((item) => {
                  return !listForCouponsGroupNo.some(
                    (groupItem) =>
                      groupItem.products_id === item.product_id &&
                      groupItem.products_plans_id === item.product_plan_id
                  );
                });
              } else {
             
                 const sqlForProdctsCategory = `SELECT * FROM products_main_categories WHERE main_categories_id = ?`;
            
                    for(itemCategoryNo of listForCategoryCouponsNo){
                        const [rowForProdctsCategoryNo] = await pool.query(sqlForProdctsCategory, [
                          itemCategoryNo.main_categories_id
                        ]);
                        if(rowForProdctsCategoryNo && rowForProdctsCategoryNo.length > 0){
                        resulFilterProduct = resulFilterProduct.filter((item) => {
                            return !rowForProdctsCategoryNo.some((itemProdctsCategoryNo) => {
                            return itemProdctsCategoryNo.products_id === item.product_id
                            });
                        });
                        }
                }
              
              }  
              } else {
                if (listForCouponsGroupNo && listForCouponsGroupNo.length > 0) {
                    resulFilterProduct = resulFilterProduct.filter((item) => {
                      return !listForCouponsGroupNo.some(
                        (groupItem) =>
                          groupItem.products_id === item.product_id &&
                          groupItem.products_plans_id === item.product_plan_id
                      );
                    });
                  }  
              }
          
            if(listForCategoryCoupons && listForCategoryCoupons.length > 0){  
              if (listForCouponsGroup && listForCouponsGroup.length > 0) {
                resulFilterProduct = resulFilterProduct.filter((item) => {
      
                  return listForCouponsGroup.some(
                    (groupItem) =>{

                      if(groupItem.products_plans_id === 0){
                        return groupItem.products_id === item.product_id 
                      }else{
                        return groupItem.products_id === item.product_id &&
                        groupItem.products_plans_id === item.product_plan_id
                      }
                    }

                  );
                });
              } else {
                const sqlForProdctsCategory = `SELECT * FROM products_main_categories WHERE main_categories_id = ?`;
                for(itemCategory of listForCategoryCoupons){
                
                  const [rowForProdctsCategory] = await pool.query(sqlForProdctsCategory, [
                    itemCategory.main_categories_id
                  ]);
                  
                  if(rowForProdctsCategory && rowForProdctsCategory.length > 0){
                    resulFilterProduct = resulFilterProduct.filter((item) => {
                      return rowForProdctsCategory.some((itemProdctsCategory) => {
                        return itemProdctsCategory.products_id === item.product_id
                      });
                    });
                  }
                }
              } 
            } else {
                if (listForCouponsGroup && listForCouponsGroup.length > 0) {
                    resulFilterProduct = resulFilterProduct.filter((item) => {
          
                      return listForCouponsGroup.some(
                        (groupItem) =>{
    
                          if(groupItem.products_plans_id === 0){
                            return groupItem.products_id === item.product_id 
                          }else{
                            return groupItem.products_id === item.product_id &&
                            groupItem.products_plans_id === item.product_plan_id
                          }
                        }
    
                      );
                    });
                }
            }

              switch (coupon.discount_type) {
                case 1: //ลดเป็นเปอร์เซ็นต์
                  let caluculateDiscount =
                    (finalPrice * coupon.discount_amount) / 100;

                  if (
                    coupon.max_discount &&
                    caluculateDiscount > coupon.max_discount
                  ) {
                    discountFinal += coupon.max_discount;

                    coupons_receipt += coupon.max_discount;
                  } else {
                    discountFinal += caluculateDiscount;
                    coupons_receipt += caluculateDiscount;
                  }
                  break;
                case 2: //ลดเป็นบาท
                  discountFinal += coupon.discount_amount;
                  coupons_receipt += coupon.discount_amount;
                  break;
                case 3: // ส่วนลดสินค้าต่อหน่วย(บาท)
                  //  let resulNomal =  filterForBaseketProductType(datalist)
                  for (itemdatalst of resulFilterProduct) {
                    if(itemdatalst.count > 0 && itemdatalst.price > 0 ){
                      discountFinal += coupon.discount_amount ;
                      if (
                        itemdatalst.source === "airalo" ||
                        itemdatalst.source === "vacay"
                      ) {
                        coupons_receipt_vat += coupon.discount_amount;
                      } else {
                        coupons_receipt += coupon.discount_amount;
                      }
                    }

                  }
                  break;
                case 4: // ส่วนลดสินค้าต่อหน่วย(เปอร์เซ็น)
                  for (itemdatalst of resulFilterProduct) {
                    let discountAmount = (itemdatalst.price * coupon.discount_amount) / 100;

                    if (itemdatalst.price > 0 && itemdatalst.count > 0) {
                      if (discountAmount > coupon.max_discount && coupon.max_discount > 0) {
                        discountFinal += coupon.max_discount * itemdatalst.count;
                        if (
                          itemdatalst.source === "airalo" ||
                          itemdatalst.source === "vacay"
                        ) {
                          coupons_receipt_vat += coupon.max_discount * itemdatalst.count;
                        } else {
                          coupons_receipt += coupon.max_discount * itemdatalst.count;
                        }
                      } else {
                        discountFinal += discountAmount * itemdatalst.count;
                        if (
                          itemdatalst.source === "airalo" ||
                          itemdatalst.source === "vacay"
                        ) {
                          coupons_receipt_vat += discountAmount * itemdatalst.count;
                        } else {
                          coupons_receipt += discountAmount * itemdatalst.count;
                        }
                      }
                    }
                  }
                  break;
                case 7: // ลดตามใบ/จำนวน (เปอร์เซ็นต์)
                  for (itemdatalst of resulFilterProduct) {
                    let discountAmount = (itemdatalst.price * coupon.discount_amount) / 100;

                    if (itemdatalst.price > 0 && itemdatalst.count > 0) {
                      if (discountAmount > coupon.max_discount && coupon.max_discount > 0) {
                        discountFinal += coupon.max_discount * itemdatalst.count;
                        if (
                          itemdatalst.source === "airalo" ||
                          itemdatalst.source === "vacay"
                        ) {
                          coupons_receipt_vat += coupon.max_discount * itemdatalst.count;
                        } else {
                          coupons_receipt += coupon.max_discount * itemdatalst.count;
                        }
                      } else {
                        discountFinal += discountAmount * itemdatalst.count;
                        if (
                          itemdatalst.source === "airalo" ||
                          itemdatalst.source === "vacay"
                        ) {
                          coupons_receipt_vat += discountAmount * itemdatalst.count;
                        } else {
                          coupons_receipt += discountAmount * itemdatalst.count;
                        }
                        // coupons_receipt += (itemdatalst.price * itemdatalst.count) ;
                        // coupons_receipt_vat += (itemdatalst.price * itemdatalst.count) * (itemdatalst.status_vat === 1 ? 1.07 : 1);
                      }
                    }
                  }
                  break;
                case 6: // ลดตามใบ/จำนวน (บาท)
                  for (itemdatalst of resulFilterProduct) {
                 
                    let discountCalculate = coupon.discount_amount * itemdatalst.count;
                  
                    if (itemdatalst.price > 0 && itemdatalst.count > 0) {
                      
                      if (discountCalculate > coupon.max_discount && coupon.max_discount > 0) {

                        discountFinal += coupon.max_discount;
                        if (
                          itemdatalst.source === "airalo" ||
                          itemdatalst.source === "vacay"
                        ) {
                          coupons_receipt_vat += coupon.max_discount;
                        } else {
                          coupons_receipt += coupon.max_discount;
                        }
                      } else {
                  
                        discountFinal += discountCalculate;
                        if (
                          itemdatalst.source === "airalo" ||
                          itemdatalst.source === "vacay"
                        ) {
                          coupons_receipt_vat += discountCalculate;
                        } else {
                          coupons_receipt += discountCalculate;

                        }
                      }
          
                    }
                  }
                  break;
                default:
                  console.warn("Unknown discount_type:", coupon.discount_type);
              }
            }
            const couponIdsArray =
              coupons_list && coupons_list.map((coupon) => coupon.coupons_id);
            const couponIdsString = couponIdsArray.join(",");
            res.status(200).json({
              success: true,
              coupons_id: couponIdsString ? couponIdsString : null,
              userID: userID,
              discountFinal: discountFinal.toFixed(2),
              coupons_receip: coupons_receipt.toFixed(2),
              coupons_receip_vat: coupons_receipt_vat.toFixed(2),
              // , "data": datalist
            });
          } else {
            res.status(200).json({
              success: true,
              coupons_id: null,
              userID: userID,
              discountFinal: "0",
              coupons_receip: "0",
              coupons_receip_vat: "0",
            });
          }
        });
      } else if(platform === "mobile") {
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
        let decoded ;
        try {
          decoded = jwt.verify(token_key, process.env.SECRETKEY);
        } catch (err) {
          return res.status(400).json({
            error: "Token has expired or is invalid. Please try again.",
          });
        } 

        const userID = decoded.profile_id;
        if (products && products.length > 0) {
          for (const item of products) {

            const [row3] = await pool.query(sql2, [item.basket_product_id]);

            if (row3 && row3.length > 0) {
              if (row3 && row3[0].trip_planner_id) {
                const [trip_planner_detail] = await pool.query(
                  `
              SELECT * FROM trip_planner WHERE trip_planner_id = ?
            `,
                  [row3[0].trip_planner_id]
                );

                let sql2 = `
                  SELECT 
                basket_product_package.basket_product_package_id,
                basket_product_package.product_id,
                products.product_params,
                products.product_name,
                products.id_api,
                products.source ,
                products.status_vat,
                products.status_confirm ,
                products.status ,
                basket_product_tripplanner.from_id,
                basket_product_tripplanner.date_use,
                basket_product_tripplanner.time,
                basket_product_tripplanner.day,
                basket_product_tripplanner.package_product_id,
                form_product.name as form_name,
                basket_product_tripplanner.created_at,
                basket_product_tripplanner.updated_at
            FROM basket_product_tripplanner
            INNER JOIN products ON basket_product_tripplanner.product_id = products.products_id
            INNER JOIN form_product ON basket_product_tripplanner.from_id = form_product.form_product_id
            WHERE basket_product_tripplanner.basket_product_id = ?;
          `;
                const [row2] = await pool.query(sql2, [
                  row3[0].basket_product_id,
                ]);
                for (const basket_product_tripplanner of row2) {
                  const [basket_product_type_tripplanner] = await pool.query(
                    `
                    SELECT 
                    basket_product_type_tripplanner.basket_product_type_tripplanner_id,
                    basket_product_type_tripplanner.type_product_id,
                    type_product.name,
                    products_plans.name AS sub_type_name,
                    basket_product_type_tripplanner.product_plan_id,
                    products_plans.day,
                    basket_product_type_tripplanner.list_package_product_id,
                    basket_product_type_tripplanner.count,
                    basket_product_type_tripplanner.day_use,
                    basket_product_type_tripplanner.time_use,
                    basket_product_type_tripplanner.created_at,
                    basket_product_type_tripplanner.updated_at,
                    products.promotion_start_date,
                    products.promotion_end_date,
                    products.promotion_start_time,
                    products.promotion_end_time,
                    products.status_confirm ,
                    products.status ,
                    products_plans.initial_price,
                    products_plans.price,
                    products_plans.flash_sale_price,
                    sub_type_product_summary.max_age,
                    sub_type_product_summary.min_age,
                    vc_packages.name AS vacay_name
                  FROM basket_product_type_tripplanner
                  LEFT JOIN type_product ON basket_product_type_tripplanner.type_product_id = type_product.type_product_id
                  LEFT JOIN (
                   SELECT type_product_id, MAX(max_age) AS max_age, MIN(min_age) AS min_age
                   FROM sub_type_product
                   GROUP BY type_product_id
                  ) sub_type_product_summary ON basket_product_type_tripplanner.type_product_id = sub_type_product_summary.type_product_id
                  LEFT JOIN products_plans ON basket_product_type_tripplanner.product_plan_id = products_plans.products_plans_id
                  LEFT JOIN products ON products_plans.products_id = products.products_id 
                  LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                  WHERE basket_product_type_tripplanner.basket_product_tripplanner_id = ?;
                `,
                    [basket_product_tripplanner.basket_product_tripplanner_id]
                  );

                  let planData = await Promise.all(
                    basket_product_type_tripplanner.map(async (plan) => {
                      const promotionStartDate = moment(
                        plan.promotion_start_date
                      ).format("YYYY-MM-DD");
                      const promotionStartTime = plan.promotion_start_time;

                      const promotionEndDate = moment(
                        plan.promotion_end_date
                      ).format("YYYY-MM-DD");
                      const promotionEndTime = plan.promotion_end_time;

                      if (promotionStartDate && promotionStartTime) {
                        const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                        plan.promotion_start_datetime = moment(
                          startDateTime,
                          moment.ISO_8601
                        ).format("YYYY-MM-DDTHH:mm:ss");
                      } else {
                        plan.promotion_start_datetime = null;
                      }

                      if (promotionEndDate && promotionEndTime) {
                        const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                        plan.promotion_end_datetime = moment(
                          endDateTime,
                          moment.ISO_8601
                        ).format("YYYY-MM-DDTHH:mm:ss");
                      } else {
                        plan.promotion_end_datetime = null;
                      }

                      const now = moment();
                      let diffDay = moment(new Date()).diff(
                        moment(plan.updated_at),
                        "days"
                      );
                      let isPromotionPeriod =
                        plan.promotion_start_datetime &&
                        plan.promotion_end_datetime &&
                        now.isBetween(
                          plan.promotion_start_datetime,
                          plan.promotion_end_datetime
                        );

                      if (isPromotionPeriod && plan.flash_sale_price > 0) {
                        plan.product_price = plan.flash_sale_price;
                      } else {
                        if (
                          plan.price === "0.00" ||
                          plan.price === "0" ||
                          diffDay > 7
                        ) {
                          plan.product_price = plan.initial_price;
                        } else {
                          plan.product_price = plan.price;
                        }
                      }

                      // daysSet.add(plan.day);
                      // daysSet.add(`${plan.product_id}_${plan.day}`);

                      return {
                        basket_product_type_tripplanner_id:
                          plan.basket_product_type_tripplanner_id,
                        type_product_id: plan.type_product_id,
                        name: plan.name,
                        vacay_name: plan.vacay_name,
                        sub_type_name: plan.sub_type_name,
                        max_age: plan.max_age || 0,
                        min_age: plan.min_age || 0,
                        product_plan_id: plan.product_plan_id,
                        day: plan.day,
                        count: plan.count,
                        price: plan.product_price,
                        day_use: plan.day_use,
                        from_id: item.from_id,
                        form_name: item.form_name,
                        status_vat: item.status_vat,
                        created_at: plan.created_at,
                        updated_at: plan.updated_at,
                      };
                    })
                  );
                  if (basket_product_tripplanner.source === "airalo") {
                    const [result] = await pool.query(
                      "SELECT * FROM arl_operators   WHERE id = ?",
                      [basket_product_tripplanner.id_api]
                    );
                    if (result.length > 0) {
                      basket_product_tripplanner.url_img = result[0].image;
                    } else {
                      basket_product_tripplanner.url_img = null;
                    }
                  } else {
                    const [result] = await pool.query(
                      "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                      [basket_product_tripplanner.product_id]
                    );
                    if (result.length > 0) {
                      basket_product_tripplanner.url_img = result[0].url_img;
                    } else {
                      const [result_none_status_home] = await pool.query(
                        "SELECT * FROM product_cover_img WHERE products_id = ?",
                        [basket_product_tripplanner.product_id]
                      );
                      if (
                        result_none_status_home &&
                        result_none_status_home.length > 0
                      ) {
                        basket_product_tripplanner.url_img =
                          result_none_status_home[0].url_img;
                      } else {
                        basket_product_tripplanner.url_img = null;
                      }
                    }
                  }
                  basket_product_tripplanner.basket_product_type_tripplanner =
                    planData;
                }

                datalist.push({
                  basket_product_id: row3[0].basket_product_id,
                  user_id: row3[0].user_id,
                  product_id: row3[0].product_id,
                  product_params: row3[0].product_params,
                  product_name: row3[0].product_name,
                  id_api: row3[0].id_api,
                  vacay_name: row3[0].vacay_name,
                  from_id: row3[0].from_id,
                  form_name: row3[0].form_name,
                  day: row3[0].day,
                  date_use: row3[0].date_use,
                  time: row3[0].time,
                  status_check_can_be_booking:
                    row3[0].status_check_can_be_booking,
                  package_product_id: row3[0].package_product_id,
                  trip_planner_id: row3[0].trip_planner_id,
                  trip_planner_detail: trip_planner_detail,
                  created_at: row3[0].created_at,
                  updated_at: row3[0].updated_at,
                  url_img: row3[0].url_img,
                  source: row3[0].source,
                  status_vat: item.status_vat,
                  status_confirm: row3[0].status_confirm,
                  status: row3[0].status,
                  basket_product_tripplanner: row2,
                });
              } else if (row3 && row3[0].package_product_id) {
                // package_product
                const [package_detail] = await pool.query(
                  `SELECT package_product_id,
             name,package_product_params,final_discount  FROM package_product WHERE package_product_id = ? 
                AND status = 1 AND status_confirm = 1`,
                  [row3[0].package_product_id]
                );
                let sql_products_package = `
                SELECT 
                basket_product_package.basket_product_package_id,
                basket_product_package.product_id,
                products.product_params,
                products.product_name,
                products.id_api,
                products.source ,
                products.status_vat,
                products.status_confirm ,
                products.status ,
                basket_product_package.form_id ,
                basket_product_package.date_use,
                basket_product_package.time,
                basket_product_package.day,
                basket_product_package.package_product_id,
                basket_product_package.created_at,
                basket_product_package.updated_at
            FROM basket_product_package
            INNER JOIN products ON basket_product_package.product_id = products.products_id
            INNER JOIN form_product ON basket_product_package.form_id = form_product.form_product_id
            WHERE basket_product_package.basket_product_id = ?;
                `;

                const [row_products_package] = await pool.query(
                  sql_products_package,
                  [row3[0].basket_product_id]
                );
                if (package_detail.length === 0) {
                  await deleteBasketForPackage(row3[0].basket_product_id);
                  isChanged = true;
                  continue;
                }
                if (row_products_package && row_products_package.length > 0) {
                  for (const basket_product_package of row_products_package) {
                    const [searchForm] = await pool.query(
                      `SELECT  
                      form_product_id,
                      form_product.name as form_name,
                      form_product.type1,
                      form_product.type2,
                      form_product.type3,
                      form_product.type4,
                      form_product.type5,
                      form_product.type6,
                      form_product. type7,
                      form_product.type8 FROM form_product WHERE  form_product_id = ? `,
                      [basket_product_package.form_id]
                    );
                    const [basket_product_type_package] = await pool.query(
                      `
                      SELECT 
                      basket_product_type_package.basket_product_type_package_id,
                      basket_product_type_package.type_product_id,
                      type_product.name,
                      products_plans.name AS sub_type_name,
                      basket_product_type_package.product_plan_id,
                      products_plans.day,
                      basket_product_type_package.count,
                      basket_product_type_package.day_use,
                      basket_product_type_package.time_use,
                      basket_product_type_package.created_at,
                      basket_product_type_package.updated_at,
                      products.promotion_start_date,
                      products.promotion_end_date,
                      products.promotion_start_time,
                      products.promotion_end_time,
                      products.status_confirm ,
                      products.status ,
                      products_plans.initial_price,
                      products_plans.price,
                      products_plans.flash_sale_price,
                      sub_type_product_summary.max_age,
                      sub_type_product_summary.min_age,
                      vc_packages.name AS vacay_name
                    FROM basket_product_type_package
                    LEFT JOIN type_product ON basket_product_type_package.type_product_id = type_product.type_product_id
                    LEFT JOIN (
                    SELECT type_product_id, MAX(max_age) AS max_age, MIN(min_age) AS min_age
                    FROM sub_type_product
                    GROUP BY type_product_id
                    ) sub_type_product_summary ON basket_product_type_package.type_product_id = sub_type_product_summary.type_product_id
                    LEFT JOIN products_plans ON basket_product_type_package.product_plan_id = products_plans.products_plans_id
                    LEFT JOIN products ON products_plans.products_id = products.products_id 
                    LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                    WHERE basket_product_type_package.basket_product_package_id = ?;
                  `,
                      [basket_product_package.basket_product_package_id]
                    );
                    if (
                      basket_product_type_package &&
                      basket_product_type_package.length > 0
                    ) {
                      let planData = await Promise.all(
                        basket_product_type_package.map(async (plan) => {
                          const [list_products_to_package] = await pool.query(
                            `SELECT * FROM package_product_list 
                      WHERE package_product_id = ? AND 
                        products_id = ? AND products_plans_id = ?`,
                            [
                              row3[0].package_product_id,
                              basket_product_package.product_id,
                              plan.product_plan_id,
                            ]
                          );

                          // daysSet.add(plan.day);
                          daysSet.add(`${plan.product_id}_${plan.day}`);
                          if (
                            list_products_to_package &&
                            list_products_to_package.length > 0
                          ) {
                            return {
                              basket_product_type_package_id:
                                plan.basket_product_type_package_id,
                              type_product_id: plan.type_product_id,
                              name: plan.name,
                              vacay_name: plan.vacay_name,
                              sub_type_name: plan.sub_type_name,
                              max_age: plan.max_age || 0,
                              min_age: plan.min_age || 0,
                              product_plan_id: plan.product_plan_id,
                              day: plan.day,
                              count: plan.count,
                              price:
                                list_products_to_package[0].initial_price,
                              discount:
                                list_products_to_package[0].discount > 0
                                  ? list_products_to_package[0].discount
                                  : list_products_to_package[0].discount_baht,
                              day_use: plan.day_use,
                              form_id: row3[0].form_id,
                              form_name: row3[0].form_name,
                              status_vat: row3[0].status_vat,
                              created_at: plan.created_at,
                              updated_at: plan.updated_at,
                            };
                          } else {
                            await deleteBasketForPackage(
                              row3[0].basket_product_id
                            );
                            isChanged = true;
                          }
                        })
                      );
                      if (basket_product_package.source === "airalo") {
                        const [result] = await pool.query(
                          "SELECT * FROM arl_operators   WHERE id = ?",
                          [basket_product_package.id_api]
                        );

                        if (result.length > 0) {
                          basket_product_package.url_img = result[0].image;
                        } else {
                          basket_product_package.url_img = null;
                        }
                      } else {
                        const [result] = await pool.query(
                          "SELECT * FROM product_cover_img   WHERE products_id = ? AND status_home = 1",
                          [basket_product_package.product_id]
                        );

                        if (result.length > 0) {
                          basket_product_package.url_img = result[0].url_img;
                        } else {
                          basket_product_package.url_img = null;
                        }
                      }
                      basket_product_package.basket_product_type_package =
                        planData;
                      basket_product_package.form_name =
                        searchForm[0].form_name;
                      basket_product_package.form_product_id =
                        searchForm[0].form_product_id;
                      basket_product_package.productForm = searchForm[0];
                    } else {
                      await deleteBasketForPackage(row3[0].basket_product_id);
                      isChanged = true;
                      continue;
                    }
                  }
                } else {
                  await deleteBasketForPackage(row3[0].basket_product_id);
                  isChanged = true;
                  continue;
                }

                datalist.push({
                  basket_product_id: row3[0].basket_product_id,
                  user_id: row3[0].user_id,
                  product_id: row3[0].product_id,
                  product_params: row3[0].product_params,
                  product_name: row3[0].product_name,
                  id_api: row3[0].id_api,
                  vacay_name: row3[0].vacay_name,
                  from_id: row3[0].from_id,
                  form_name: row3[0].form_name,
                  day: row3[0].day,
                  date_use: row3[0].date_use,
                  time: row3[0].time,
                  status_check_can_be_booking:
                    row3[0].status_check_can_be_booking,
                  package_product_id: row3[0].package_product_id,
                  // trip_planner_id: row3[0].trip_planner_id,
                  package_detail: package_detail,
                  created_at: row3[0].created_at,
                  updated_at: row3[0].updated_at,
                  url_img: row3[0].url_img,
                  source: row3[0].source,
                  status_vat: row3[0].status_vat,
                  status_confirm: row3[0].status_confirm,
                  status: row3[0].status,
                  basket_product_package: row_products_package,
                });

                // res.status(200).json({massage:"success",value:row_products_package })
              } else {
                let sql3 = ``;
                let sqlForComboList = `SELECT * FROM products_group_combo_list WHERE  products_id = ? `;
                const [searchForCombolist] = await pool.query(
                  sqlForComboList,
                  [row3[0].product_id]
                );
                if (searchForCombolist && searchForCombolist.length > 0) {
                  const sqlForCombo = `SELECT products_id,status_confirm,status FROM products WHERE products_id = ? `;

                  const [searchForCombo] = await pool.query(sqlForCombo, [
                    searchForCombolist[0].list_products_id,
                  ]);
                  if (searchForCombo && searchForCombo.length > 0) {
                    if (
                      searchForCombo[0].status === 1 &&
                      searchForCombo[0].status_confirm === 1
                    ) {
                      if (row3[0].source === "customize") {
                        sql3 = `
                      SELECT 
                        basket_product_type.basket_product_type_id,
                        basket_product_type.type_product_id,
                        products_plans.name AS sub_type_name,
                        basket_product_type.product_plan_id,
                        products_plans.day,
                        basket_product_type.list_package_product_id,
                        basket_product_type.count,
                        basket_product_type.day_use,
                        basket_product_type.time_use,
                        products.status_confirm ,
                        products.status ,
                        products_plans.initial_price,
                        products_plans.price,
                        products_plans.flash_sale_price,
                      FROM basket_product_type
                      INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                      INNER JOIN products ON products_plans.products_id = products.products_id 
                      LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                      WHERE basket_product_type.basket_product_id = ?;
                    `;
                      } else {
                        sql3 = `
                      SELECT 
                        basket_product_type.basket_product_type_id,
                        basket_product_type.type_product_id,
                        type_product.name,
                        products_plans.name AS sub_type_name,
                        basket_product_type.product_plan_id,
                        products_plans.day,
                        basket_product_type.list_package_product_id,
                        basket_product_type.count,
                        basket_product_type.day_use,
                        basket_product_type.time_use,
                        basket_product_type.created_at,
                        basket_product_type.updated_at,
                        products.promotion_start_date,
                        products.promotion_end_date,
                        products.promotion_start_time,
                        products.status_confirm ,
                        products.status ,
                        products.promotion_end_time,
                        products_plans.initial_price,
                        products_plans.price,
                        products_plans.flash_sale_price,
                        sub_type_product_summary.max_age,
                        sub_type_product_summary.min_age,
                        vc_packages.name AS vacay_name
                      FROM basket_product_type
                      INNER JOIN type_product ON basket_product_type.type_product_id = type_product.type_product_id
                      INNER JOIN sub_type_product ON basket_product_type.type_product_id = sub_type_product.type_product_id
                      INNER JOIN (
                      SELECT type_product_id, MAX(max_age) AS max_age, MIN(min_age) AS min_age
                      FROM sub_type_product
                      GROUP BY type_product_id
                      ) sub_type_product_summary ON basket_product_type.type_product_id = sub_type_product_summary.type_product_id
                      INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                      INNER JOIN products ON products_plans.products_id = products.products_id 
                      LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                      WHERE basket_product_type.basket_product_id = ?;
                    `;
                      }
                      const [row4] = await pool.query(sql3, [
                        row3[0].basket_product_id,
                      ]);
                      let dataItem = await Promise.all(
                        row4.map(async (plan) => {
                          const promotionStartDate = moment(
                            plan.promotion_start_date
                          ).format("YYYY-MM-DD");
                          const promotionStartTime =
                            plan.promotion_start_time;

                          const promotionEndDate = moment(
                            plan.promotion_end_date
                          ).format("YYYY-MM-DD");
                          const promotionEndTime = plan.promotion_end_time;

                          if (promotionStartDate && promotionStartTime) {
                            const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                            plan.promotion_start_datetime = moment(
                              startDateTime,
                              moment.ISO_8601
                            ).format("YYYY-MM-DDTHH:mm:ss");
                          } else {
                            plan.promotion_start_datetime = null;
                          }

                          if (promotionEndDate && promotionEndTime) {
                            const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                            plan.promotion_end_datetime = moment(
                              endDateTime,
                              moment.ISO_8601
                            ).format("YYYY-MM-DDTHH:mm:ss");
                          } else {
                            plan.promotion_end_datetime = null;
                          }

                          const now = moment();
                          let diffDay = moment(new Date()).diff(
                            moment(plan.updated_at),
                            "days"
                          );
                          let isPromotionPeriod =
                            plan.promotion_start_datetime &&
                            plan.promotion_end_datetime &&
                            now.isBetween(
                              plan.promotion_start_datetime,
                              plan.promotion_end_datetime
                            );

                          if (
                            isPromotionPeriod &&
                            plan.flash_sale_price > 0
                          ) {
                            plan.product_price = plan.flash_sale_price;
                          } else {
                            if (
                              plan.price === "0.00" ||
                              plan.price === "0" ||
                              diffDay > 7
                            ) {   
                              plan.product_price = plan.initial_price;
                            } else {
                              plan.product_price = plan.price;
                            }
                          }

                          // daysSet.add(plan.day);

                          return {
                            basket_product_type_id:
                              plan.basket_product_type_id,
                            type_product_id: plan.type_product_id,
                            name: plan.name,
                            sub_type_name: plan.sub_type_name,
                            max_age: plan.max_age || 0,
                            min_age: plan.min_age || 0,
                            product_plan_id: plan.product_plan_id,
                            day: plan.day,
                            list_package_product_id:
                              plan.list_package_product_id,
                            count: plan.count,
                            price: plan.product_price,
                            product_id: plan.product_id,
                            user_id: plan.user_id,
                            // day_use: plan.day_use,
                            // time_use: plan.time_use,
                            from_id: plan.from_id,
                            form_name: plan.form_name,
                            status_vat: plan.status_vat,
                            created_at: plan.created_at,
                            updated_at: plan.updated_at,
                          };
                        })
                      );
                     
                      datalist.push({
                        basket_product_id: item.basket_product_id,
                        user_id: row3[0].user_id,
                        product_id: row3[0].product_id,
                        product_params: row3[0].product_params,
                        product_name: row3[0].product_name,
                        day_use: row3[0].date_use,
                        time_use: row3[0].time,
                        day: row3[0].day,
                        id_api: row3[0].id_api,
                        from_id: row3[0].from_id,
                        form_name: row3[0].form_name,
                        productForm: {
                          type1: row3[0].type1,
                          type2: row3[0].type2,
                          type3: row3[0].type3,
                          type4: row3[0].type4,
                          type5: row3[0].type5,
                          type6: row3[0].type6,
                          type7: row3[0].type7,
                          type8: row3[0].type8,
                        },
                        status_check_can_be_booking:
                          row3[0].status_check_can_be_booking,
                        package_product_id: row3[0].package_product_id,
                        trip_planner_id: row3[0].trip_planner_id,
                        created_at: row3[0].created_at,
                        updated_at: row3[0].updated_at,

                        status_vat: row3[0].status_vat,
                        status_confirm: row3[0].status_confirm,
                        status: row3[0].status,
                        source: row3[0].source,
                        basket_product_type: dataItem,
                      });
                    } else {
                      //   await deleteBasketProduct(item.basket_product_id);
                      isChanged = true;
                      continue;
                    }
                  } else {
                    // await deleteBasketProduct(item.basket_product_id);
                    isChanged = true;
                    continue;
                  }
                } else {
                  if (row3[0].source === "customize") {
                    sql3 = `
                  SELECT 
                    basket_product_type.basket_product_type_id,
                    basket_product_type.type_product_id,
                    products_plans.name AS sub_type_name,
                    basket_product_type.product_plan_id,
                    products_plans.day,
                    basket_product_type.list_package_product_id,
                    basket_product_type.count,
                    basket_product_type.day_use,
                    basket_product_type.time_use,
                    basket_product_type.created_at,
                    basket_product_type.updated_at,
                    products.promotion_start_date,
                    products.promotion_end_date,
                    products.promotion_start_time,
                    products.status_confirm ,
                    products.status ,
                    products.promotion_end_time,
                    products_plans.initial_price,
                    products_plans.price,
                    products_plans.flash_sale_price,
                    vc_packages.name AS vacay_name
                  FROM basket_product_type
                  INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                  INNER JOIN products ON products_plans.products_id = products.products_id 
                  LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                  WHERE basket_product_type.basket_product_id = ?;
                `;
                  } else {
                    sql3 = `
                  SELECT 
                    basket_product_type.basket_product_type_id,
                    basket_product_type.type_product_id,
                    type_product.name,
                    products_plans.name AS sub_type_name,
                    basket_product_type.product_plan_id,
                    products_plans.day,
                    basket_product_type.list_package_product_id,
                    basket_product_type.count,
                    basket_product_type.day_use,
                    basket_product_type.time_use,
                    basket_product_type.created_at,
                    basket_product_type.updated_at,
                    products.promotion_start_date,
                    products.promotion_end_date,
                    products.promotion_start_time,
                    products.status_confirm ,
                    products.status ,
                    products.promotion_end_time,
                    products_plans.initial_price,
                    products_plans.price,
                    products_plans.flash_sale_price,
                    vc_packages.name AS vacay_name
                  FROM basket_product_type
                  INNER JOIN type_product ON basket_product_type.type_product_id = type_product.type_product_id
                  INNER JOIN products_plans ON basket_product_type.product_plan_id = products_plans.products_plans_id
                  INNER JOIN products ON products_plans.products_id = products.products_id 
                  LEFT JOIN vc_packages ON vc_packages.pk_id = products_plans.vacay_plans_id
                  WHERE basket_product_type.basket_product_id = ?;
                `;
                  }
                  const [row4] = await pool.query(sql3, [
                    row3[0].basket_product_id,
                  ]);
                  let dataItem = await Promise.all(
                    row4.map(async (plan) => {
                      const promotionStartDate = moment(
                        plan.promotion_start_date
                      ).format("YYYY-MM-DD");
                      const promotionStartTime = plan.promotion_start_time;

                      const promotionEndDate = moment(
                        plan.promotion_end_date
                      ).format("YYYY-MM-DD");
                      const promotionEndTime = plan.promotion_end_time;

                      if (promotionStartDate && promotionStartTime) {
                        const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                        plan.promotion_start_datetime = moment(
                          startDateTime,
                          moment.ISO_8601
                        ).format("YYYY-MM-DDTHH:mm:ss");
                      } else {
                        plan.promotion_start_datetime = null;
                      }

                      if (promotionEndDate && promotionEndTime) {
                        const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                        plan.promotion_end_datetime = moment(
                          endDateTime,
                          moment.ISO_8601
                        ).format("YYYY-MM-DDTHH:mm:ss");
                      } else {
                        plan.promotion_end_datetime = null;
                      }

                      const now = moment();
                      let diffDay = moment(new Date()).diff(
                        moment(plan.updated_at),
                        "days"
                      );
                      let isPromotionPeriod =
                        plan.promotion_start_datetime &&
                        plan.promotion_end_datetime &&
                        now.isBetween(
                          plan.promotion_start_datetime,
                          plan.promotion_end_datetime
                        );

                      if (isPromotionPeriod && plan.flash_sale_price > 0) {
                        plan.product_price = plan.flash_sale_price;
                      } else {
                        if (
                          plan.price === "0.00" ||
                          plan.price === "0" ||
                          diffDay > 7
                        ) {
                          plan.product_price = plan.initial_price;
                        } else {
                          plan.product_price = plan.price;
                        }
                      }

                      // daysSet.add(plan.day);
                      finalPrice +=
                        parseFloat(plan.product_price) *
                        parseInt(plan.count).toFixed(2);

                      return {
                        basket_product_type_id: plan.basket_product_type_id,
                        type_product_id: plan.type_product_id,
                        name: plan.name,
                        sub_type_name: plan.sub_type_name,
                        product_plan_id: plan.product_plan_id,
                        day: plan.day,
                        list_package_product_id: plan.list_package_product_id,
                        count: plan.count,
                        price: plan.product_price,
                        product_id: plan.product_id,
                        user_id: plan.user_id,
                        // day_use: plan.day_use,
                        // time_use: plan.time_use,
                        from_id: plan.from_id,
                        form_name: plan.form_name,
                        status_vat: plan.status_vat,
                        created_at: plan.created_at,
                        updated_at: plan.updated_at,
                      };
                    })
                  );
                  datalist.push({
                    basket_product_id: item.basket_product_id,
                    user_id: row3[0].user_id,
                    product_id: row3[0].product_id,
                    product_params: row3[0].product_params,
                    product_name: row3[0].product_name,
                    day_use: row3[0].date_use,
                    time_use: row3[0].time,
                    day: row3[0].day,
                    id_api: row3[0].id_api,
                    trip_planner_id: row3[0].trip_planner_id,
                    source: row3[0].source,
                    basket_product_type: dataItem,
                  });
                }
              }
              // daysSet.add(`${row3[0].basket_product_id}`);
            } else {
              datalist = row3;
            }
          }
        }
        if (coupons_list && coupons_list.length > 0) {
 
          const priority = {
            1: 3, // ลดรายสินค้า (บาท)
            2: 4, // ลดรายสินค้า (เปอร์เซ็นต์)
            3: 6, // ลดตามใบ/จำนวน (บาท)
            4: 7, // ลดตามใบ/จำนวน (เปอร์เซ็นต์)
            5: 2, // ลดท้ายบิล (บาท)
            6: 1, // ลดท้ายบิล (เปอร์เซ็นต์)
          }; 
 
          let discountFinal = 0;
          const couponsDetails = [];

          for (const item2 of coupons_list) {
            // ค้นหาข้อมูลคูปองจากฐานข้อมูล
            const sqlForCoupons = `SELECT * FROM coupons WHERE coupons_id = ? AND status = 1`;
            const [rowForCoupons] = await pool.query(sqlForCoupons, [
              item2.coupons_id,
            ]);

            if (!rowForCoupons || rowForCoupons.length === 0) {
              console.warn("Coupon not found or inactive:", item2.coupons_id);
              continue;
            }

            const coupon = rowForCoupons[0];
            // เพิ่มคูปองที่พบลงใน array
            couponsDetails.push(coupon);
          }

          // // เรียงลำดับคูปองตาม priority ที่กำหนด
          // couponsDetails.sort(
          //   (a, b) => priority[a.discount_type] - priority[b.discount_type]
          // );


          for (const item2 of couponsDetails) {
            let listForCouponsGroup = [];
            let listForCouponsGroupNo = [];
            let listForCategoryCoupons= [];
            let listForCategoryCouponsNo= [];
            const sqlForCoupons = `SELECT * FROM coupons WHERE coupons_id = ? AND status = 1`;
            const [rowForCoupons] = await pool.query(sqlForCoupons, [
              item2.coupons_id,
            ]);

            if (!rowForCoupons || rowForCoupons.length === 0) {
              console.warn("Coupon not found or inactive:", item2.coupons_id);
              continue;
            }

            const coupon = rowForCoupons[0];

                      let sql = `
                      SELECT 
                          coupons_group_product_id,
                          coupons_id,
                          main_categories_id
                      FROM coupons_group_product
                      WHERE coupons_id = ?`;
              const [GroupCoupon] = await pool.query(sql, [item2.coupons_id]);
              let sql2 = `
                      SELECT 
                          coupons_group_product_no_id,
                          coupons_id,
                          main_categories_id
                      FROM coupons_group_product_no
                      WHERE coupons_id = ?`;
              const [GroupCouponNo] = await pool.query(sql2, [item2.coupons_id]);
            // coupons_group_product coupons_group_product_no

            const sqlForCouponsGroup = `SELECT * FROM coupons_products WHERE coupons_id = ? `;
            const sqlForCouponsGroupNo = `SELECT * FROM coupons_products_no WHERE coupons_id = ? `;
            const [rowForCouponsGroup] = await pool.query(
              sqlForCouponsGroup,
              [item2.coupons_id]
            );
            const [rowForCouponsGroupNo] = await pool.query(
              sqlForCouponsGroupNo,
              [item2.coupons_id]
            );
            if(GroupCoupon && GroupCoupon.length > 0){   

              let sql2 = `
              SELECT 
                  main_categories.main_categories_id,
                  main_categories.name,
                  main_categories.discount
              FROM main_categories
              WHERE main_categories_id = ?`;
              
              for(itemGroup of GroupCoupon){
                const [rowListProductCategory] = await pool.query(sql2, [
                  itemGroup.main_categories_id,
                ]);
                console.log("itemGroup",itemGroup)
                if (rowListProductCategory && rowListProductCategory.length > 0) {
                  listForCategoryCoupons.push(rowListProductCategory[0]);
                }
              }
            } 
            if(GroupCouponNo && GroupCouponNo.length > 0){   

              let sql2 = `
              SELECT 
                  main_categories.main_categories_id,
                  main_categories.name,
                  main_categories.discount
              FROM main_categories
              WHERE main_categories_id = ?`;

              for(itemGroupNo of GroupCouponNo){
                const [rowListProductCategory] = await pool.query(sql2, [
                  itemGroupNo.main_categories_id,
                ]);
                if (rowListProductCategory && rowListProductCategory.length > 0) {
                  listForCategoryCouponsNo.push(rowListProductCategory[0]);
                }
              }
            }
            if (rowForCouponsGroup && rowForCouponsGroup.length > 0) {
              for (itemCouponsGroup of rowForCouponsGroup) {

                const sqlListProduct = `SELECT list_products_id,
                  products_id,products_plans_id,name_product,code_products,
                  code_products_plans FROM list_products
                   WHERE list_products_id = ? AND status = 1`;
                const [rowListProduct] = await pool.query(sqlListProduct, [
                  itemCouponsGroup.list_products_id,
                ]);
                if (rowListProduct && rowListProduct.length > 0) {
                  listForCouponsGroup.push(rowListProduct[0]);
                } else {
                  console.warn(
                    "List product not found or inactive:",
                    itemCouponsGroup.list_products_id
                  );
                }
              }
            } 
            if (rowForCouponsGroupNo && rowForCouponsGroupNo.length > 0) {
              for (itemGroupNo of rowForCouponsGroupNo) {
                const sqlListProduct = `SELECT list_products_id,
                  products_id,products_plans_id,name_product,code_products,
                  code_products_plans FROM list_products
                   WHERE list_products_id = ? AND status = 1`;
                const [rowListProduct] = await pool.query(sqlListProduct, [
                  itemGroupNo.list_products_id,
                ]);
                if (rowListProduct && rowListProduct.length > 0) {
                  listForCouponsGroupNo.push(rowListProduct[0]);
                } else {
                  console.warn(
                    "List product not found or inactive:",
                    itemGroupNo.list_products_id
                  );
                }
              }
            }

            let resulFilterProduct = filterForBaseketProductType(datalist);

            if (listForCategoryCouponsNo && listForCategoryCouponsNo.length > 0){ 
             if (listForCouponsGroupNo && listForCouponsGroupNo.length > 0) {
              resulFilterProduct = resulFilterProduct.filter((item) => {
                return !listForCouponsGroupNo.some(
                  (groupItem) =>
                    groupItem.products_id === item.product_id &&
                    groupItem.products_plans_id === item.product_plan_id
                );
              });
            } else {
           
               const sqlForProdctsCategory = `SELECT * FROM products_main_categories WHERE main_categories_id = ?`;
          
                  for(itemCategoryNo of listForCategoryCouponsNo){
                      const [rowForProdctsCategoryNo] = await pool.query(sqlForProdctsCategory, [
                        itemCategoryNo.main_categories_id
                      ]);
                      if(rowForProdctsCategoryNo && rowForProdctsCategoryNo.length > 0){
                      resulFilterProduct = resulFilterProduct.filter((item) => {
                          return !rowForProdctsCategoryNo.some((itemProdctsCategoryNo) => {
                          return itemProdctsCategoryNo.products_id === item.product_id
                          });
                      });
                      }
              }
            
            }  
            } else {
              if (listForCouponsGroupNo && listForCouponsGroupNo.length > 0) {
                  resulFilterProduct = resulFilterProduct.filter((item) => {
                    return !listForCouponsGroupNo.some(
                      (groupItem) =>
                        groupItem.products_id === item.product_id &&
                        groupItem.products_plans_id === item.product_plan_id
                    );
                  });
                }  
            }
        
          if(listForCategoryCoupons && listForCategoryCoupons.length > 0){  
            if (listForCouponsGroup && listForCouponsGroup.length > 0) {
              resulFilterProduct = resulFilterProduct.filter((item) => {
    
                return listForCouponsGroup.some(
                  (groupItem) =>{

                    if(groupItem.products_plans_id === 0){
                      return groupItem.products_id === item.product_id 
                    }else{
                      return groupItem.products_id === item.product_id &&
                      groupItem.products_plans_id === item.product_plan_id
                    }
                  }

                );
              });
            } else {
              const sqlForProdctsCategory = `SELECT * FROM products_main_categories WHERE main_categories_id = ?`;
              for(itemCategory of listForCategoryCoupons){
              
                const [rowForProdctsCategory] = await pool.query(sqlForProdctsCategory, [
                  itemCategory.main_categories_id
                ]);
                
                if(rowForProdctsCategory && rowForProdctsCategory.length > 0){
                  resulFilterProduct = resulFilterProduct.filter((item) => {
                    return rowForProdctsCategory.some((itemProdctsCategory) => {
                      return itemProdctsCategory.products_id === item.product_id
                    });
                  });
                }
              }
            } 
          } else {
              if (listForCouponsGroup && listForCouponsGroup.length > 0) {
                  resulFilterProduct = resulFilterProduct.filter((item) => {
        
                    return listForCouponsGroup.some(
                      (groupItem) =>{
  
                        if(groupItem.products_plans_id === 0){
                          return groupItem.products_id === item.product_id 
                        }else{
                          return groupItem.products_id === item.product_id &&
                          groupItem.products_plans_id === item.product_plan_id
                        }
                      }
  
                    );
                  });
              }
          }

            switch (coupon.discount_type) {
              case 1: //ลดเป็นเปอร์เซ็นต์
                let caluculateDiscount =
                  (finalPrice * coupon.discount_amount) / 100;

                if (
                  coupon.max_discount &&
                  caluculateDiscount > coupon.max_discount
                ) {
                  discountFinal += coupon.max_discount;

                  coupons_receipt += coupon.max_discount;
                } else {
                  discountFinal += caluculateDiscount;
                  coupons_receipt += caluculateDiscount;
                }
                break;
              case 2: //ลดเป็นบาท
                discountFinal += coupon.discount_amount;
                coupons_receipt += coupon.discount_amount;
                break;
              case 3: // ส่วนลดสินค้าต่อหน่วย(บาท)
                //  let resulNomal =  filterForBaseketProductType(datalist)
                for (itemdatalst of resulFilterProduct) {
                  if(itemdatalst.count > 0 && itemdatalst.price > 0 ){
                    discountFinal += coupon.discount_amount ;
                    if (
                      itemdatalst.source === "airalo" ||
                      itemdatalst.source === "vacay"
                    ) {
                      coupons_receipt_vat += coupon.discount_amount;
                    } else {
                      coupons_receipt += coupon.discount_amount;
                    }
                  }

                }
                break;
              case 4: // ส่วนลดสินค้าต่อหน่วย(เปอร์เซ็น)
                for (itemdatalst of resulFilterProduct) {
                  let discountAmount = (itemdatalst.price * coupon.discount_amount) / 100;

                  if (itemdatalst.price > 0 && itemdatalst.count > 0) {
                    if (discountAmount > coupon.max_discount && coupon.max_discount > 0) {
                      discountFinal += coupon.max_discount * itemdatalst.count;
                      if (
                        itemdatalst.source === "airalo" ||
                        itemdatalst.source === "vacay"
                      ) {
                        coupons_receipt_vat += coupon.max_discount * itemdatalst.count;
                      } else {
                        coupons_receipt += coupon.max_discount * itemdatalst.count;
                      }
                    } else {
                      discountFinal += discountAmount * itemdatalst.count;
                      if (
                        itemdatalst.source === "airalo" ||
                        itemdatalst.source === "vacay"
                      ) {
                        coupons_receipt_vat += discountAmount * itemdatalst.count;
                      } else {
                        coupons_receipt += discountAmount * itemdatalst.count;
                      }
                    }
                  }
                }
                break;
              case 7: // ลดตามใบ/จำนวน (เปอร์เซ็นต์)
                for (itemdatalst of resulFilterProduct) {
                  let discountAmount = (itemdatalst.price * coupon.discount_amount) / 100;
                  console.log("9",discountAmount)
                  console.log("10",itemdatalst)
                  if (itemdatalst.price > 0 && itemdatalst.count > 0) {
                    if (discountAmount > coupon.max_discount && coupon.max_discount > 0) {
                      discountFinal += coupon.max_discount * itemdatalst.count;
                      if (
                        itemdatalst.source === "airalo" ||
                        itemdatalst.source === "vacay"
                      ) {
                        coupons_receipt_vat += coupon.max_discount * itemdatalst.count;
                      } else {
                        coupons_receipt += coupon.max_discount * itemdatalst.count;
                      }
                    } else {
                      discountFinal += discountAmount * itemdatalst.count;
                      if (
                        itemdatalst.source === "airalo" ||
                        itemdatalst.source === "vacay"
                      ) {
                        coupons_receipt_vat += discountAmount * itemdatalst.count;
                      } else {
                        coupons_receipt += discountAmount * itemdatalst.count;
                      }
                      // coupons_receipt += (itemdatalst.price * itemdatalst.count) ;
                      // coupons_receipt_vat += (itemdatalst.price * itemdatalst.count) * (itemdatalst.status_vat === 1 ? 1.07 : 1);
                    }
                  }
                }
                break;
              case 6: // ลดตามใบ/จำนวน (บาท)
                for (itemdatalst of resulFilterProduct) {
               
                  let discountCalculate = coupon.discount_amount * itemdatalst.count;
                
                  if (itemdatalst.price > 0 && itemdatalst.count > 0) {
                    
                    if (discountCalculate > coupon.max_discount && coupon.max_discount > 0) {

                      discountFinal += coupon.max_discount;
                      if (
                        itemdatalst.source === "airalo" ||
                        itemdatalst.source === "vacay"
                      ) {
                        coupons_receipt_vat += coupon.max_discount;
                      } else {
                        coupons_receipt += coupon.max_discount;
                      }
                    } else {
                
                      discountFinal += discountCalculate;
                      if (
                        itemdatalst.source === "airalo" ||
                        itemdatalst.source === "vacay"
                      ) {
                        coupons_receipt_vat += discountCalculate;
                      } else {
                        coupons_receipt += discountCalculate;

                      }
                    }
        
                  }
                }
                break;
              default:
                console.warn("Unknown discount_type:", coupon.discount_type);
            }
          }
          const couponIdsArray =
            coupons_list && coupons_list.map((coupon) => coupon.coupons_id);
          const couponIdsString = couponIdsArray.join(",");
          res.status(200).json({
            success: true,
            coupons_id: couponIdsString ? couponIdsString : null,
            userID: userID,
            discountFinal: discountFinal.toFixed(2),
            coupons_receip: coupons_receipt.toFixed(2),
            coupons_receip_vat: coupons_receipt_vat.toFixed(2),
            // , "data": datalist
          });
        } else {
          res.status(200).json({
            success: true,
            coupons_id: null,
            userID: userID,
            discountFinal: "0",
            coupons_receip: "0",
            coupons_receip_vat: "0",
          });
        }
      } else {
        res.status(400).json({
          success: false,
          coupons_id: null,
          userID: userID,
          discountFinal: "0",
          discount_coupons_receip: "0",
          discount_coupons_receip_vat: "0",
        });
      }
      // res.status(200).json({"data":data})
    } catch (error) {
      console.error("Error executing request:", error);
      res.status(500).json({ success: false, error: "Internal server error" });
    }
  },
};
 
module.exports = couponController;
// const pool = require("../../database/index");
// const { PrismaClient } = require('@prisma/client');
// const prisma = new PrismaClient()
// const jwt = require("jsonwebtoken");
// const QRCode = require('qrcode');

// async function checkExpiration(item, body) {
//     try {
//         let data = ''
//         // Check Date
//         const bangkokOffset = 7 * 60; // Bangkok is UTC+7
//         const startDate = new Date(new Date(item.coupons.coupon_start_date).getTime() + (bangkokOffset * 60 * 1000));
//         const endDate = new Date(new Date(item.coupons.coupon_end_date).getTime() + (bangkokOffset * 60 * 1000));
//         // Check Time
//         const startTime = item.coupons.coupon_start_time;
//         const endTime = item.coupons.coupon_end_time;
//         // รวม วันเวลา
//         const [startHours, startMinutes, startSeconds] = startTime.split(':').map(Number);
//         const [endHours, endMinutes, endSeconds] = endTime.split(':').map(Number);
//         startDate.setHours(startHours, startMinutes, startSeconds);
//         endDate.setHours(endHours, endMinutes, endSeconds);
//         const sql = 'UPDATE coupons SET status = ? WHERE coupons_id = ?';
//         const value = [0, item.coupons.coupons_id];
//         if (startDate <= new Date() && endDate >= new Date()) {
//             // Check Time
//             if (item.coupons.limit_per_person > item.usage || item.coupons.limit_per_person == null) {
//                 if (body.length > 0) {
//                     const couponList = await checkPrice(item, body);
//                     if (couponList.length > 0) {
//                         data = couponList
//                     }
//                 }
//             } else {
//                 const sql1 = 'UPDATE users_applications_coupons SET status = ? WHERE users_applications_coupons_id = ?';
//                 const value1 = [0, item.users_applications_coupons_id];
//                 await pool.query(sql1, value1);
//                 return false
//             }
//         } else {
//             if (endDate < new Date()) {
//                 await pool.query(sql, value);
//             }
//             return false
//         }
 
//         if (data.length > 0) {
//             data[0].is_operational = 1;
//             return data;
//         } else {
//             data = [{ basket_product_type_id: [], coupon: item.coupons }]
//             data[0].is_operational = 0;
//             return data;
//         }
//     } catch (error) {
//         console.error("Error checking expired coupons:", error);
//         throw error; // ส่งต่อข้อผิดพลาดถ้าจำเป็น
//     }
// }

// async function checkPrice(coupon, body) {
//     try {
//         let couponList = ""
//         let sql = `
//             SELECT 
//                 id
//             FROM coupon_type
//             WHERE id = ?`;
//         const [discountType] = await pool.query(sql, [coupon.coupons.discount_type]);
//         // ส่วนลดรวม เปอร์เซ็น -------------------------------------------------------------------------
//         if (discountType[0].id == 1) {
//             let totalCount = 0
//             let sumPrice = 0
//             let basket_product_type_id = []
//             for (const i of body) {
//                 for (const ii of i.basket_product_type) {
//                     if (ii.count > 0) {
//                         totalCount = totalCount + ii.count
//                         sumPrice = sumPrice + (ii.price * ii.count)
//                         basket_product_type_id.push(ii.basket_product_type_id)
//                     }
//                 }
//             }
//             // เช็ค จำนวนสินค้า
//             if (coupon.coupons.limit_product <= totalCount || coupon.coupons.limit_product == null) {
//                 const minimum_order = coupon.coupons.minimum_order
//                 const maximum_order = coupon.coupons.maximum_order
//                 // เช็ค ราคาสินค้า
//                 if (minimum_order <= sumPrice  || minimum_order <= sumPrice && maximum_order == null) {
//                     // ส่งคูปองที่ใช้ได้กลับ
//                     const product = await checkGroupProduct(basket_product_type_id, coupon.coupons, body)
//                     if (product.length > 0) {
//                         // const data = {basket_product_type_id:basket_product_type_id, coupon:coupon.coupons}
//                         couponList = product
//                     } else {
//                         couponList = false
//                     }
//                 }
//             }
//             // ส่วนลดรวม บาท / ส่วนลดรวมแบบมีเงื่อนไข บาท ------------------------------------------------------
//         } else if (discountType[0].id == 2 ) {
//             let totalCount = 0
//             let sumPrice = 0
//             let basket_product_type_id = []
//             for (const i of body) {
//                 for (const ii of i.basket_product_type) {
//                     if (ii.count > 0) {
//                         totalCount = totalCount + ii.count
//                         sumPrice = sumPrice + (ii.price * ii.count)
//                         basket_product_type_id.push(ii.basket_product_type_id)
//                     }
//                 }
//             }
//             // เช็ค จำนวนสินค้า
//             if (coupon.coupons.limit_product <= totalCount || coupon.coupons.limit_product == null) {
//                 const minimum_order = coupon.coupons.minimum_order
//                 const maximum_order = coupon.coupons.maximum_order
//                 // เช็ค ราคาสินค้า

//                 if (minimum_order <= sumPrice  || minimum_order <= sumPrice && maximum_order == null) {
//                     // ส่งคูปองที่ใช้ได้กลับ
//                     const product = await checkGroupProduct(basket_product_type_id, coupon.coupons, body)
           
//                     if (product.length > 0) {
//                         // const data = {basket_product_type_id:basket_product_type_id, coupon:coupon.coupons}
//                         couponList = product
//                     } else {
//                         couponList = false
//                     }
//                 }
//             }
//             // ส่วนลดสินค้าต่อหน่วย บาท ------------------------------------------------------------------------
//         } else if (discountType[0].id == 3) {
//             const product = await checkGroupProduct([], coupon.coupons, body)
//             if (product.length > 0) {
//                 // const data = {basket_product_type_id: i.basket_product_type_id, coupon: coupon.coupons}
//                 couponList = product
//             } else {
//                 couponList = false
//             }
//             // ส่วนลดสินค้าต่อหน่วย เปอร์เซ็น ---------------------------------------------------------------------
//         } else if (discountType[0].id == 4) {
//             const product = await checkGroupProduct([], coupon.coupons, body)
//             if (product.length > 0) {
//                 // const data = {basket_product_type_id: i.basket_product_type_id, coupon: coupon.coupons}
//                 couponList = product
//             } else {
//                 couponList = false
//             }
//             // ส่วนลดรวมแบบมีเงื่อนไข บาท ----------------------------------------------------------------------
//         } else if (discountType[0].id == 6) {
//             let totalCount = 0
//             let sumPrice = 0
//             let basket_product_type_id = []
//             // for (const i of body) {
//             //     for (const ii of i.basket_product_type) {
//             //         if (ii.count > 0) {
//             //             totalCount = totalCount + ii.count
//             //             sumPrice = sumPrice + (ii.price * ii.count)
//             //             basket_product_type_id.push(ii.basket_product_type_id)
//             //         }
//             //     }
//             // }
//             const product = await checkGroupProduct([], coupon.coupons, body)
//             if (product.length > 0) {
//                 // const data = {basket_product_type_id: i.basket_product_type_id, coupon: coupon.coupons}
//                 couponList = product
//             } else {
//                 couponList = false
//             }
//         }
//         //----------------------------------------------------------------------------------------------
    
//         if (couponList.length > 0) {
//             return couponList;
//         } else {
//             return false;
//         }
//     } catch (error) {
//         console.error("Error checking expired coupons:", error);
//         throw error; // ส่งต่อข้อผิดพลาดถ้าจำเป็น
//     }
// }

// async function checkGroupProduct(basket_product_type_id, coupon, body) {
//     try {
//         let dataProduct = []
//         let sql = `
//             SELECT 
//                 coupons_group_product_id,
//                 coupons_id,
//                 main_categories_id
//             FROM coupons_group_product
//             WHERE coupons_id = ?`;
//         const [GroupCoupon] = await pool.query(sql, [coupon.coupons_id]);
//         let sql2 = `
//             SELECT 
//                 coupons_group_product_no_id,
//                 coupons_id,
//                 main_categories_id
//             FROM coupons_group_product_no
//             WHERE coupons_id = ?`;
//         const [GroupCouponNo] = await pool.query(sql2, [coupon.coupons_id]);

//         if (GroupCoupon.length > 0) {
//             let statusData = []
//             if (body.length > 0) {
//                 // console.log("test-1")
//                 for (const item of body) {
//                     for (const i of item.basket_product_type) {
//                         let sql1 = `
//                         SELECT 
//                             *
//                         FROM coupons_group_product
//                         WHERE coupons_id = ?`;
//                         const [main_categories] = await pool.query(sql1, [coupon.coupons_id]);

//                         let sql2 = `
//                         SELECT 
//                             products.products_id,
//                             main_categories.main_categories_id,
//                             main_categories.name,
//                             main_categories.discount,
//                             products.source
//                         FROM products
//                         INNER JOIN products_main_categories ON products.products_id = products_main_categories.products_id
//                         INNER JOIN main_categories ON products_main_categories.main_categories_id = main_categories.main_categories_id
//                         INNER JOIN products_plans ON products.products_id = products_plans.products_id
//                         WHERE products_plans.products_plans_id = ?`;
//                         const [Categories] = await pool.query(sql2, [i.products_plans_id]);

//                         for (const ii of Categories) {
//                             let sql = `
//                             SELECT 
//                                 coupons_group_product_id,
//                                 coupons_id,
//                                 main_categories_id
//                             FROM coupons_group_product
//                             WHERE main_categories_id = ? && coupons_id = ?`;
//                             const [GroupProduct] = await pool.query(sql, [ii.main_categories_id, coupon.coupons_id]);

//                             if (GroupProduct.length > 0 || main_categories.length === 0) {
//                                 basket_product_type_id.push(i.basket_product_type_id)
//                                 statusData.push(true)
//                             } else {
//                                 statusData.push(false)
//                             }
//                         }
//                     }
//                 }
//                 if (coupon.discount_type < 3) {
//                     if (statusData.length > 0) {
//                         const allTrue = statusData.every(status => status === true);
//                         if (allTrue == true) {
//                             const productGroup = await checkProduct(basket_product_type_id, coupon, body)
//                             if (productGroup.length > 0) {
//                                 for (const item of productGroup) {
//                                     dataProduct.push(item)
//                                 }
//                             }
//                         }
//                     }
//                 } else {
//                     if (statusData.length > 0) {
//                         const allTrue = statusData.some(status => status === true);
//                         if (allTrue == true) {
//                             const productGroup = await checkProduct(basket_product_type_id, coupon, body)
//                             if (productGroup.length > 0) {
//                                 for (const item of productGroup) {
//                                     dataProduct.push(item)
//                                 }
//                             }
//                         }
//                     }
//                 }
//                 return dataProduct
//             }
//         } else if (GroupCouponNo.length > 0) {
//             if (body.length > 0) {
//                 for (const item of body) {
//                     for (const i of item.basket_product_type) {
//                         let sql = `
//                         SELECT 
//                             main_categories.main_categories_id,
//                             main_categories.name,
//                             main_categories.discount,
//                             products.source
//                         FROM products
//                         INNER JOIN products_main_categories ON products.products_id = products_main_categories.products_id
//                         INNER JOIN main_categories ON products_main_categories.main_categories_id = main_categories.main_categories_id
//                         INNER JOIN products_plans ON products.products_id = products_plans.products_id
//                         WHERE products_plans.products_plans_id = ?`;
//                         const [Categories] = await pool.query(sql, [i.products_plans_id]);
//                         for (const ii of Categories) {
//                             let sql = `
//                             SELECT 
//                                 coupons_group_product_no_id,
//                                 coupons_id,
//                                 main_categories_id
//                             FROM coupons_group_product_no
//                             WHERE main_categories_id = ? && coupons_id = ?`;
//                             const [GroupProduct] = await pool.query(sql, [ii.main_categories_id, coupon.coupons_id]);

//                             if (GroupProduct.length > 0) {
//                                 const productGroup = await checkProduct(i.basket_product_type_id, coupon, body)
//                                 if (productGroup.length > 0) {
//                                     for (const item of productGroup) {
//                                         dataProduct.push(item)
//                                     }
//                                 }
//                             }
//                         }
//                     }
//                 }
//             }
//         } else {
//             const productGroup = await checkProduct(basket_product_type_id, coupon, body)
//             if (productGroup.length > 0) {
//                 for (const item of productGroup) {
//                     dataProduct.push(item)
//                 }
//             }
//         }
//         return dataProduct
//     } catch (error) {
//         console.error("Error checking expired coupons:", error);
//         throw error; // ส่งต่อข้อผิดพลาดถ้าจำเป็น
//     }
// }
// async function checkProduct(basket_product_type_id, coupon, body) {
//     try {
//         // แบบ ราคารวม  -----------------------
//         if (basket_product_type_id.length > 0) {
//             let totalData = []
//             let statusProduct = []
//             let list_products_id = []
//             let list_products_id_JTR = []
//             let No_products_id = []
//             let sqlProduct = `
//                 SELECT 
//                     *
//                 FROM coupons_products
//                 WHERE coupons_id = ?`;
//             const [UserProduct] = await pool.query(sqlProduct, [coupon.coupons_id]);
//             let sqlNoProduct = `
//                 SELECT 
//                     *
//                 FROM coupons_products_no
//                 WHERE coupons_id = ?`;
//             const [NoProduct] = await pool.query(sqlNoProduct, [coupon.coupons_id]);

//             let array_status_checkbox = coupon.status_checkbox.split(',').map(Number);
//             //------------------------status_checkbox----------------------------
//             if (array_status_checkbox[1] === 2) {
//                 for (const i of body) {
//                     for (const ii of i.basket_product_type) {
//                         let sql = `
//                             SELECT
//                                 products.products_id,
//                                 promotion_start_date,
//                                 promotion_start_time,
//                                 promotion_end_date,
//                                 promotion_end_time
//                             FROM products
//                             INNER JOIN products_plans ON products.products_id = products_plans.products_id
//                             WHERE products_plans.products_plans_id = ?`;
//                         const [promotion] = await pool.query(sql, [ii.products_plans_id]);
//                         if (promotion[0].promotion_start_date != null) {
//                             statusProduct.push(false)
//                         } else {
//                             statusProduct.push(true)
//                         }
//                     }
//                 }
//             } else {
//                 statusProduct.push(true)
//             }
//             if (UserProduct.length > 0) {
//                 // console.log(5.1)
//                 for (const ii of UserProduct) {
//                     let sql = `
//                     SELECT 
//                         products_id,
//                         products_plans_id
//                     FROM list_products
//                     WHERE list_products_id = ?`;
//                     const [datalist] = await pool.query(sql, [ii.list_products_id]);
//                     if (datalist[0].products_plans_id == 0) {
//                         let sql1 = `
//                         SELECT 
//                             source
//                         FROM products
//                         WHERE products_id = ?`;
//                         const [dataJTR] = await pool.query(sql1, [datalist[0].products_id]);
//                         let sql = `
//                         SELECT 
//                             products_plans_id,
//                             products_id
//                         FROM products_plans
//                         WHERE products_id = ?`;
//                         const [dataPlan] = await pool.query(sql, [datalist[0].products_id]);
//                         // console.log("dataPlan: ",dataPlan)

//                         if (dataJTR[0].source === "jtr") {
//                             list_products_id_JTR.push(datalist[0].products_id)
//                         } else {
//                             for (const item of dataPlan) {
//                                 list_products_id.push(item.products_plans_id)
//                             }
//                         }
//                     } else {
//                         list_products_id.push(datalist[0].products_plans_id)
//                     }

//                 }
//                 if (body.length > 0) {
//                     const data = []
//                     for (const item of body) {
//                         for (const i of item.basket_product_type) {
//                             if (coupon.discount_type === 5) {
//                                 if (body.length > 1) {
//                                     console.log(1)
//                                     data.push(i.products_plans_id)
//                                 } else {
//                                     statusProduct.push(false)
//                                 }
//                             } else {
//                                 // หาก `list_products_id` เป็น `0` หรือมี `productId` อยู่ในนั้น จะเป็น True
//                                 const isPresent = list_products_id.includes(0) || list_products_id.includes(i.products_plans_id);
//                                 statusProduct.push(isPresent)
//                             }
//                         }
//                     }
//                     if (data.length > 0) {
//                         if (list_products_id_JTR.length > 0) {
//                             const dataJTR = []
//                             for (const item of data) {
//                                 let sql = `
//                                 SELECT 
//                                     products_id
//                                 FROM products_plans
//                                 WHERE products_plans_id = ?`;
//                                 const [data] = await pool.query(sql, [item]);
//                                 dataJTR.push(data[0].products_id)
//                             }
//                             // ตรวจสอบว่า ทุกค่าใน `list_products_id` ต้องมีอยู่ใน `data`
//                             const isPresent = list_products_id_JTR.every(id => dataJTR.includes(id));
//                             statusProduct.push(isPresent)
//                         } else {
//                             // ตรวจสอบว่า ทุกค่าใน `list_products_id` ต้องมีอยู่ใน `data`
//                             const isPresent = list_products_id.every(id => data.includes(id));
//                             statusProduct.push(isPresent)
//                         }
//                     }
//                 } else {
//                     statusProduct.push(false)
//                 }
//             } else if (NoProduct.length > 0) {
//                 // console.log(5.2)
//                 for (const ii of NoProduct) {
//                     let sql = `
//                     SELECT
//                         products_id,
//                         products_plans_id
//                     FROM list_products
//                     WHERE list_products_id = ?`;
//                     const [data] = await pool.query(sql, [ii.list_products_id]);
//                     if (data[0].products_plans_id == 0) {
//                         let sql = `
//                         SELECT 
//                             products_plans_id
//                         FROM products_plans
//                         WHERE products_id = ?`;
//                         const [data1] = await pool.query(sql, [data[0].products_id]);
//                         for (const item of data1) {
//                             No_products_id.push(item.products_plans_id)
//                         }
//                     } else {
//                         No_products_id.push(data[0].products_plans_id)
//                     }
//                 }
//                 if (body.length > 0) {
//                     const data = []
//                     for (const item of body) {
//                         for (const i of item.basket_product_type) {
//                             if (coupon.discount_type === 5) {
//                                 if (body.length > 1) {
//                                     data.push(i.products_plans_id)
//                                 } else {
//                                     statusProduct.push(false)
//                                 }
//                             } else {
//                                 // หาก `list_products_id` เป็น `0` หรือมี `productId` อยู่ในนั้น จะเป็น True
//                                 const isPresent = No_products_id.includes(0) || !No_products_id.includes(i.products_plans_id);
//                                 statusProduct.push(isPresent)
//                                 // console.log("isPresent: ",isPresent)
//                             }
//                         }
//                     }
//                     if (data.length > 0) {
//                         // ตรวจสอบว่า ทุกค่าใน `list_products_id` ไม่มีอยู่ใน `data`
//                         const isPresent = No_products_id.every(id => !data.includes(id));
//                         statusProduct.push(isPresent)
//                     }
//                 } else {
//                     statusProduct.push(false)
//                 }
//             } else {
//                 // console.log(5.3)
//                 statusProduct.push(true)
//             }
//             // เช็ค statusProduct ว่าเป็น true ทั้งหมดรึไหม่
//             const allTrue = statusProduct.every(status => status === true);
//             if (allTrue == true) {
//                 // console.log("totalData: ",totalData)
//                 totalData.push({ basket_product_type_id: basket_product_type_id, coupon: coupon })
//                 // console.log("totalData: ",totalData)
//                 return totalData;
//             } else {
//                 return false;
//             }
//             // แบบ รายสินค้า ----------------------------
//         } else {
//             let userID = []
//             let totalData = []
//             let statusProduct = []
//             let list_products_id = []
//             let No_products_id = []
//             let sql = `
//             SELECT 
//                 *
//             FROM coupons_products
//             WHERE coupons_id = ?`;
//             const [UserProduct] = await pool.query(sql, [coupon.coupons_id]);
//             let sqlNoProduct = `
//             SELECT 
//                 *
//             FROM coupons_products_no
//             WHERE coupons_id = ?`;
//             const [NoProduct] = await pool.query(sqlNoProduct, [coupon.coupons_id]);
//             if (UserProduct.length > 0) {
//                 // console.log("UserProduct: ",1)
//                 for (const ii of UserProduct) {
//                     let sql = `
//                     SELECT
//                         products_id,
//                         products_plans_id
//                     FROM list_products
//                     WHERE list_products_id = ?`;
//                     const [data] = await pool.query(sql, [ii.list_products_id]);
//                     if (data[0].products_plans_id == 0) {
//                         let sql = `
//                         SELECT 
//                             products_plans_id
//                         FROM products_plans
//                         WHERE products_id = ?`;
//                         const [data1] = await pool.query(sql, [data[0].products_id]);
//                         for (const item of data1) {
//                             list_products_id.push(item.products_plans_id)
//                         }
//                     } else {
//                         list_products_id.push(data[0].products_plans_id)
//                     }
//                 }
//                 if (body.length > 0) {
//                     for (const item of body) {
//                         for (const i of item.basket_product_type) {
//                             const sumPrice = i.price * i.count
//                             if (coupon.limit_product <= i.count || coupon.limit_product == null) {
//                                 if (coupon.minimum_order <= sumPrice && coupon.maximum_order >= sumPrice) {
//                                     let array_status_checkbox = coupon.status_checkbox.split(',').map(Number);
//                                     let promotion_start = 1
//                                     if (array_status_checkbox[1] === 2) {
//                                         let sql = `
//                                         SELECT
//                                             products.products_id,
//                                             promotion_start_date,
//                                             promotion_start_time,
//                                             promotion_end_date,
//                                             promotion_end_time
//                                         FROM products
//                                         INNER JOIN products_plans ON products.products_id = products_plans.products_id
//                                         WHERE products_plans.products_plans_id = ?`;
//                                         const [promotion] = await pool.query(sql, [i.products_plans_id]);
//                                         if (promotion[0].promotion_start_date != null) {
//                                             promotion_start = 0
//                                         }
//                                     }
//                                     if (promotion_start === 1) {
//                                         // หาก `list_products_id` เป็น `0` หรือมี `productId` อยู่ในนั้น จะเป็น True
//                                         const isPresent = list_products_id.includes(0) || list_products_id.includes(i.products_plans_id);
//                                         statusProduct.push(isPresent)
//                                         if (isPresent == true) {
//                                             // totalData.push({basket_product_type_id: i.basket_product_type_id, coupon: coupon})
//                                             userID.push(i.basket_product_type_id)
//                                         }
//                                     }
//                                 }
//                             }
//                         }
//                     }
//                     if (userID.length > 0) {
//                         totalData.push({ basket_product_type_id: userID, coupon: coupon })
//                     }
//                 } else {
//                     statusProduct.push(false)
//                 }
//             } else if (NoProduct.length > 0) {
//                 // console.log("NoProduct: ",2)
//                 for (const ii of NoProduct) {
//                     let sql = `
//                     SELECT
//                         products_id,
//                         products_plans_id
//                     FROM list_products
//                     WHERE list_products_id = ?`;
//                     const [data] = await pool.query(sql, [ii.list_products_id]);
//                     if (data[0].products_plans_id == 0) {
//                         let sql = `
//                         SELECT 
//                             products_plans_id
//                         FROM products_plans
//                         WHERE products_id = ?`;
//                         const [data1] = await pool.query(sql, [data[0].products_id]);
//                         for (const item of data1) {
//                             No_products_id.push(item.products_plans_id)
//                         }
//                     } else {
//                         No_products_id.push(data[0].products_plans_id)
//                     }
//                 }
//                 if (body.length > 0) {
//                     for (const item of body) {
//                         for (const i of item.basket_product_type) {
//                             const sumPrice = i.price * i.count
//                             if (coupon.limit_product <= i.count || coupon.limit_product == null) {
//                                 if (coupon.minimum_order <= sumPrice && coupon.maximum_order >= sumPrice) {
//                                     let array_status_checkbox = coupon.status_checkbox.split(',').map(Number);
//                                     let promotion_start = 1
//                                     if (array_status_checkbox[1] === 2) {
//                                         let sql = `
//                                         SELECT
//                                             products.products_id,
//                                             promotion_start_date,
//                                             promotion_start_time,
//                                             promotion_end_date,
//                                             promotion_end_time
//                                         FROM products
//                                         INNER JOIN products_plans ON products.products_id = products_plans.products_id
//                                         WHERE products_plans.products_plans_id = ?`;
//                                         const [promotion] = await pool.query(sql, [i.products_plans_id]);
//                                         if (promotion[0].promotion_start_date != null) {
//                                             promotion_start = 0
//                                         }
//                                     }
//                                     if (promotion_start === 1) {
//                                         // หาก `list_products_id` เป็น `0` หรือมี `productId` อยู่ในนั้น จะเป็น True
//                                         const isPresent = No_products_id.includes(0) || !No_products_id.includes(i.products_plans_id);
//                                         // console.log("isPresent: ",isPresent)
//                                         statusProduct.push(isPresent)
//                                         if (isPresent == true) {
//                                             userID.push(i.basket_product_type_id)
//                                             // totalData.push({basket_product_type_id: i.basket_product_type_id, coupon: coupon})
//                                         }
//                                     }

//                                 }
//                             }
//                         }
//                     }
//                     if (userID.length > 0) {
//                         totalData.push({ basket_product_type_id: userID, coupon: coupon })
//                     }
//                 } else {
//                     statusProduct.push(false)
//                 }
//             } else {
//                 if (body.length > 0) {
//                     for (const item of body) {
//                         for (const i of item.basket_product_type) {
//                             const sumPrice = i.price * i.count
//                             if (coupon.limit_product <= i.count || coupon.limit_product == null) {
//                                 if (coupon.minimum_order <= sumPrice && coupon.maximum_order >= sumPrice) {
//                                     //------------------------status_checkbox----------------------------
//                                     let array_status_checkbox = coupon.status_checkbox.split(',').map(Number);
//                                     let promotion_start = 1
//                                     if (array_status_checkbox[1] === 2) {
//                                         if (promotion_start) {
//                                             let sql = `
//                                         SELECT
//                                             products.products_id,
//                                             promotion_start_date,
//                                             promotion_start_time,
//                                             promotion_end_date,
//                                             promotion_end_time
//                                         FROM products
//                                         INNER JOIN products_plans ON products.products_id = products_plans.products_id
//                                         WHERE products_plans.products_plans_id = ?`;
//                                             // console.log("products_plans_id: ",i.products_plans_id)
//                                             const [promotion] = await pool.query(sql, [i.products_plans_id]);
//                                             if (promotion[0].promotion_start_date != null) {
//                                                 promotion_start = 0
//                                             }
//                                         }
//                                     }
//                                     if (promotion_start === 1) {
//                                         let isPresent = true
//                                         statusProduct.push(isPresent)
//                                         if (isPresent == true) {
//                                             userID.push(i.basket_product_type_id)
//                                             // totalData.push({basket_product_type_id: i.basket_product_type_id, coupon: coupon})
//                                         }
//                                     }

//                                 }
//                             }
//                         }
//                     }
//                     if (userID.length > 0) {
//                         totalData.push({ basket_product_type_id: userID, coupon: coupon })
//                     }
//                 } else {
//                     statusProduct.push(false)
//                 }
//             }
//             if (totalData.length > 0) {
//                 return totalData;
//             } else {
//                 return false;
//             }
//         }
//     } catch (error) {
//         console.error("Error checking expired coupons:", error);
//         throw error; // ส่งต่อข้อผิดพลาดถ้าจำเป็น
//     }
// }
// const couponController = {
//     getCoponList: async (req, res) => {
//         try {
//             const userID = req.params.userID
//             let data = []
//             if (userID == 0) {
//                 // data = await prisma.coupons.findMany({
//                 //     where: {
//                 //         status: parseInt(1),
//                 //         status_to_home: parseInt(1)
//                 //     }
//                 // });

//                 // -- เงื่อนไขเริ่มต้น: ต้องถึงหรือผ่านวันที่และเวลาเริ่มต้นแล้ว
//                 // (coupon_start_date < CURDATE() OR 
//                 // (coupon_start_date = CURDATE() AND coupon_start_time <= CURTIME()))
//                 // -- เงื่อนไขสิ้นสุด: ยังไม่หมดอายุ
//                 // AND coupon_end_date >= CURDATE()
//                 // AND coupon_end_time >= CURTIME()

//                 let sql = `
//                 SELECT 
//                      *
//                 FROM coupons
//                 INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
//                 WHERE
//                     CONCAT(coupon_start_date, ' ', coupon_start_time) < NOW()
//                     AND CONCAT(coupon_end_date, ' ', coupon_end_time) > NOW()
//                     AND special_coupon = 1 
//                     AND status = 1
//                     AND status_to_home = 1`;
//                 const [coupon] = await pool.query(sql);
//                 data = [...coupon]
//             } else {
//                 const coponUser = await prisma.users_applications_coupons.findMany({
//                     where: {
//                         users_applications_id: parseInt(userID)
//                     }
//                 });
//                 let sql = `
//                 SELECT 
//                     coupons.*,
//                     coupon_type.id,
//                     coupon_type.name,
//                     coupon_end_time 
//                 FROM coupons
//                 INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
//                 WHERE
//                 CONCAT(coupon_start_date, ' ', coupon_start_time) < NOW()
//                 AND CONCAT(coupon_end_date, ' ', coupon_end_time) > NOW()
//                 AND special_coupon = 1 
//                 AND status = 1
//                 AND status_to_home = 1`;
//                 const [coupon] = await pool.query(sql);

//                 // สร้าง Set ของ coupons_id ที่มาจาก coponUser เพื่อใช้ในการตรวจสอบ
//                 const coponUserIds = new Set(coponUser.map(item => item.coupons_id));
//                 // กรองเอาข้อมูลจาก coupon (ข้อมูลที่ไม่เหมือนกัน)
//                 const MismatchingCoupons = coupon.filter(item => !coponUserIds.has(item.coupons_id));
//                 // กรองเอาข้อมูลจาก coupon (ข้อมูลที่เหมือนกัน)
//                 const matchingCoupons = coupon.filter(item => coponUserIds.has(item.coupons_id));
//                 // ข้อมูลเหมือนกัน
                
//                 const formatCoupon = (item, statusUse) => ({
//                     coupons_id: item.coupons_id,
//                     coupon_name: item.coupon_name,
//                     discount_type: item.discount_type,
//                     discount_type_name: item.name,
//                     discount_amount: item.discount_amount,
//                     coupon_start_date: item.coupon_start_date,
//                     coupon_start_time: item.coupon_start_time,
//                     coupon_end_date: item.coupon_end_date,
//                     coupon_end_time: item.coupon_end_time,
//                     limit_per_coupon: item.limit_per_coupon,
//                     limit_per_person: item.limit_per_person,
//                     limit_product: item.limit_product,
//                     remaining_coupons: item.remaining_coupons,
//                     maximum_order: item.maximum_order,
//                     minimum_order: item.minimum_order,
//                     detail: item.detail,
//                     status_checkbox: item.status_checkbox,
//                     special_coupon: item.special_coupon,
//                     status: item.status,
//                     statusUse: statusUse,
//                     created_at: item.created_at,
//                     updated_at: item.updated_at
//                 });
//                 data = [
//                     ...matchingCoupons.map(item => formatCoupon(item, 1)),
//                     ...MismatchingCoupons.map(item => formatCoupon(item, 0))
//                 ];
//             }
//             data.sort((a, b) => new Date(a.coupon_start_date) - new Date(b.coupon_start_date));
//             if (!data || data.length < 0) {
//                 return res.status(404).json({ success: false, error: "No data found" });
//             } else {
//                 return res.status(200).json({ success: true, message: "Successfully", data: data, totelData: data.length });
//             }
//         } catch (error) {
//             console.error("Error executing query:", error);
//             return res.status(500).json({ error: "Internal server error : ", error });
//         }
//     },
//     getCoponUser: async (req, res) => {
//         try {
//             req.sessionStore.get(req.sessionID, async (err, sessionData) => {
//                 if (err) {
//                     console.error("Error accessing session:", err);
//                     return res.status(500).json({ "Internal server error": err });
//                 }
//                 if (!sessionData) {
//                     return res.status(404).json("Session not found");
//                 }

//                 const userID = sessionData.profile_id
//                 const [rows] = await pool.query(`
//                     DELETE users_applications_coupons
//                     FROM users_applications_coupons
//                     INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
//                     WHERE
//                     CONCAT(coupon_end_date, ' ', coupon_end_time) < NOW()
//                     AND users_applications_coupons.users_applications_id = ? 
//                 `, [userID]);
                
//                 let sql = `
//                     SELECT 
//                         coupons.coupons_id,
//                         coupons.discount_type,
//                         coupon_type.name AS discount_type_name,
//                         coupon_name,
//                         coupons.discount_amount,
//                         coupons.max_discount,
//                         coupons.coupon_start_date,
//                         coupons.coupon_start_time,
//                         coupons.coupon_end_date,
//                         coupons.coupon_end_time,
//                         coupons.limit_per_coupon,
//                         coupons.limit_per_person,
//                         coupons.limit_product,
//                         coupons.remaining_coupons,
//                         coupons.maximum_order,
//                         coupons.minimum_order,
//                         coupons.detail,
//                         coupons.status_checkbox,
//                         coupons.type_esim,
//                         coupons.special_coupon,
//                         coupons.status,
//                         coupons.created_at,
//                         coupons.updated_at
//                     FROM users_applications_coupons
//                     INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
//                     INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
//                     WHERE users_applications_coupons.users_applications_id = ? 
//                     AND coupons.status = ? 
//                     `;
//                 const [data] = await pool.query(sql, [userID, 1]);
//                 if (!data || data.length == 0) {
//                     return res.status(404).json({ success: false, error: "No data found" });
//                 } else {
//                     return res.status(200).json({ success: true, message: "Successfully", data: data, totelData: data.length });
//                 }
//             })
//         } catch (error) {
//             console.error("Error executing query:", error);
//             return res.status(500).json({ error: "Internal server error : ", error });
//         }
//     },
//     getCoponID: async (req, res) => {
//         try {
//             const id = req.params.id;
//             const name = req.params.name;
//             const data = await prisma.coupons.findUnique({
//                 where: {
//                     coupons_id: parseInt(id)
//                 }
//             });
//             if (!data || data.length == 0) {
//                 return res.status(404).json({ success: false, error: "No data found" });
//             } else {
//                 return res.status(200).json({ success: true, message: "Successfully", data: data, totelData: data.length });
//             }
//         } catch (error) {
//             console.error("Error executing query:", error);
//             return res.status(500).json({ error: "Internal server error : ", error });
//         }
//     },
//     getSearch: async (req, res) => {
//         try {

//             req.sessionStore.get(req.sessionID, async (err, sessionData) => {
//                 if (err) {
//                     console.error("Error accessing session:", err);
//                     return res.status(500).json({ "Internal server error": err });
//                 }
//                 if (!sessionData) {
//                     return res.status(404).json("Session not found");
//                 }
//                 const userID = sessionData.profile_id;
//                 const name = req.body.name;
//                 const row = await prisma.coupons.findFirst({
//                     select: {
//                         coupons_id: true,
//                     },
//                     where: {
//                         coupon_name: name,
//                     },
//                 });

//                 let data = ""
//                 let sql = `
//             SELECT 
//                 *
//             FROM users_applications_coupons
//             WHERE users_applications_id = ? AND coupons_id = ?`;
//                 const [userCopon] = await pool.query(sql, [userID, row.coupons_id]);
//                 if (userCopon.length == 0) {
//                     const copon = await prisma.coupons.findFirst({
//                         where: {
//                             coupons_id: parseFloat(row.coupons_id)
//                         }
//                     })
//                     if (copon) {
//                         if (copon.remaining_coupons > 0 || copon.remaining_coupons == null) {
//                             data = await prisma.users_applications_coupons.create({
//                                 data: {
//                                     users_applications_id: parseFloat(userID),
//                                     coupons_id: parseFloat(row.coupons_id)
//                                 }
//                             });
//                             update = await prisma.coupons.update({
//                                 where: {
//                                     coupons_id: parseFloat(row.coupons_id)
//                                 },
//                                 data: {
//                                     remaining_coupons: copon.remaining_coupons - 1
//                                 }
//                             });
//                         } else {
//                             return res.status(200).json({ success: false, error: "คูปองหมดแล้ว" });
//                         }
//                     } else {
//                         return res.status(200).json({ success: false, error: "ไม่พบคูปองในระบบ" });
//                     }
//                 }
//                 if (!data || data.length == 0) {
//                     return res.status(200).json({ success: false, error: "คุณเก็บคูปองเรียบร้อยแล้ว" });
//                 } else {
//                     return res.status(200).json({ success: true, message: "คุณเก็บคูปองสำเร็จแล้ว", data: data, totelData: data.length });
//                 }
//             })
//         } catch (error) {
//             console.error("Error executing query:", error);
//             return res.status(500).json({ error: "Internal server error : ", error });
//         }
//     },
//     addCopons: async (req, res) => {
//         try {
//             req.sessionStore.get(req.sessionID, async (err, sessionData) => {
//                 if (err) {
//                     console.error("Error accessing session:", err);
//                     return res.status(500).json({ "Internal server error": err });
//                 }
//                 if (!sessionData) {
//                     return res.status(404).json("Session not found");
//                 }
//                 const body = req.body
//                 const userID = sessionData.profile_id;
//                 // const userID = 71
//                 // console.log("userID: ",userID)
//                 // console.log("body: ",body)
//                 let data = ""
//                 let sql = `
//                 SELECT 
//                     *
//                 FROM users_applications_coupons
//                 WHERE users_applications_id = ? AND coupons_id = ?`;
//                 const [userCopon] = await pool.query(sql, [userID, body.coupons_id]);
//                 if (userCopon && userCopon.length == 0) {
//                     const copon = await prisma.coupons.findFirst({
//                         where: {
//                             coupons_id: parseFloat(body.coupons_id)
//                         }
//                     })
//                     if (copon) {
//                         if (copon.remaining_coupons > 0 || copon.remaining_coupons == null) {
//                             data = await prisma.users_applications_coupons.create({
//                                 data: {
//                                     users_applications_id: parseFloat(userID),
//                                     coupons_id: parseFloat(body.coupons_id)
//                                 }
//                             });
//                             update = await prisma.coupons.update({
//                                 where: {
//                                     coupons_id: parseFloat(body.coupons_id)
//                                 },
//                                 data: {
//                                     remaining_coupons: copon.remaining_coupons - 1
//                                 }
//                             });
//                         } else {
//                             return res.status(404).json({ success: false, error: "คูปองหมดแล้ว" });
//                         }
//                     } else {
//                         return res.status(404).json({ success: false, error: "ไม่พบคูปองในระบบ" });
//                     }
//                 }
//                 if (!data || data.length == 0) {
//                     return res.status(404).json({ success: false, error: "คุณได้หยิบคูปองแล้ว" });
//                 } else {
//                     return res.status(200).json({ success: true, message: "สำเร็จ", data: data, totelData: data.length });
//                 }
//             })
//         } catch (error) {
//             console.error("Error executing query:", error);
//             return res.status(500).json({ error: "Internal server error : ", error });
//         }
//     },
//     getCoponUserMoblie: async (req, res) => {
//         try {
//             let authHeader = req.headers["authorization"];
//             // Check if authorization header is provided
//             if (!authHeader || !authHeader.startsWith("Bearer ")) {
//                 return res
//                     .status(401)
//                     .json({ error: "Unauthorized: No token provided" });
//             }
//             // Remove "Bearer " from the token
//             let token_key = authHeader.replace("Bearer ", "");
//             // Verify JWT token
//             let decoded;
//             try {
//                 decoded = jwt.verify(token_key, process.env.SECRETKEY);
//             } catch (err) {
//                 return res
//                     .status(400)
//                     .json({
//                         error: "Token has expired or is invalid. Please try again.",
//                     });
//             }
//             const userID = decoded.profile_id
//             const data = await prisma.users_applications_coupons.findMany({
//                 where: {
//                     users_applications_id: parseInt(userID)
//                 },
//                 include: {
//                     coupons: true
//                 }
//             });
//             if (!data || data.length == 0) {
//                 return res.status(404).json({ success: false, error: "No data found" });
//             } else {
//                 return res.status(200).json({ success: true, message: "Successfully", data: data, totelData: data.length });
//             }
//         } catch (error) {
//             console.error("Error executing query:", error);
//             return res.status(500).json({ error: "Internal server error : ", error });
//         }
//     },
//     addCoponsMoblie: async (req, res) => {
//         try {
//             let authHeader = req.headers["authorization"];
//             // Check if authorization header is provided
//             if (!authHeader || !authHeader.startsWith("Bearer ")) {
//                 return res
//                     .status(401)
//                     .json({ error: "Unauthorized: No token provided" });
//             }
//             // Remove "Bearer " from the token
//             let token_key = authHeader.replace("Bearer ", "");
//             // Verify JWT token
//             let decoded;
//             try {
//                 decoded = jwt.verify(token_key, process.env.SECRETKEY);
//             } catch (err) {
//                 return res
//                     .status(400)
//                     .json({
//                         error: "Token has expired or is invalid. Please try again.",
//                     });
//             }
//             const body = req.body
//             const userID = decoded.profile_id;
//             // const userID = 31
//             // console.log("userID: ",userID)
//             let data = ""
//             const copon = await prisma.users_applications_coupons.findFirst({
//                 where: {
//                     users_applications_id: parseFloat(userID),
//                     coupons_id: parseFloat(body.coupons_id)
//                 }
//             })
//             if (!copon) {
//                 const copon2 = await prisma.coupons.findFirst({
//                     where: {
//                         coupons_id: parseFloat(body.coupons_id)
//                     }
//                 })
//                 // console.log("copon2: ",copon2)
//                 if (copon2) {
//                     if (copon2.remaining_coupons > 0) {
//                         data = await prisma.users_applications_coupons.create({
//                             data: {
//                                 users_applications_id: parseFloat(userID),
//                                 coupons_id: parseFloat(body.coupons_id)
//                             }
//                         });
//                         update = await prisma.coupons.update({
//                             where: {
//                                 coupons_id: parseFloat(body.coupons_id)
//                             },
//                             data: {
//                                 remaining_coupons: copon2.remaining_coupons - 1
//                             }
//                         });
//                     } else {
//                         return res.status(404).json({ success: false, error: "คูปองหมดแล้ว" });
//                     }
//                 } else {
//                     return res.status(404).json({ success: false, error: "This coupon was not found" });
//                 }
//             }
//             if (!data || data.length == 0) {
//                 return res.status(404).json({ success: false, error: "This coupon already exists" });
//             } else {
//                 return res.status(200).json({ success: true, message: "Successfully", data: data, totelData: data.length });
//             }
//         } catch (error) {
//             console.error("Error executing query:", error);
//             return res.status(500).json({ error: "Internal server error : ", error });
//         }
//     },
//     checkCoupon: async (req, res) => {
//         try {
//             req.sessionStore.get(req.sessionID, async (err, sessionData) => {
//                 if (err) {
//                     console.error("Error accessing session:", err);
//                     return res.status(500).json({ "Internal server error": err });
//                 }
//                 if (!sessionData) {
//                     return res.status(404).json("Session not found");
//                 }
//                 const body = req.body
//                 const userID = sessionData.profile_id;
//                 let data = []
//                 let dataCheck = []
//                 let sql = `
//                 SELECT 
//                     users_applications_coupons.users_applications_coupons_id,
//                     users_applications_coupons.users_applications_id,
//                     users_applications_coupons.coupons_id,
//                     users_applications_coupons.used_at,
//                     users_applications_coupons.usage,
//                     users_applications_coupons.status,
//                     users_applications_coupons.created_at AS user_coupon_created_at,
//                     users_applications_coupons.updated_at AS user_coupon_updated_at,
//                     coupons.coupons_id AS coupons_coupons_id,
//                     coupons.coupon_name,
//                     coupons.discount_type,
//                     coupon_type.name AS discount_name,
//                     coupons.discount_amount,
//                     coupons.max_discount,
//                     coupons.coupon_start_date,
//                     coupons.coupon_start_time,
//                     coupons.coupon_end_date,
//                     coupons.coupon_end_time,
//                     coupons.limit_per_coupon,
//                     coupons.limit_per_person,
//                     coupons.limit_product,
//                     coupons.remaining_coupons,
//                     coupons.maximum_order,
//                     coupons.minimum_order,
//                     coupons.detail,
//                     coupons.status_checkbox,
//                     coupons.status AS coupons_status,
//                     coupons.created_at AS coupon_created_at,
//                     coupons.updated_at AS coupon_updated_at
//                 FROM users_applications_coupons
//                 INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
//                 INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
//                 WHERE users_applications_coupons.users_applications_id = ?`;
//                 const [row] = await pool.query(sql, [userID]);
//                 const select = []
//                 for (const item of row) {
//                     select.push({
//                         users_applications_coupons_id: item.users_applications_coupons_id,
//                         users_applications_id: item.users_applications_id,
//                         coupons_id: item.coupons_id,
//                         used_at: item.used_at,
//                         usage: item.usage,
//                         status: item.status,
//                         created_at: item.user_coupon_created_at,
//                         updated_at: item.user_coupon_updated_at,
//                         coupons: {
//                             coupons_id: item.coupons_coupons_id,
//                             coupon_name: item.coupon_name,
//                             discount_type: item.discount_type,
//                             discount_name: item.discount_name,
//                             discount_amount: item.discount_amount,
//                             max_discount: item.max_discount,
//                             coupon_start_date: item.coupon_start_date,
//                             coupon_start_time: item.coupon_start_time,
//                             coupon_end_date: item.coupon_end_date,
//                             coupon_end_time: item.coupon_end_time,
//                             limit_per_coupon: item.limit_per_coupon,
//                             limit_per_person: item.limit_per_person,
//                             limit_product: item.limit_product,
//                             remaining_coupons: item.remaining_coupons,
//                             maximum_order: item.maximum_order,
//                             minimum_order: item.minimum_order,
//                             detail: item.detail,
//                             status_checkbox: item.status_checkbox,
//                             status: item.coupons_status,
//                             created_at: item.coupon_created_at,
//                             updated_at: item.coupon_updated_at
//                         }
//                     })
//                 }
//                 const coupon = select
//                 if (coupon.length > 0) {
//                     for (const item of coupon) {
//                         if (item.coupons.status == 1) {
//                             const totalCoupon = await checkExpiration(item, body);
//                             if (totalCoupon) {
//                                 dataCheck.push(totalCoupon)
//                             }
//                         } else {
//                             if (item.users_applications_coupons_id) {
//                                 const sqlUpdate = 'UPDATE users_applications_coupons SET status = ? WHERE users_applications_coupons_id = ?';
//                                 const value = [0, item.users_applications_coupons_id];
//                                 await pool.query(sqlUpdate, value);
//                             }
//                         }
//                     }
//                 }
//                 if (dataCheck.length > 0) {
//                     for (const item of dataCheck) {
//                         for (const i of item) {
//                             // Check Date
//                             const bangkokOffset = 7 * 60; // Bangkok is UTC+7
//                             let startDate = new Date(new Date(i.coupon.coupon_start_date).getTime() + (bangkokOffset * 60 * 1000));
//                             let endDate = new Date(new Date(i.coupon.coupon_end_date).getTime() + (bangkokOffset * 60 * 1000));
//                             startDate = startDate.toISOString().split('T')[0];
//                             endDate = endDate.toISOString().split('T')[0];
//                             const group_product = await prisma.coupons_group_product.findMany({
//                                 where: {
//                                     coupons_id: parseInt(i.coupon.coupons_id), // เงื่อนไขการค้นหา
//                                 },
//                                 select: {
//                                     main_categories: {
//                                         select: {
//                                             main_categories_id: true,
//                                             name: true,
//                                         },
//                                     },
//                                 },
//                             });
//                             const checkboxID = i.coupon.status_checkbox.split(',').map(id => parseInt(id.trim(), 10));
//                             const [checkbox] = await pool.query(`
//                               SELECT 
//                                 id,
//                                 name
//                               FROM coupon_checkbox
//                               WHERE id IN (?)`, [checkboxID]);
//                             data.push({
//                                 basket_product_type_id: i.basket_product_type_id,
//                                 coupon: {
//                                     coupons_id: i.coupon.coupons_id,
//                                     coupon_name: i.coupon.coupon_name,
//                                     category_id: i.coupon.category_id,
//                                     discount_type: i.coupon.discount_type,
//                                     discount_name: i.coupon.discount_name,
//                                     discount_amount: i.coupon.discount_amount,
//                                     max_discount: i.coupon.max_discount,
//                                     coupon_start_date: startDate,
//                                     coupon_start_time: i.coupon.coupon_start_time,
//                                     coupon_end_date: endDate,
//                                     coupon_end_time: i.coupon.coupon_end_time,
//                                     limit_per_coupon: i.coupon.limit_per_coupon,
//                                     limit_per_person: i.coupon.limit_per_person,
//                                     limit_product: i.coupon.limit_product,
//                                     remaining_coupons: i.coupon.remaining_coupons,
//                                     maximum_order: i.coupon.maximum_order,
//                                     minimum_order: i.coupon.minimum_order,
//                                     detail: i.coupon.detail,
//                                     group_product: group_product,
//                                     status_checkbox: checkbox,
//                                     status: i.coupon.status,
//                                     created_at: i.coupon.created_at,
//                                     updated_at: i.coupon.updated_at
//                                 },
//                                 is_operational: i.is_operational
//                             })
//                         }
//                     }
//                 } else {
//                     data.push({ message: "ไม่มีคูปองที่ใช้งานได้" })
//                 }

//                 if (!data || data.length == 0) {
//                     return res.status(404).json({ success: false, error: "No data found" });
//                 } else {
//                     return res.status(200).json({ success: true, message: "Successfully", data: data, total: data.length });
//                 }
//             })
//         } catch (error) {
//             console.error("Error executing query:", error);
//             return res.status(500).json({ error: "Internal server error : ", error });
//         }
//     },
//     checkCouponID: async (req, res) => {
//         try {
//             req.sessionStore.get(req.sessionID, async (err, sessionData) => {
//                 if (err) {
//                     console.error("Error accessing session:", err);
//                     return res.status(500).json({ "Internal server error": err });
//                 }
//                 if (!sessionData) {
//                     return res.status(404).json("Session not found");
//                 }
//                 const body = req.body
//                 const userID = sessionData.profile_id;
//                 // const userID = 31;
//                 let data = []
//                 let dataCheck = []
//                 let sql = `
//                 SELECT 
//                     users_applications_coupons.users_applications_coupons_id,
//                     users_applications_coupons.users_applications_id,
//                     users_applications_coupons.coupons_id,
//                     users_applications_coupons.used_at,
//                     users_applications_coupons.usage,
//                     users_applications_coupons.created_at AS user_coupon_created_at,
//                     users_applications_coupons.updated_at AS user_coupon_updated_at,
//                     coupons.coupons_id AS coupons_coupons_id,
//                     coupons.coupon_name,
//                     coupons.discount_type,
//                     coupon_type.name AS discount_name,
//                     coupons.discount_amount,
//                     coupons.max_discount,
//                     coupons.coupon_start_date,
//                     coupons.coupon_start_time,
//                     coupons.coupon_end_date,
//                     coupons.coupon_end_time,
//                     coupons.limit_per_coupon,
//                     coupons.limit_per_person,
//                     coupons.limit_product,
//                     coupons.remaining_coupons,
//                     coupons.maximum_order,
//                     coupons.minimum_order,
//                     coupons.detail,
//                     coupons.status_checkbox,
//                     coupons.status AS coupons_status,
//                     coupons.created_at AS coupon_created_at,
//                     coupons.updated_at AS coupon_updated_at
//                 FROM users_applications_coupons
//                 INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
//                 INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
//                 WHERE users_applications_coupons.users_applications_id = ? AND coupons.coupon_name = ?`;
//                 const [row] = await pool.query(sql, [userID, body.coupon_name]);
//                 // console.log("row-1.1",row)
//                 const select = []
//                 if (row.length > 0) {
//                     for (const item of row) {
//                         select.push({
//                             users_applications_coupons_id: item.users_applications_coupons_id,
//                             users_applications_id: item.users_applications_id,
//                             coupons_id: item.coupons_id,
//                             used_at: item.used_at,
//                             usage: item.usage,
//                             status: item.status,
//                             created_at: item.user_coupon_created_at,
//                             updated_at: item.user_coupon_updated_at,
//                             coupons: {
//                                 coupons_id: item.coupons_coupons_id,
//                                 coupon_name: item.coupon_name,
//                                 discount_type: item.discount_type,
//                                 discount_name: item.discount_name,
//                                 discount_amount: item.discount_amount,
//                                 max_discount: item.max_discount,
//                                 coupon_start_date: item.coupon_start_date,
//                                 coupon_start_time: item.coupon_start_time,
//                                 coupon_end_date: item.coupon_end_date,
//                                 coupon_end_time: item.coupon_end_time,
//                                 limit_per_coupon: item.limit_per_coupon,
//                                 limit_per_person: item.limit_per_person,
//                                 limit_product: item.limit_product,
//                                 remaining_coupons: item.remaining_coupons,
//                                 maximum_order: item.maximum_order,
//                                 minimum_order: item.minimum_order,
//                                 detail: item.detail,
//                                 status_checkbox: item.status_checkbox,
//                                 status: item.coupons_status,
//                                 created_at: item.coupon_created_at,
//                                 updated_at: item.coupon_updated_at
//                             }
//                         })
//                     }
//                 } else {
//                     let sql = `
//                     SELECT
//                         coupons.coupons_id AS coupons_coupons_id,
//                         coupons.coupon_name,
//                         coupons.discount_type,
//                         coupon_type.name AS discount_name,
//                         coupons.discount_amount,
//                         coupons.max_discount,
//                         coupons.coupon_start_date,
//                         coupons.coupon_start_time,
//                         coupons.coupon_end_date,
//                         coupons.coupon_end_time,
//                         coupons.limit_per_coupon,
//                         coupons.limit_per_person,
//                         coupons.limit_product,
//                         coupons.remaining_coupons,
//                         coupons.maximum_order,
//                         coupons.minimum_order,
//                         coupons.detail,
//                         coupons.status_checkbox,
//                         coupons.status AS coupons_status,
//                         coupons.created_at AS coupon_created_at,
//                         coupons.updated_at AS coupon_updated_at
//                     FROM coupons
//                     INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
//                     WHERE coupons.coupon_name = ?`;
//                     const [row2] = await pool.query(sql, [body.coupon_name]);
//                     if (row2.length > 0) {
//                         for (const item of row2) {
//                             // console.log("coupons_id: ", item.coupons_coupons_id)
//                             await pool.query(
//                                 `INSERT INTO users_applications_coupons (users_applications_id, coupons_id) VALUES (?, ?)`,
//                                 [userID, item.coupons_coupons_id]
//                             );
//                             select.push({
//                                 users_applications_coupons_id: null,
//                                 usage: 0,
//                                 coupons: {
//                                     coupons_id: item.coupons_coupons_id,
//                                     coupon_name: item.coupon_name,
//                                     discount_type: item.discount_type,
//                                     discount_name: item.discount_name,
//                                     discount_amount: item.discount_amount,
//                                     max_discount: item.max_discount,
//                                     coupon_start_date: item.coupon_start_date,
//                                     coupon_start_time: item.coupon_start_time,
//                                     coupon_end_date: item.coupon_end_date,
//                                     coupon_end_time: item.coupon_end_time,
//                                     limit_per_coupon: item.limit_per_coupon,
//                                     limit_per_person: item.limit_per_person,
//                                     limit_product: item.limit_product,
//                                     remaining_coupons: item.remaining_coupons,
//                                     maximum_order: item.maximum_order,
//                                     minimum_order: item.minimum_order,
//                                     detail: item.detail,
//                                     status_checkbox: item.status_checkbox,
//                                     status: item.coupons_status,
//                                     created_at: item.coupon_created_at,
//                                     updated_at: item.coupon_updated_at
//                                 }
//                             })
//                         }
//                     }
//                 }
//                 const coupon = select
//                 if (coupon.length > 0) {
//                     for (const item of coupon) {
//                         if (item.coupons.status == 1) {
//                             const totalCoupon = await checkExpiration(item, body.dataProduct);
//                             if (totalCoupon) {
//                                 // console.log("totalCoupon: ",totalCoupon)
//                                 // const coupons_id = totalCoupon[0].coupon.coupons_id
//                                 // if(item.users_applications_coupons_id == null && totalCoupon[0].is_operational == 1){
//                                 //     await pool.query(
//                                 //         `INSERT INTO users_applications_coupons (users_applications_id, coupons_id) VALUES (?, ?)`,
//                                 //         [userID, coupons_id]
//                                 //     );
//                                 // }
//                                 dataCheck.push(totalCoupon)
//                             }
//                         }
//                     }
//                 }
//                 if (dataCheck.length > 0) {
//                     for (const item of dataCheck) {
//                         for (const i of item) {
//                             const checkboxID = i.coupon.status_checkbox.split(',').map(id => parseInt(id.trim(), 10));
//                             const [checkbox] = await pool.query(`
//                               SELECT 
//                                 id,
//                                 name
//                               FROM coupon_checkbox
//                               WHERE id IN (?)`, [checkboxID]);
//                             data.push({
//                                 basket_product_type_id: i.basket_product_type_id,
//                                 coupon: {
//                                     coupons_id: i.coupon.coupons_id,
//                                     coupon_name: i.coupon.coupon_name,
//                                     discount_type: i.coupon.discount_type,
//                                     discount_name: i.coupon.discount_name,
//                                     discount_amount: i.coupon.discount_amount,
//                                     max_discount: i.coupon.max_discount,
//                                     coupon_start_date: i.coupon.coupon_start_date,
//                                     coupon_start_time: i.coupon.coupon_start_time,
//                                     coupon_end_date: i.coupon.coupon_end_date,
//                                     coupon_end_time: i.coupon.coupon_end_time,
//                                     limit_per_coupon: i.coupon.limit_per_coupon,
//                                     limit_per_person: i.coupon.limit_per_person,
//                                     limit_product: i.coupon.limit_product,
//                                     remaining_coupons: i.coupon.remaining_coupons,
//                                     maximum_order: i.coupon.maximum_order,
//                                     minimum_order: i.coupon.minimum_order,
//                                     detail: i.coupon.detail,
//                                     status_checkbox: checkbox,
//                                     status: i.coupon.status,
//                                     created_at: i.coupon.created_at,
//                                     updated_at: i.coupon.updated_at
//                                 },
//                                 is_operational: i.is_operational
//                             })
//                         }
//                     }
//                 } else {
//                     data.push({ success: false, message: "ไม่มีคูปองที่ใช้งานได้" })
//                 }

//                 if (!data || data.length == 0) {
//                     return res.status(404).json({ success: false, error: "No data found" });
//                 } else {
//                     return res.status(200).json({ success: true, message: "Successfully", data: data });
//                 }
//             })
//         } catch (error) {
//             console.error("Error executing query:", error);
//             return res.status(500).json({ error: "Internal server error : ", error });
//         }
//     },
//     checkCouponMoblie: async (req, res) => {
//         try {
//             let authHeader = req.headers["authorization"];
//             // Check if authorization header is provided
//             if (!authHeader || !authHeader.startsWith("Bearer ")) {
//                 return res
//                     .status(401)
//                     .json({ error: "Unauthorized: No token provided" });
//             }
//             // Remove "Bearer " from the token
//             let token_key = authHeader.replace("Bearer ", "");
//             // Verify JWT token
//             let decoded;
//             try {
//                 decoded = jwt.verify(token_key, process.env.SECRETKEY);
//             } catch (err) {
//                 return res
//                     .status(400)
//                     .json({
//                         error: "Token has expired or is invalid. Please try again.",
//                     });
//             }
//             // const body = req.body
//             const userID = decoded.profile_id
//             // console.log("userID :", userID);
//             // let data = []
//             // let dataCheck = []
//             // let sql = `
//             //     SELECT 
//             //         users_applications_coupons.users_applications_coupons_id,
//             //         users_applications_coupons.users_applications_id,
//             //         users_applications_coupons.coupons_id,
//             //         users_applications_coupons.used_at,
//             //         users_applications_coupons.usage,
//             //         users_applications_coupons.status,
//             //         users_applications_coupons.created_at AS user_coupon_created_at,
//             //         users_applications_coupons.updated_at AS user_coupon_updated_at,
//             //         coupons.coupons_id AS coupons_coupons_id,
//             //         coupons.coupon_name,
//             //         coupons.discount_type,
//             //         coupon_type.name AS discount_name,
//             //         coupons.discount_amount,
//             //         coupons.max_discount,
//             //         coupons.coupon_start_date,
//             //         coupons.coupon_start_time,
//             //         coupons.coupon_end_date,
//             //         coupons.coupon_end_time,
//             //         coupons.limit_per_coupon,
//             //         coupons.limit_per_person,
//             //         coupons.limit_product,
//             //         coupons.remaining_coupons,
//             //         coupons.maximum_order,
//             //         coupons.minimum_order,
//             //         coupons.detail,
//             //         coupons.status_checkbox,
//             //         coupons.status AS coupons_status,
//             //         coupons.created_at AS coupon_created_at,
//             //         coupons.updated_at AS coupon_updated_at
//             //     FROM users_applications_coupons
//             //     INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
//             //     INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
//             //     WHERE users_applications_coupons.users_applications_id = ?`;
//             // const [row] = await pool.query(sql, [userID]);
//             // const select = []
//             // for (const item of row) {
//             //     select.push({
//             //         users_applications_coupons_id: item.users_applications_coupons_id,
//             //         users_applications_id: item.users_applications_id,
//             //         coupons_id: item.coupons_id,
//             //         used_at: item.used_at,
//             //         usage: item.usage,
//             //         status: item.status,
//             //         created_at: item.user_coupon_created_at,
//             //         updated_at: item.user_coupon_updated_at,
//             //         coupons: {
//             //             coupons_id: item.coupons_coupons_id,
//             //             coupon_name: item.coupon_name,
//             //             discount_type: item.discount_type,
//             //             discount_name: item.discount_name,
//             //             discount_amount: item.discount_amount,
//             //             max_discount: item.max_discount,
//             //             coupon_start_date: item.coupon_start_date,
//             //             coupon_start_time: item.coupon_start_time,
//             //             coupon_end_date: item.coupon_end_date,
//             //             coupon_end_time: item.coupon_end_time,
//             //             limit_per_coupon: item.limit_per_coupon,
//             //             limit_per_person: item.limit_per_person,
//             //             limit_product: item.limit_product,
//             //             remaining_coupons: item.remaining_coupons,
//             //             maximum_order: item.maximum_order,
//             //             minimum_order: item.minimum_order,
//             //             detail: item.detail,
//             //             status_checkbox: item.status_checkbox,
//             //             status: item.coupons_status,
//             //             created_at: item.coupon_created_at,
//             //             updated_at: item.coupon_updated_at
//             //         }
//             //     })
//             // }
//             // const coupon = select
//             // if (coupon.length > 0) {
//             //     for (const item of coupon) {
//             //         if (item.coupons.status == 1) {
//             //             const totalCoupon = await checkExpiration(item, body);
//             //             if (totalCoupon) {
//             //                 dataCheck.push(totalCoupon)
//             //             }
//             //         } else {
//             //             if (item.users_applications_coupons_id) {
//             //                 const sqlUpdate = 'UPDATE users_applications_coupons SET status = ? WHERE users_applications_coupons_id = ?';
//             //                 const value = [0, item.users_applications_coupons_id];
//             //                 await pool.query(sqlUpdate, value);
//             //             }
//             //         }
//             //     }
//             // }
//             // if (dataCheck.length > 0) {
//             //     for (const item of dataCheck) {
//             //         for (const i of item) {
//             //             // Check Date
//             //             const bangkokOffset = 7 * 60; // Bangkok is UTC+7
//             //             let startDate = new Date(new Date(i.coupon.coupon_start_date).getTime() + (bangkokOffset * 60 * 1000));
//             //             let endDate = new Date(new Date(i.coupon.coupon_end_date).getTime() + (bangkokOffset * 60 * 1000));
//             //             startDate = startDate.toISOString().split('T')[0];
//             //             endDate = endDate.toISOString().split('T')[0];
//             //             const group_product = await prisma.coupons_group_product.findMany({
//             //                 where: {
//             //                     coupons_id: parseInt(i.coupon.coupons_id), // เงื่อนไขการค้นหา
//             //                 },
//             //                 select: {
//             //                     main_categories: {
//             //                         select: {
//             //                             main_categories_id: true,
//             //                             name: true,
//             //                         },
//             //                     },
//             //                 },
//             //             });
//             //             const checkboxID = i.coupon.status_checkbox.split(',').map(id => parseInt(id.trim(), 10));
//             //             const [checkbox] = await pool.query(`
//             //                   SELECT 
//             //                     id,
//             //                     name
//             //                   FROM coupon_checkbox
//             //                   WHERE id IN (?)`, [checkboxID]);
//             //             data.push({
//             //                 basket_product_type_id: i.basket_product_type_id,
//             //                 coupon: {
//             //                     coupons_id: i.coupon.coupons_id,
//             //                     coupon_name: i.coupon.coupon_name,
//             //                     category_id: i.coupon.category_id,
//             //                     discount_type: i.coupon.discount_type,
//             //                     discount_name: i.coupon.discount_name,
//             //                     discount_amount: i.coupon.discount_amount,
//             //                     max_discount: i.coupon.max_discount,
//             //                     coupon_start_date: startDate,
//             //                     coupon_start_time: i.coupon.coupon_start_time,
//             //                     coupon_end_date: endDate,
//             //                     coupon_end_time: i.coupon.coupon_end_time,
//             //                     limit_per_coupon: i.coupon.limit_per_coupon,
//             //                     limit_per_person: i.coupon.limit_per_person,
//             //                     limit_product: i.coupon.limit_product,
//             //                     remaining_coupons: i.coupon.remaining_coupons,
//             //                     maximum_order: i.coupon.maximum_order,
//             //                     minimum_order: i.coupon.minimum_order,
//             //                     detail: i.coupon.detail,
//             //                     group_product: group_product,
//             //                     status_checkbox: checkbox,
//             //                     status: i.coupon.status,
//             //                     created_at: i.coupon.created_at,
//             //                     updated_at: i.coupon.updated_at
//             //                 },
//             //                 is_operational: i.is_operational
//             //             })
//             //         }
//             //     }
//             // } else {
//             //     data.push({ message: "ไม่มีคูปองที่ใช้งานได้" })
//             // }

//             // if (!data || data.length == 0) {
//             //     return res.status(404).json({ success: false, error: "No data found" });
//             // } else {
//             //     return res.status(200).json({ success: true, message: "Successfully", data: data, total: data.length });
//             // }
//             let data = []
//             if (userID == 0) {
//                 data = await prisma.coupons.findMany({
//                     where: {
//                         status: parseInt(1),
//                         status_to_home: parseInt(1)
//                     }
//                 });
//             } else {
//                 const coponUser = await prisma.users_applications_coupons.findMany({
//                     where: {
//                         users_applications_id: parseInt(userID)
//                     }
//                 });
//                 let sql = `
//                 SELECT 
//                     coupons.*,
//                     coupon_type.id,
//                     coupon_type.name
//                 FROM coupons
//                 INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
//                 WHERE coupon_end_date > CURDATE() 
//                     AND special_coupon = 1 
//                     AND status = 1
//                     AND status_to_home = 1`;
//                 const [coupon] = await pool.query(sql);
//                 // console.log("coupon: ",coupon)
//                 // สร้าง Set ของ coupons_id ที่มาจาก coponUser เพื่อใช้ในการตรวจสอบ
//                 const coponUserIds = new Set(coponUser.map(item => item.coupons_id));
//                 // กรองเอาข้อมูลจาก coupon (ข้อมูลที่ไม่เหมือนกัน)
//                 const MismatchingCoupons = coupon.filter(item => !coponUserIds.has(item.coupons_id));
//                 // กรองเอาข้อมูลจาก coupon (ข้อมูลที่เหมือนกัน)
//                 const matchingCoupons = coupon.filter(item => coponUserIds.has(item.coupons_id));
//                 // ข้อมูลเหมือนกัน
//                 const formatCoupon = (item, statusUse) => ({
//                     coupons_id: item.coupons_id,
//                     coupon_name: item.coupon_name,
//                     discount_type: item.discount_type,
//                     discount_type_name: item.name,
//                     discount_amount: item.discount_amount,
//                     coupon_start_date: item.coupon_start_date,
//                     coupon_start_time: item.coupon_start_time,
//                     coupon_end_date: item.coupon_end_date,
//                     coupon_end_time: item.coupon_end_time,
//                     limit_per_coupon: item.limit_per_coupon,
//                     limit_per_person: item.limit_per_person,
//                     limit_product: item.limit_product,
//                     remaining_coupons: item.remaining_coupons,
//                     maximum_order: item.maximum_order,
//                     minimum_order: item.minimum_order,
//                     detail: item.detail,
//                     status_checkbox: item.status_checkbox,
//                     special_coupon: item.special_coupon,
//                     status: item.status,
//                     statusUse: statusUse,
//                     created_at: item.created_at,
//                     updated_at: item.updated_at
//                 });
//                 data = [
//                     ...matchingCoupons.map(item => formatCoupon(item, 1)),
//                     ...MismatchingCoupons.map(item => formatCoupon(item, 0))
//                 ];
//             }
//             data.sort((a, b) => new Date(a.coupon_start_date) - new Date(b.coupon_start_date));
//             if (!data || data.length < 0) {
//                 return res.status(404).json({ success: false, error: "No data found" });
//             } else {
//                 return res.status(200).json({ success: true, message: "Successfully", data: data, totelData: data.length });
//             }
//         } catch (error) {
//             console.error("Error executing query:", error);
//             return res.status(500).json({ error: "Internal server error : ", error });
//         }
//     },
//     checkCouponIDMoblie: async (req, res) => {
//         try {
//             let authHeader = req.headers["authorization"];
//             // Check if authorization header is provided
//             if (!authHeader || !authHeader.startsWith("Bearer ")) {
//                 return res
//                     .status(401)
//                     .json({ error: "Unauthorized: No token provided" });
//             }
//             // Remove "Bearer " from the token
//             let token_key = authHeader.replace("Bearer ", "");
//             // Verify JWT token
//             let decoded;
//             try {
//                 decoded = jwt.verify(token_key, process.env.SECRETKEY);
//             } catch (err) {
//                 return res
//                     .status(400)
//                     .json({
//                         error: "Token has expired or is invalid. Please try again.",
//                     });
//             }
//             const body = req.body
//             const userID = sessionData.profile_id;
//             // const userID = 31;

//             let data = []
//             let dataCheck = []
//             let sql = `
//                 SELECT 
//                     users_applications_coupons.users_applications_coupons_id,
//                     users_applications_coupons.users_applications_id,
//                     users_applications_coupons.coupons_id,
//                     users_applications_coupons.used_at,
//                     users_applications_coupons.usage,
//                     users_applications_coupons.created_at AS user_coupon_created_at,
//                     users_applications_coupons.updated_at AS user_coupon_updated_at,
//                     coupons.coupons_id AS coupons_coupons_id,
//                     coupons.coupon_name,
//                     coupons.discount_type,
//                     coupon_type.name AS discount_name,
//                     coupons.discount_amount,
//                     coupons.max_discount,
//                     coupons.coupon_start_date,
//                     coupons.coupon_start_time,
//                     coupons.coupon_end_date,
//                     coupons.coupon_end_time,
//                     coupons.limit_per_coupon,
//                     coupons.limit_per_person,
//                     coupons.limit_product,
//                     coupons.remaining_coupons,
//                     coupons.maximum_order,
//                     coupons.minimum_order,
//                     coupons.detail,
//                     coupons.status_checkbox,
//                     coupons.status AS coupons_status,
//                     coupons.created_at AS coupon_created_at,
//                     coupons.updated_at AS coupon_updated_at
//                 FROM users_applications_coupons
//                 INNER JOIN coupons ON users_applications_coupons.coupons_id = coupons.coupons_id
//                 INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
//                 WHERE users_applications_coupons.users_applications_id = ? AND coupons.coupon_name = ?`;
//             const [row] = await pool.query(sql, [userID, body.coupon_name]);
//             // console.log("row-1.1",row)
//             const select = []
//             if (row.length > 0) {
//                 for (const item of row) {
//                     select.push({
//                         users_applications_coupons_id: item.users_applications_coupons_id,
//                         users_applications_id: item.users_applications_id,
//                         coupons_id: item.coupons_id,
//                         used_at: item.used_at,
//                         usage: item.usage,
//                         status: item.status,
//                         created_at: item.user_coupon_created_at,
//                         updated_at: item.user_coupon_updated_at,
//                         coupons: {
//                             coupons_id: item.coupons_coupons_id,
//                             coupon_name: item.coupon_name,
//                             discount_type: item.discount_type,
//                             discount_name: item.discount_name,
//                             discount_amount: item.discount_amount,
//                             max_discount: item.max_discount,
//                             coupon_start_date: item.coupon_start_date,
//                             coupon_start_time: item.coupon_start_time,
//                             coupon_end_date: item.coupon_end_date,
//                             coupon_end_time: item.coupon_end_time,
//                             limit_per_coupon: item.limit_per_coupon,
//                             limit_per_person: item.limit_per_person,
//                             limit_product: item.limit_product,
//                             remaining_coupons: item.remaining_coupons,
//                             maximum_order: item.maximum_order,
//                             minimum_order: item.minimum_order,
//                             detail: item.detail,
//                             status_checkbox: item.status_checkbox,
//                             status: item.coupons_status,
//                             created_at: item.coupon_created_at,
//                             updated_at: item.coupon_updated_at
//                         }
//                     })
//                 }
//             } else {
//                 let sql = `
//                     SELECT
//                         coupons.coupons_id AS coupons_coupons_id,
//                         coupons.coupon_name,
//                         coupons.discount_type,
//                         coupon_type.name AS discount_name,
//                         coupons.discount_amount,
//                         coupons.max_discount,
//                         coupons.coupon_start_date,
//                         coupons.coupon_start_time,
//                         coupons.coupon_end_date,
//                         coupons.coupon_end_time,
//                         coupons.limit_per_coupon,
//                         coupons.limit_per_person,
//                         coupons.limit_product,
//                         coupons.remaining_coupons,
//                         coupons.maximum_order,
//                         coupons.minimum_order,
//                         coupons.detail,
//                         coupons.status_checkbox,
//                         coupons.status AS coupons_status,
//                         coupons.created_at AS coupon_created_at,
//                         coupons.updated_at AS coupon_updated_at
//                     FROM coupons
//                     INNER JOIN coupon_type ON coupons.discount_type = coupon_type.id
//                     WHERE coupons.coupon_name = ?`;
//                 const [row2] = await pool.query(sql, [body.coupon_name]);
//                 // console.log("row-1.2: ",row2)
//                 if (row2.length > 0) {
//                     for (const item of row2) {
//                         select.push({
//                             users_applications_coupons_id: null,
//                             usage: 0,
//                             status: 1,
//                             coupons: {
//                                 coupons_id: item.coupons_coupons_id,
//                                 coupon_name: item.coupon_name,
//                                 discount_type: item.discount_type,
//                                 discount_name: item.discount_name,
//                                 discount_amount: item.discount_amount,
//                                 max_discount: item.max_discount,
//                                 coupon_start_date: item.coupon_start_date,
//                                 coupon_start_time: item.coupon_start_time,
//                                 coupon_end_date: item.coupon_end_date,
//                                 coupon_end_time: item.coupon_end_time,
//                                 limit_per_coupon: item.limit_per_coupon,
//                                 limit_per_person: item.limit_per_person,
//                                 limit_product: item.limit_product,
//                                 remaining_coupons: item.remaining_coupons,
//                                 maximum_order: item.maximum_order,
//                                 minimum_order: item.minimum_order,
//                                 detail: item.detail,
//                                 status_checkbox: item.status_checkbox,
//                                 status: item.coupons_status,
//                                 created_at: item.coupon_created_at,
//                                 updated_at: item.coupon_updated_at
//                             }
//                         })
//                     }
//                 }
//             }
//             const coupon = select
//             if (coupon.length > 0) {
//                 for (const item of coupon) {
//                     if (item.coupons.status == 1) {
//                         const totalCoupon = await checkExpiration(item, body.dataProduct);
//                         if (totalCoupon) {
//                             // console.log("totalCoupon: ",totalCoupon)
//                             const coupons_id = totalCoupon[0].coupon.coupons_id
//                             if (item.users_applications_coupons_id == null && totalCoupon[0].is_operational == 1) {
//                                 await pool.query(
//                                     `INSERT INTO users_applications_coupons (users_applications_id, coupons_id) VALUES (?, ?)`,
//                                     [userID, coupons_id]
//                                 );
//                             }
//                             dataCheck.push(totalCoupon)
//                         }
//                     }
//                 }
//             }
//             if (dataCheck.length > 0) {
//                 for (const item of dataCheck) {
//                     for (const i of item) {
//                         const checkboxID = i.coupon.status_checkbox.split(',').map(id => parseInt(id.trim(), 10));
//                         const [checkbox] = await pool.query(`
//                               SELECT 
//                                 id,
//                                 name
//                               FROM coupon_checkbox
//                               WHERE id IN (?)`, [checkboxID]);
//                         data.push({
//                             basket_product_type_id: i.basket_product_type_id,
//                             coupon: {
//                                 coupons_id: i.coupon.coupons_id,
//                                 coupon_name: i.coupon.coupon_name,
//                                 discount_type: i.coupon.discount_type,
//                                 discount_name: i.coupon.discount_name,
//                                 discount_amount: i.coupon.discount_amount,
//                                 max_discount: i.coupon.max_discount,
//                                 coupon_start_date: i.coupon.coupon_start_date,
//                                 coupon_start_time: i.coupon.coupon_start_time,
//                                 coupon_end_date: i.coupon.coupon_end_date,
//                                 coupon_end_time: i.coupon.coupon_end_time,
//                                 limit_per_coupon: i.coupon.limit_per_coupon,
//                                 limit_per_person: i.coupon.limit_per_person,
//                                 limit_product: i.coupon.limit_product,
//                                 remaining_coupons: i.coupon.remaining_coupons,
//                                 maximum_order: i.coupon.maximum_order,
//                                 minimum_order: i.coupon.minimum_order,
//                                 detail: i.coupon.detail,
//                                 status_checkbox: checkbox,
//                                 status: i.coupon.status,
//                                 created_at: i.coupon.created_at,
//                                 updated_at: i.coupon.updated_at
//                             },
//                             is_operational: i.is_operational
//                         })
//                     }
//                 }
//             } else {
//                 data.push({ message: "ไม่มีคูปองที่ใช้งานได้" })
//             }

//             if (!data || data.length == 0) {
//                 return res.status(404).json({ success: false, error: "No data found" });
//             } else {
//                 return res.status(200).json({ success: true, message: "Successfully", data: data });
//             }
//         } catch (error) {
//             console.error("Error executing query:", error);
//             return res.status(500).json({ error: "Internal server error : ", error });
//         }
//     },
//     getCouponHomepage: async (req, res) => {
//         try {
//             // Wrap session retrieval in a promise for proper async handling
//             const sessionData = await new Promise((resolve, reject) => {
//                 req.sessionStore.get(req.sessionID, (err, sessionData) => {
//                     if (err) {
//                         console.error("Error accessing session:", err);
//                         reject(new Error("Internal server error"));
//                     } else {
//                         resolve(sessionData);
//                     }
//                 });
//             });

//             let data = [];

//             if (!sessionData) {
//                 // Fetch all coupons if the user is not logged in
//                 const [coupons] = await pool.query(`
//                     SELECT * FROM homepage_coupons 
//                     JOIN coupons ON homepage_coupons.coupons_id = coupons.coupons_id
//                     JOIN coupon_type ON
//                         coupon_type.id = coupons.discount_type
//                     WHERE coupon_end_date > CURDATE() 
//                     AND special_coupon = 1
//                     AND status = 1
//                     AND status_to_home = 1
//                 `);
//                 data = coupons.map(row => ({ ...row, is_not_login: true }));
//             } else {
//                 // If the user is logged in
//                 const userID = sessionData.profile_id;

//                 // Fetch user-specific coupons
//                 const [coponUser] = await pool.query("SELECT * FROM users_applications_coupons WHERE users_applications_id = ?", [userID]);

//                 // SQL query for valid coupons
//                 // const sql = `
//                 //     SELECT 
//                 //         *
//                 //     FROM coupons
//                 //     WHERE coupon_end_date > CURDATE() 
//                 //         AND special_coupon = 0 
//                 //         AND status = 1`;
//                 const sql = `
//                 SELECT * FROM homepage_coupons 
//                 JOIN coupons ON 
//                     homepage_coupons.coupons_id = coupons.coupons_id
//                 JOIN coupon_type ON
//                     coupon_type.id = coupons.discount_type
//                 WHERE coupon_end_date > CURDATE() 
//                     AND special_coupon = 1
//                     AND status = 1
//                     AND status_to_home = 1`;
//                 const [coupon] = await pool.query(sql);
//                 // console.log("User ID:", userID);
//                 // console.log("Coupons in Database:", coupon);
//                 // console.log("User's Coupons:", coponUser);

//                 // Create a Set of coupons_id from coponUser for fast lookup
//                 const coponUserIds = new Set(coponUser.map(item => item.coupons_id));

//                 // Separate coupons based on user’s history
//                 const matchingCoupons = coupon.filter(item => coponUserIds.has(item.coupons_id));
//                 const mismatchingCoupons = coupon.filter(item => !coponUserIds.has(item.coupons_id));

//                 // Helper function to format coupons
//                 const formatCoupon = (item, statusUse) => ({
//                     name: item.name,
//                     coupons_id: item.coupons_id,
//                     coupon_name: item.coupon_name,
//                     discount_type: item.discount_type,
//                     discount_amount: item.discount_amount,
//                     coupon_start_date: item.coupon_start_date,
//                     coupon_start_time: item.coupon_start_time,
//                     coupon_end_date: item.coupon_end_date,
//                     coupon_end_time: item.coupon_end_time,
//                     limit_per_coupon: item.limit_per_coupon,
//                     limit_per_person: item.limit_per_person,
//                     limit_product: item.limit_product,
//                     remaining_coupons: item.remaining_coupons,
//                     maximum_order: item.maximum_order,
//                     minimum_order: item.minimum_order,
//                     detail: item.detail,
//                     status_checkbox: item.status_checkbox,
//                     special_coupon: item.special_coupon,
//                     status: item.status,
//                     statusUse: statusUse,
//                     created_at: item.created_at,
//                     updated_at: item.updated_at
//                 });

//                 // Combine and format coupon data
//                 data = [
//                     ...matchingCoupons.map(item => formatCoupon(item, 1)),
//                     ...mismatchingCoupons.map(item => formatCoupon(item, 0))
//                 ];
//             }

//             // Sort data by coupon_start_date
//             data.sort((a, b) => new Date(a.coupon_start_date) - new Date(b.coupon_start_date));

//             // Respond based on data availability
//             if (data.length === 0) {
//                 return res.status(200).json({ success: false, error: "No data found", data: [] });
//             } else {
//                 return res.status(200).json({ success: true, message: "Successfully", data: data, totalData: data.length });
//             }
//         } catch (error) {
//             console.error('Error executing request:', error);
//             res.status(500).json({ success: false, error: 'Internal server error' });
//         }
//     },
//     getCouponCouponpage: async (req, res) => {
//         try {
//             // Wrap session retrieval in a promise for proper async handling
//             const sessionData = await new Promise((resolve, reject) => {
//                 req.sessionStore.get(req.sessionID, (err, sessionData) => {
//                     if (err) {
//                         console.error("Error accessing session:", err);
//                         reject(new Error("Internal server error"));
//                     } else {
//                         resolve(sessionData);
//                     }
//                 });
//             });

//             let data = [];

//             if (!sessionData) {
//                 // Fetch all coupons if the user is not logged in
//                 const [coupons] = await pool.query(`
//                     SELECT 
//                         *
//                     FROM coupons
//                     JOIN coupon_type ON
//                         coupon_type.id = coupons.discount_type
//                     WHERE coupon_end_date > CURDATE() 
//                         AND special_coupon = 1 
//                         AND status = 1`);
//                 data = coupons.map(row => ({ ...row, is_not_login: true }));

//                 // console.log(data)
//             } else {
//                 // If the user is logged in
//                 const userID = sessionData.profile_id;

//                 // Fetch user-specific coupons
//                 const [coponUser] = await pool.query("SELECT * FROM users_applications_coupons WHERE users_applications_id = ?", [userID]);

//                 // SQL query for valid coupons
//                 const sql = `
//                     SELECT 
//                         *
//                     FROM coupons
//                     JOIN coupon_type ON
//                         coupon_type.id = coupons.discount_type
//                     WHERE coupon_end_date > CURDATE() 
//                         AND special_coupon = 1
//                         AND status = 1`;
//                 // const sql = `
//                 // SELECT * FROM coupons
//                 // WHERE coupon_end_date > CURDATE() 
//                 //     AND status = 1`;
//                 const [coupon] = await pool.query(sql);
//                 // console.log("User ID:", userID);
//                 // console.log("Coupons in Database:", coupon);
//                 // console.log("User's Coupons:", coponUser);

//                 // Create a Set of coupons_id from coponUser for fast lookup
//                 const coponUserIds = new Set(coponUser.map(item => item.coupons_id));

//                 // Separate coupons based on user’s history
//                 const matchingCoupons = coupon.filter(item => coponUserIds.has(item.coupons_id));
//                 const mismatchingCoupons = coupon.filter(item => !coponUserIds.has(item.coupons_id));

//                 // Helper function to format coupons
//                 const formatCoupon = (item, statusUse) => ({
//                     name: item.name,
//                     coupons_id: item.coupons_id,
//                     coupon_name: item.coupon_name,
//                     discount_type: item.discount_type,
//                     discount_amount: item.discount_amount,
//                     coupon_start_date: item.coupon_start_date,
//                     coupon_start_time: item.coupon_start_time,
//                     coupon_end_date: item.coupon_end_date,
//                     coupon_end_time: item.coupon_end_time,
//                     limit_per_coupon: item.limit_per_coupon,
//                     limit_per_person: item.limit_per_person,
//                     limit_product: item.limit_product,
//                     remaining_coupons: item.remaining_coupons,
//                     maximum_order: item.maximum_order,
//                     minimum_order: item.minimum_order,
//                     detail: item.detail,
//                     status_checkbox: item.status_checkbox,
//                     special_coupon: item.special_coupon,
//                     status: item.status,
//                     statusUse: statusUse,
//                     created_at: item.created_at,
//                     updated_at: item.updated_at
//                 });


//                 // Combine and format coupon data
//                 data = [
//                     ...matchingCoupons.map(item => formatCoupon(item, 1)),
//                     ...mismatchingCoupons.map(item => formatCoupon(item, 0))
//                 ];

//             }

//             // Sort data by coupon_start_date
//             data.sort((a, b) => new Date(a.coupon_start_date) - new Date(b.coupon_start_date));

//             // Respond based on data availability
//             if (data.length === 0) {
//                 return res.status(200).json({ success: false, error: "No data found", data: [] });
//             } else {
//                 return res.status(200).json({ success: true, message: "Successfully", data: data, totalData: data.length });
//             }
//         } catch (error) {
//             console.error('Error executing request:', error);
//             res.status(500).json({ success: false, error: 'Internal server error' });
//         }
//     }
// }

// module.exports = couponController;