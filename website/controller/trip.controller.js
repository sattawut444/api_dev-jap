const pool = require("../../database/index");
const moment = require("moment");
const axios = require("axios");
const { v4: uuidv4 } = require("uuid");
const path = require("path");
const puppeteer = require("puppeteer");
const fs = require("fs").promises;
const fs2 = require("fs");
const jwt = require("jsonwebtoken");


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

    const sum_scores = scores
      .map((object) => object.scores)
      .reduce((a, b) => a + b, 0);
    const reviewer_number = reviewers[0].reviewer_number;
    const avg =
      parseFloat(reviewer_number) > 0
        ? (sum_scores / reviewer_number).toFixed(2)
        : "0.00";

    return avg;
  } catch (error) {
    console.error("Error get product's score:", error); // Log the error for debugging
    return error;
  }
};
const getProductDetailDataMore = async (value) => {
  const rows = value;
  for (const row of rows) {
    let rows6;
    if (row.source === "comboJTR") {
      const [first_product_in_combo_JTR] = await pool.query(
        `SELECT products_id FROM products_group_combo_list WHERE list_products_id = ?`,
        [row.products_id]
      );
      if (first_product_in_combo_JTR[0]) {
        [rows6] = await pool.query(
          "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
          [first_product_in_combo_JTR[0].products_id]
        );
      } else {
        [rows6] = await pool.query(
          "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
          [row.products_id]
        );
      }
    } else {
      [rows6] = await pool.query(
        "SELECT * FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id  ASC",
        [row.products_id]
      );
    }

    row.product_params = row.product_params;
    // Safely check if `rows6` has results before accessing fields
    if (rows6.length > 0) {
      let diffDay = moment(new Date()).diff(
        moment(rows6[0].updated_at),
        "days"
      );
      row.initial_price = rows6[0].initial_price;
      const proPriceExiting = rows6.filter(
        (item) => parseFloat(item.price) > 0
      );
      if (proPriceExiting && proPriceExiting.length > 0) {
        row.product_price = proPriceExiting[0].price;
      } else if (
        rows6[0].price === "0.00" ||
        rows6[0].price === "0" ||
        diffDay > 7
      ) {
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
      [row.products_id]
    );
    if (rows7.length > 0) {
      //Order needed to be status === 4 which is finished buying process completely
      const filteredSoldProducts = rows7.filter(
        (value) => value.status === 4 && value.status_mail === 1
      );
      // row.sold_product_count = filteredSoldProducts.length;  //This is for product_traveler line

      //This is for order_product count
      const allCount = filteredSoldProducts.map((element) => {
        if (element.adult_count > 0 && element.child_count > 0) {
          return element.adult_count + element.child_count;
        } else if (element.adult_count > 0) {
          return element.adult_count;
        } else if (element.child_count > 0) {
          return element.child_count;
        } else {
          return 0;
        }
      });
      if (allCount.length > 0) {
        const sum = allCount.reduce(
          (accumulator, value) => accumulator + value,
          0
        );
        row.sold_product_count = sum;
      } else {
        row.sold_product_count = 0;
      }
    } else {
      row.sold_product_count = 0;
    }

    //Filter flashsale
    //กรองว่าเป็นสินค้าลดราคาที่อยู่ในช่วงโปรโมชั่นรึป่าว
    if (
      row.promotion_start_date &&
      row.promotion_start_time &&
      row.promotion_end_date &&
      row.promotion_end_time
    ) {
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
        const [startHours, startMinutes, startSeconds] = startTime
          .split(":")
          .map(Number);
        const [endHours, endMinutes, endSeconds] = endTime
          .split(":")
          .map(Number);

        //เซ็ตเวลาที่เริ่ม และเวลาที่หมด ลงไปรวมกับวัน
        startDate.setHours(startHours, startMinutes, startSeconds);
        endDate.setHours(endHours, endMinutes, endSeconds);
        //console.log(startDate)
        //console.log(endDate)
        //console.log(currentDate)

        return currentDate >= startDate && currentDate <= endDate;
      });

      if (productInFlashsale.length > 0) {
        for (const rowFlashsale of productInFlashsale) {
          const [rowFlashsalePlans] = await pool.query(
            "SELECT * FROM products_plans WHERE products_id = ?",
            [rowFlashsale.products_id]
          );

          row.flash_sale_price = [];
          if (rowFlashsalePlans.length > 1) {
            rowFlashsalePlans.map((rowForRows6, index) => {
              row.flash_sale_price[index] = rowForRows6.flash_sale_price;
            });

            let prices = row.flash_sale_price.map((price) => parseFloat(price)); // Convert strings to numbers
            prices = prices.filter((price) => price !== 0);
            if (prices.length > 0) {
              let minPrice = Math.min(...prices);
              row.flash_sale_min_price = minPrice;

              const flash_sale_min_price_product_plan =
                rowFlashsalePlans.filter((product) => {
                  return (
                    parseFloat(product.flash_sale_price) ===
                    parseFloat(row.flash_sale_min_price)
                  );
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
                const thaiOptions = {
                  timeZone: "Asia/Bangkok",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                };
                return new Intl.DateTimeFormat("th-TH", thaiOptions).format(
                  date
                );
              }

              // Convert dates to Thai timezone and format
              const thaiTimezoneStart =
                formatToThaiDDMMYYYY(promotionStartDate);
              const thaiTimezoneEnd = formatToThaiDDMMYYYY(promotionEndDate);
              row.formattedStartdate = thaiTimezoneStart;
              row.formattedEnddate = thaiTimezoneEnd;

              const originalStarttime = product.promotion_start_time;
              const starttimeParts = originalStarttime.split(":");
              const formattedStarttime = `${starttimeParts[0]}:${starttimeParts[1]}`;
              row.formattedStarttime = formattedStarttime;

              const originalEndtime = product.promotion_end_time;
              const endtimeParts = originalEndtime.split(":");
              const formattedEndtime = `${endtimeParts[0]}:${endtimeParts[1]}`;
              row.formattedEndtime = formattedEndtime;
            });
          } else {
            row.flash_sale_price[0] = rowFlashsalePlans[0].flash_sale_price;
            row.flash_sale_min_price = rowFlashsalePlans[0].flash_sale_price;
          }
        }
      }
    }

    //Check Product Popular
    //ตรวจสอบว่าสินค้าเป็นสินค้ายอดนิยมรึป่าว
    const [rowsCheckPopular] = await pool.query(
      "SELECT * FROM popular_products WHERE products_id = ?",
      [row.products_id]
    );
    if (rowsCheckPopular[0]) {
      row.status_popular = 1;
    }

    //ตรวจสอบว่าสินค้าได้กี่คะแนน
    const scores = await getProductScores(row.products_id);
    row.scores = scores;
  }

  return rows;
};
const botResponse = async (session_id, message_request, base64_file, type, sub_type) => {
  if (
    (
    !message_request ||
    typeof message_request !== "string" ||
    message_request.trim().length === 0 ) && !base64_file
  ) {
    return { success: false, message: "Invalid or empty message_request." };
  }

  let base64Clean = base64_file;
  if(base64_file){
  base64Clean = base64_file.split(",")[1];
  }

  try {
    let response = null;
    if (type === "แผนการเดินทาง") {
      response = await axios.post(
        `https://ai.nooxs.com/webhook/2f796810-c5be-4571-911c-bcbcd01d0c4b`,
        {
          session_id: session_id,
          message_request: message_request,
          type: sub_type,
          base64: base64Clean,
        }
      );
    } else if (type === "ข้อมูลสินค้า") {
      response = await axios.post(
        `https://ai.nooxs.com/webhook/6717478d-f8c3-480c-ac1b-df670642a768`,
        {
          session_id: session_id,
          message_request: message_request,
        }
      );
    } else if (type === "แผนการเดินทางผู้เชี่ยวชาญ") {
      response = await axios.post(
        `https://ai.nooxs.com/webhook/42777056-04fe-4997-b2da-930fc60f55ed`,
        {
          session_id: session_id,
          message_request: message_request,
          type: sub_type,
          base64: base64Clean,
        }
      );
    } else {
      response = await axios.post(
        `https://ai.nooxs.com/webhook/ecfb8eeb-3eda-4484-bea1-c7a387aba8a7`,
        {
          session_id: session_id,
          message_request: message_request,
        }
      );
    }

    // console.log("test :", response.data);
    if (
      response?.data?.type === "แผนการเดินทาง" ||
      response?.data?.type === "แผนการเดินทางผู้เชี่ยวชาญ"
    ) {
      response = {
        ...response,
        data: {
          ...response.data,
          message: JSON.stringify(response.data.json), // Assuming message exists here
        },
      };
    }

    return {
      success: true,
      type: response.data.type,
      message: response.data.message,
    };
  } catch (err) {
    console.error("Trip generation error:", err);
    return { success: false, message: "เกิดข้อผิดพลาดในการสร้างแผนทริป" };
  }
};
const creatingPDF = async (path, trip_id) => {
  let html = await fs.readFile(path, "utf-8");

  let [trip] = await pool.query(
    `SELECT content FROM trip_user_itineraries WHERE trip_user_itinerary_id = ?`,
    [trip_id]
  );
  if (trip.length === 0) {
    return "ไม่พบแผนการเดินทางในทริปนี้";
  }
  trip = JSON.parse(trip[0].content);
  const port = process.env.PORT;
  const markers = trip.itinerary
    .flatMap((day) => day.points)
    .map((point) => `${point.latitude},${point.longitude}`)
    .join("|");
  const mapUrl = `https://maps.googleapis.com/maps/api/staticmap?center=Japan&zoom=5&size=1600x900&scale=2&markers=color:red|${markers}&key=${process.env.GOOGLE_MAPS_API_KEY}`;
  const shortItenerary = trip.itinerary
    .map((item) => {
      const locations = item.points.map((i) => `<p>${i.location}</p>`).join("");
      console.log(locations);
      return ` <p style="font-weight: 600">Day ${item.day} - ${item.city}</p>
          <div>
            ${locations}
          </div>`;
    })
    .join("");

  const fullItenerary = trip.itinerary
    .map((item) => {
      const activities = item.points
        .map((i, index) => {
          const calculateDuration = (timeRange) => {
            const [startTime, endTime] = timeRange.split(" - ");
            const start = new Date(`1970-01-01T${startTime}:00`);
            const end = new Date(`1970-01-01T${endTime}:00`);

            const durationMilliseconds = end - start;

            const hours = Math.floor(durationMilliseconds / (1000 * 60 * 60));
            const minutes = Math.floor(
              (durationMilliseconds % (1000 * 60 * 60)) / (1000 * 60)
            );
            const formattedHours = String(hours).padStart(2, "0");
            const formattedMinutes = String(minutes).padStart(2, "0");

            if(startTime && endTime){
            return `${formattedHours}:${formattedMinutes}`;
            } 
            return `ไม่ระบุช่วงเวลา`
          };

          return `
       <div style="margin-bottom: 16px; margin-top: 30px;">
        <div
          style="
            position: relative;
            width: 100%;
            height: 250px;
            background-image: url('${i.url_img}');
            background-size: cover;
            background-position: center;
            display: flex;
            align-items: flex-end;
            justify-content: start;
            color: white;
            font-size: 24px;
            font-weight: bold;
            box-sizing: border-box;
            border-radius: 10px;
            margin-bottom: 16px;
          "
        >
          <div
            style="
              position: absolute;
              top: 0;
              left: 0;
              width: 100%;
              height: 100%;
              background: rgba(0, 0, 0, 0.4);
              border-radius: 10px;
            "
          ></div>
          <div
            style="
              position: relative;
              height: 100%;
              display: flex;
              align-items: flex-end;
              justify-content: start;
              color: white;
              font-size: 24px;
              font-weight: bold;
              padding: 20px;
              z-index: 1;
            "
          >
            Activity & Location: ${i.location}
          </div>
        </div>
        <div
          style="
            margin-bottom: 16px;
            display: flex;
            align-items: center;
            gap: 8px;
          "
        >
          <div
            style="border-right: 1px solid rgb(27, 26, 26); padding-right: 8px"
          >
            <h2>${i.time}</h2>
          </div>
          <div>
            <h2>${calculateDuration(i.time)} HOURS</h2>
          </div>
        </div>
        ${
          i.description
            ? `<p style="margin-bottom: 16px">
          ${i.description}
        </p>`
            : ""
        }
        <div style="display: flex; justify-content: space-between; gap: 8px">
          <div>
            <p style="font-weight: 500; margin-bottom: 8px">คะแนนรีวิว</p>
            <p style="margin-bottom: 16px">${i.score}</p>
          </div>
          <div>
            <p style="font-weight: 500; margin-bottom: 8px">ที่อยู่</p>
            <p>${i.address}</p>
          </div>
        </div>
        ${
          i.note
            ? `<div>
          <p style="font-weight: 500; margin-bottom: 8px">
            คำแนะนำสำหรับการท่องเที่ยว
          </p>
          <p>${i.note}</p>
        </div>`
            : ""
        }
      </div>
      ${
        (index + 1) % 2 === 0 || item.points.length - 1 === index
          ? `<div class="page-break"></div>`
          : ""
      }
      `;
        })
        .join("");

      return `
      <div
        style="
          background-color: rgb(149, 2, 2);
          color: white;
          padding: 16px;
          margin-bottom: 16px;
          ${item.day === 1 ? "margin-top: 0px" : "margin-top: 30px;"}
        "
      >
        <h4 style="font-weight: 100">Day ${item.day} - ${item.city}</h4>
      </div>
       ${activities}
    `;
    })
    .join("");

  const itinerary = await Promise.all(
    trip.itinerary.map(async (item) => {
      const points = await Promise.all(
        item.points.map(async (point) => {
          let recommended_pass_products = [];
          let recommended_train_ticket_products = [];
          if (point.recommended_pass) {
            let rows = [];
            if (typeof point.recommended_pass === "string") {
              [rows] = await pool.query(
                `SELECT * FROM products WHERE products_id = ?`,
                [point.recommended_pass]
              );
            } else {
              if (point.recommended_pass.length > 0) {
                const placeholders = await point.recommended_pass
                  .map((i) => "?")
                  .join(",");
                [rows] = await pool.query(
                  `SELECT * FROM products WHERE products_id IN (${placeholders})`,
                  point.recommended_pass
                );
              }
            }
            for (const item of rows) {
              const [existing_selected_image] = await pool.query(
                "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                [item.products_id]
              );
              if (existing_selected_image.length > 0) {
                item.product_cover_img_id =
                  existing_selected_image[0].product_cover_img_id;
                item.url_img = existing_selected_image[0].url_img;
              } else {
                const [result] = await pool.query(
                  "SELECT * FROM product_cover_img WHERE products_id = ?",
                  [item.products_id]
                );
                item.product_cover_img_id = result[0].product_cover_img_id;
                item.url_img = result[0].url_img;
              }
            }
            recommended_pass_products = await getProductDetailDataMore(rows);
          }
          if (point.recommended_train_ticket) {
            let rows = [];
            if (typeof point.recommended_train_ticket === "string") {
              [rows] = await pool.query(
                `SELECT * FROM products WHERE products_id = ?`,
                [point.recommended_train_ticket]
              );
            } else {
              if (point.recommended_train_ticket.length > 0) {
                const placeholders = await point.recommended_train_ticket
                  .map((i) => "?")
                  .join(",");
                [rows] = await pool.query(
                  `SELECT * FROM products WHERE products_id IN (${placeholders})`,
                  point.recommended_train_ticket
                );
              }
            }
            for (const item of rows) {
              const [existing_selected_image] = await pool.query(
                "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                [item.products_id]
              );
              if (existing_selected_image.length > 0) {
                item.product_cover_img_id =
                  existing_selected_image[0].product_cover_img_id;
                item.url_img = existing_selected_image[0].url_img;
              } else {
                const [result] = await pool.query(
                  "SELECT * FROM product_cover_img WHERE products_id = ?",
                  [item.products_id]
                );
                item.product_cover_img_id = result[0].product_cover_img_id;
                item.url_img = result[0].url_img;
              }
            }
            recommended_train_ticket_products = await getProductDetailDataMore(
              rows
            );
          }
          return {
            ...point,
            recommended_pass: recommended_pass_products,
            recommended_train_ticket: recommended_train_ticket_products,
          };
        })
      );
      return { ...item, points };
    })
  );

  let transportation = await Promise.all(
    itinerary.flatMap((item) => {
      const points_recommended_train_ticket_existing = item.points
        .filter((point) => point.recommended_train_ticket)
        .map((item) => item.recommended_train_ticket);
      return points_recommended_train_ticket_existing;
    })
  );
  transportation = transportation.flat();
  transportation = transportation
    .reduce((acc, product) => {
      if (!acc.some((p) => p.products_id === product.products_id)) {
        acc.push(product);
      }
      return acc;
    }, [])
    .map((item) => {
      const locations = trip.itinerary
        .map((item) => {
          const points = item.points.map((e) => ({ ...e, day: item.day }));
          return { ...item, points };
        })
        .flatMap((item) => item.points)
        .filter((point) => {
          return (
            point?.recommended_train_ticket &&
            parseInt(point.recommended_train_ticket) ===
              parseInt(item.products_id)
          );
        });
      return { ...item, locations };
    });

  let activities = await Promise.all(
    itinerary.flatMap((item) => {
      const points_recommended_pass_existing = item.points
        .filter((point) => point.recommended_pass)
        .map((item) => item.recommended_pass);
      return points_recommended_pass_existing;
    })
  );
  activities = activities.flat();
  activities = activities.reduce((acc, product) => {
    if (!acc.some((p) => p.products_id === product.products_id)) {
      acc.push(product);
    }
    return acc;
  }, []);

  const transportation_products = transportation
    .map((e, i) => `${i + 1}. <p>${e.product_name}</p>`)
    .join("");
  const activity_products = activities
    .map((e, i) => `<p>${i + 1}. ${e.product_name}</p>`)
    .join("");

  const transportation_total_price = transportation
    .map((item) => parseFloat(item.product_price))
    .reduce((a, b) => a + b, 0);
  const activities_total_price = activities
    .map((item) => parseFloat(item.product_price))
    .reduce((a, b) => a + b, 0);
  const expenditure = [
    {
      type: 0,
      category: "การเดินทาง",
      amount: transportation_total_price.toFixed(2),
    },
    {
      type: 0,
      category: "สถานที่ท่องเที่ยว",
      amount: activities_total_price.toFixed(2),
    },
    { type: 0, category: "วางแผนการเดินทาง", amount: (0).toFixed(2) },
    {
      type: 1,
      category: "ยอดรวม",
      amount: (
        parseFloat(transportation_total_price) +
        parseFloat(activities_total_price)
      ).toFixed(2),
    },
  ]
    .map((item) => {
      if (item.type === 1) {
        return `
            <div style="border: 0.5px solid black; margin-bottom: 16px"></div>
          <div
            style="
              display: flex;
              justify-content: space-between;
              gap: 16px;
              margin-bottom: 16px;
            "
          >
            <h4 style="color: rgb(160, 3, 3)">${item.category}</h4>
            <h4 style="color: rgb(160, 3, 3)">฿${parseFloat(item.amount)
              .toFixed(2)
              .replace(/\d(?=(\d{3})+\.)/g, "$&,")}</h4>
          </div>
          <div style="border: 0.5px solid black; margin-bottom: 8px"></div>`;
      }

      return `  
           <div
            style="
              display: flex;
              justify-content: space-between;
              gap: 16px;
              margin-bottom: 16px;
            "
          >
            <h4 style="font-weight: 100">${item.category}</h4>
            <h4>฿${parseFloat(item.amount)
              .toFixed(2)
              .replace(/\d(?=(\d{3})+\.)/g, "$&,")}</h4>
          </div>`;
    })
    .join("");

  html = html
    .replace("{{pdf_name}}", `${trip.name_trip} - TCODE:${trip_id}`)
    .replace(
      "{{pdf_logo}}",
      `http://127.0.0.1:${port}/trip-pdf-images/logo-new.svg`
    )
    .replace(
      "{{logo}}",
      `http://127.0.0.1:${port}/trip-pdf-images/logo-new.svg`
    )
    .replace(
      "{{logo2}}",
      `http://127.0.0.1:${port}/trip-pdf-images/Logo-nippon-haku.jpg`
    )
    .replace("{{trip_title}}", trip.name_trip)
    .replace("{{trip_banner}}", trip.img)
    .replace("{{trip_days}}", trip.days)
    .replace("{{trip_title2}}", trip.name_trip)
    .replace("{{trip_map}}", mapUrl)
    .replace("{{trip_short_itinerary}}", shortItenerary)
    .replace("{{trip_full_itinerary}}", fullItenerary)
    .replace("{{transportation_products}}", transportation_products)
    .replace("{{activity_products}}", activity_products)
    .replace("{{trip_expenditure}}", expenditure)
    .replace("{{trip_note}}", trip.note || "ไม่ระบุ")
    .replace("{{trip_advice}}", trip.advice || "ไม่ระบุ");

  return html;
};
const groupTravelersIntoOrderProducts = (travelers) => {
  const grouped = new Map();

  travelers.forEach((traveler) => {
    const {
      order_id,
      day,
      json_data,
      source,
      products_id,
      type,
      status_download,
      price,
      product_name,
      image,
      form_product_id,
      prefix,
      firstname,
      lastname,
      path_vouher,
      path_vouher2, // Destructure path_voucher from traveler object
    } = traveler;

    // Create a unique key for each combination of day and products_id
    let key;
    if (source === "customize") {
      key = `${json_data}_${products_id}`;
    } else {
      key = `${day}_${products_id}`;
    }

    // If the key doesn't exist in the map, create an initial object
    if (!grouped.has(key)) {
      if (source === "customize") {
        const jsonObj = JSON.parse(json_data);
        const day = Object.entries(jsonObj)
          .map(([key, value]) => `${key}: ${value}`)
          .join(" | ");

        grouped.set(key, {
          order_id,
          form_product_id,
          product_name,
          image,
          day: day,
          products_id,
          count: [],
          total_price: {},
          sum_price: 0,
          status_download,
          source,
          order_traveler_names: [], // Initialize an empty array for traveler names
        });
      } else {
        grouped.set(key, {
          order_id,
          form_product_id,
          product_name,
          image,
          day: day,
          products_id,
          count: [],
          total_price: {},
          sum_price: 0,
          status_download,
          source,
          order_traveler_names: [], // Initialize an empty array for traveler names
        });
      }
    }

    // Get the existing object from the map
    const group = grouped.get(key);

    // Find if the type already exists in the count array
    let countItem = group.count.find((item) => {
      return item.name === type;
    });

    // If it doesn't exist, add a new entry with the initial count
    if (!countItem) {
      countItem = { name: type, value: 0 };
      group.count.push(countItem);
    }

    // Increment the value for this type
    countItem.value += 1;

    // Convert price to a float to ensure numeric addition
    const priceFloat = parseFloat(price);

    // Update the total price for the specific type
    if (!group.total_price[type]) {
      group.total_price[type] = 0; // Initialize the total price for this type
    }
    group.total_price[type] += priceFloat; // Add the price of the traveler to the total price

    // Add the price to the overall sum_price
    group.sum_price += priceFloat;

    // Add traveler name details and path_voucher to order_traveler_names
    group.order_traveler_names.push({
      prefix,
      firstname,
      lastname,
      path_vouher,
      path_vouher2,
      form_product_id,
    });
  });

  // Convert the Map values to an array
  return Array.from(grouped.values());
};
const isBase64 = (str) => {
  const base64Regex = /^data:image\/([a-zA-Z]*);base64,([A-Za-z0-9+\/=]*)$/;
  return base64Regex.test(str);
};
async function check(detailArray, tags) {
  try {
    const result = [];
    // เตรียมเก็บข้อมูลแยกตามตำแหน่ง (0, 1, 2, ...)
    const splitTagsByPosition = {};

    for (let i = 0; i < tags.length; i++) {
      const splitItems = (tags[i]?.[0].tag || "")
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item !== "")
        .map((item) => ({ products_id: tags[i]?.[0].products_id, tag: item }));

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
        value: splitTagsByPosition[i] || [],
      });
    }

    return result;
  } catch (error) {
    console.error("Error executing request:", error);
    throw error;
  }
}
const generateOrderNumber = async () => {
  const [rows1] = await pool.query(
    "SELECT * FROM `order` ORDER BY order_id DESC"
  );

  let no_job_order;
  const no = "NX";
  const currentDate = new Date();

  // Adjust the time to Bangkok time zone (UTC+7)
  const bangkokOffset = 7 * 60; // Bangkok is UTC+7
  const bangkokTime = new Date(
    currentDate.getTime() + bangkokOffset * 60 * 1000
  );

  // Extract the year, month, and day
  const year = bangkokTime.getUTCFullYear();
  const month = ("0" + (bangkokTime.getUTCMonth() + 1)).slice(-2);
  const day = ("0" + bangkokTime.getUTCDate()).slice(-2);

  // Extract the current date in the same format as the order number
  const formattedDateString = `${year}${month}${day}`;

  // Create ISO strings for createdAt and updatedAt
  const hours = ("0" + bangkokTime.getUTCHours()).slice(-2);
  const minutes = ("0" + bangkokTime.getUTCMinutes()).slice(-2);
  const seconds = ("0" + bangkokTime.getUTCSeconds()).slice(-2);
  const createdAt = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  const updatedAt = createdAt;

  if (rows1.length > 0) {
    // Get the last order's date and number
    const lastOrder = rows1[0].number_order;
    const lastOrderDate = lastOrder.slice(no.length, no.length + 8); // Extract the date part

    if (lastOrderDate === formattedDateString) {
      // If the date matches, increment the number
      let number = lastOrder.slice(-5); // Extract the last 5 digits
      let result = parseInt(number) + 1;
      let resultWithZeros = `${result}`.padStart(5, "0");
      no_job_order = no + formattedDateString + resultWithZeros;
    } else {
      // If the date doesn't match, start at 00001
      no_job_order = no + formattedDateString + "00001";
    }
  } else {
    // If there are no previous orders, start at 00001
    no_job_order = no + formattedDateString + "00001";
  }

  return no_job_order;
};
const generateOrderNumberVat = async () => {
  const [rows1] = await pool.query(
    "SELECT * FROM `order` WHERE number_order_vat IS NOT NULL ORDER BY order_id DESC"
  );

  let no_job_order;
  const no = "OIV";
  const currentDate = new Date();

  // Adjust the time to Bangkok time zone (UTC+7)
  const bangkokOffset = 7 * 60; // Bangkok is UTC+7
  const bangkokTime = new Date(
    currentDate.getTime() + bangkokOffset * 60 * 1000
  );

  // Extract the year, month, and day
  const year = bangkokTime.getUTCFullYear();
  const month = ("0" + (bangkokTime.getUTCMonth() + 1)).slice(-2);
  const day = ("0" + bangkokTime.getUTCDate()).slice(-2);

  // Extract the current date in the same format as the order number
  const formattedDateString = `${year}${month}${day}`;

  // Create ISO strings for createdAt and updatedAt
  const hours = ("0" + bangkokTime.getUTCHours()).slice(-2);
  const minutes = ("0" + bangkokTime.getUTCMinutes()).slice(-2);
  const seconds = ("0" + bangkokTime.getUTCSeconds()).slice(-2);
  const createdAt = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  const updatedAt = createdAt;

  if (rows1.length > 0) {
    // Get the last order's date and number
    const lastOrder = rows1[0].number_order_vat;
    const lastOrderDate = lastOrder.slice(no.length, no.length + 8); // Extract the date part

    if (lastOrderDate === formattedDateString) {
      // If the date matches, increment the number
      let number = lastOrder.slice(-5); // Extract the last 5 digits
      let result = parseInt(number) + 1;
      let resultWithZeros = `${result}`.padStart(5, "0");
      no_job_order = no + formattedDateString + resultWithZeros;
    } else {
      // If the date doesn't match, start at 00001
      no_job_order = no + formattedDateString + "00001";
    }
  } else {
    // If there are no previous orders, start at 00001
    no_job_order = no + formattedDateString + "00001";
  }

  return no_job_order;
};
const generateOrderNumberNoVat = async () => {
  const [rows1] = await pool.query(
    "SELECT * FROM `order` WHERE 	number_order_no_vat IS NOT NULL ORDER BY order_id DESC"
  );

  let no_job_order;
  const no = "OL";
  const currentDate = new Date();

  // Adjust the time to Bangkok time zone (UTC+7)
  const bangkokOffset = 7 * 60; // Bangkok is UTC+7
  const bangkokTime = new Date(
    currentDate.getTime() + bangkokOffset * 60 * 1000
  );

  // Extract the year, month, and day
  const year = bangkokTime.getUTCFullYear();
  const month = ("0" + (bangkokTime.getUTCMonth() + 1)).slice(-2);
  const day = ("0" + bangkokTime.getUTCDate()).slice(-2);

  // Extract the current date in the same format as the order number
  const formattedDateString = `${year}${month}${day}`;

  // Create ISO strings for createdAt and updatedAt
  const hours = ("0" + bangkokTime.getUTCHours()).slice(-2);
  const minutes = ("0" + bangkokTime.getUTCMinutes()).slice(-2);
  const seconds = ("0" + bangkokTime.getUTCSeconds()).slice(-2);
  const createdAt = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  const updatedAt = createdAt;

  if (rows1.length > 0) {
    // Get the last order's date and number
    const lastOrder = rows1[0].number_order_no_vat;
    const lastOrderDate = lastOrder.slice(no.length, no.length + 8); // Extract the date part

    if (lastOrderDate === formattedDateString) {
      // If the date matches, increment the number
      let number = lastOrder.slice(-5); // Extract the last 5 digits
      let result = parseInt(number) + 1;
      let resultWithZeros = `${result}`.padStart(5, "0");
      no_job_order = no + formattedDateString + resultWithZeros;
    } else {
      // If the date doesn't match, start at 00001
      no_job_order = no + formattedDateString + "00001";
    }
  } else {
    // If there are no previous orders, start at 00001
    no_job_order = no + formattedDateString + "00001";
  }

  return no_job_order;
};
function padWithZeroes(number, length) {
  // Convert the number to a string
  let str = number.toString();

  // Prepend zeroes until the string reaches the desired length
  while (str.length < length) {
    str = "0" + str;
  }

  const code_user = "C" + str;

  return code_user;
}
const uploadImgBase64 = async (base64Data, trip_id, oldImageUrl = null) => {
  if (!isBase64(base64Data)) return oldImageUrl;
  const base64Image = base64Data.split(";base64,").pop();
  const uploadDir = path.resolve("public", "images", "trips", trip_id);
  const fileName = uuidv4();

  if (oldImageUrl) {
    const oldImagePath = path.resolve(
      "public",
      "images",
      "trips",
      trip_id,
      path.basename(oldImageUrl)
    );
    console.log("oldImagePath :", oldImagePath);
    try {
      await fs.unlink(oldImagePath);
      console.log(`Old image at ${oldImagePath} deleted successfully.`);
    } catch (err) {
      console.log(`No old image found at ${oldImagePath}. Skipping deletion.`);
    }
  }

  if (!fs2.existsSync(uploadDir)) {
    fs2.mkdirSync(uploadDir, { recursive: true });
  }

  const filePath = path.join(uploadDir, `${fileName}.webp`); // Adjust file name if necessary
  fs2.writeFile(filePath, base64Image, "base64", (err) => {
    if (err) {
      console.error("Error writing file:", err);
    } else {
      console.log("File written successfully!");
    }
  });

  return `${process.env.API_WEB_ORIGIN}/public-images/trips/${trip_id}/${fileName}.webp`;
};
const check_flashsale = (product) => {
  if (
    !product.promotion_start_date ||
    !product.promotion_start_time ||
    !product.promotion_end_date ||
    !product.promotion_end_time
  ) {
    return false;
  }

  const currentDate = new Date();
  const startDate = new Date(product.promotion_start_date);
  const startTime = product.promotion_start_time;
  const endDate = new Date(product.promotion_end_date);
  const endTime = product.promotion_end_time;

  //แยกเป็นชั่วโมง นาที และวินาที
  const [startHours, startMinutes, startSeconds] = startTime
    .split(":")
    .map(Number);
  const [endHours, endMinutes, endSeconds] = endTime.split(":").map(Number);

  //เซ็ตเวลาที่เริ่ม และเวลาที่หมด ลงไปรวมกับวัน
  startDate.setHours(startHours, startMinutes, startSeconds);
  endDate.setHours(endHours, endMinutes, endSeconds);

  return currentDate >= startDate && currentDate <= endDate;
};

const tripController = {
  chat: async (req, res) => {
    let { title = "ห้องแชทใหม่", type } = req.body;
    const id = uuidv4();
    if(!title){
      title = "ห้องแชทใหม่";
    }
    console.log("title: ", title);
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }
        const user_id = sessionData.profile_id;

        await pool.query(
          `INSERT INTO trip_chat_sessions (id, user_id, title, type) VALUES (?, ?, ?, ?)`,
          [id, user_id, title, type]
        );

        res.json({ success: true, id });
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  },
  chatMessage: async (req, res) => {
    let { session_id, sender, content, type = "คำถามทั่วไป", is_image = 0 } = req.body;
    const id = uuidv4();

    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const created_by = sessionData.profile_id;

        if (!session_id || !sender || !content) {
          return res
            .status(400)
            .json({ success: false, message: "Missing required fields." });
        }

        if(is_image === 1){
        content = await uploadImgBase64(
          content,
          session_id,
        );
        }

        await pool.query(
          `INSERT INTO trip_messages (id, session_id, sender, content, type, is_image, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [id, session_id, sender, content, type, is_image, created_by]
        );

        await pool.query(
          `UPDATE trip_chat_sessions SET updated_at = NOW() WHERE id = ?`,
          [session_id]
        );

        const [rows] = await pool.query(
          `SELECT * FROM trip_messages WHERE id = ?`,
          [id]
        );
        if (rows.length === 0) {
          return res
            .status(500)
            .json({ message: "เกิดข้อผิดพลาดในส่งข้อความ" });
        }
        res.status(201).json({ success: true, current_messages: rows });
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  },
  botMessage: async (req, res) => {
    const { session_id, content, type = "คำถามทั่วไป", sub_type="text", base64_file =null, is_image = 0 } = req.body;
    const id = uuidv4();
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }

        const created_by = sessionData.profile_id;

        if (!session_id || (!content && !base64_file)) {
          return res
            .status(400)
            .json({ success: false, message: "Missing required fields." });
        }

        const returnValue = await botResponse(session_id, content, base64_file, type, sub_type);
        if (!returnValue.success) {
          return res.status(500).json({
            message: "ไม่สามารถเชื่อมต่อ AI ได้ กรุณาลองใหม่อีกครั้งภายหลัง",
          });
        }

        await pool.query(
          `INSERT INTO trip_messages (id, session_id, sender, content, type, is_image, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            session_id,
            "bot",
            returnValue.message ||
              "เกิดข้อผิดพลาดในการตอบคำถาม กรุณาลองใหม่อีกครั้ง",
            returnValue.type || "คำถามทั่วไป",
            is_image,
            created_by,
          ]
        );

        if (returnValue.type === "แผนการเดินทาง") {
          await pool.query(
            `INSERT INTO trip_itineraries (trip_id, content, created_by) VALUES (?, ?, ?)`,
            [id, returnValue.message, created_by]
          );
        }

        const [rows] = await pool.query(
          `SELECT * FROM trip_messages WHERE id = ?`,
          [id]
        );
        if (rows.length === 0) {
          return res
            .status(500)
            .json({ message: "เกิดข้อผิดพลาดในส่งข้อความ" });
        }
        res.status(201).json({ success: true, current_messages: rows });
      });
    } catch (error) {
      res.status(500).json({ success: false, error: err.message });
    }
  },
  chatUser: async (req, res) => {
    req.sessionStore.get(req.sessionID, async (err, sessionData) => {
      if (err) {
        console.error("Error accessing session:", err);
        return res.status(500).json({ "Internal server error": err });
      }

      if (!sessionData) {
        return res.status(404).json({ message: "Session not found" });
      }

      const { type } = req.query;
      const user_id = sessionData.profile_id;
      const [rows] = await pool.query(
        `SELECT * FROM trip_chat_sessions WHERE user_id = ? AND type = ? AND deleted_at IS NULL ORDER BY updated_at DESC`,
        [user_id, type]
      );
      res.json(rows);
    });
  },
  chatRoom: async (req, res) => {
    req.sessionStore.get(req.sessionID, async (err, sessionData) => {
      if (err) {
        console.error("Error accessing session:", err);
        return res.status(500).json({ "Internal server error": err });
      }

      if (!sessionData) {
        return res.status(404).json({ message: "Session not found" });
      }

      const { session_id } = req.params;
      const user_id = sessionData.profile_id;

      const [rows1] = await pool.query(
        `SELECT * FROM trip_chat_sessions WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
        [user_id, session_id]
      );

      if (rows1.length === 0) {
        return res.status(404).json({ message: "The chat room not found" });
      }
      const [rows2] = await pool.query(
        `SELECT * FROM trip_messages WHERE session_id = ?`,
        [rows1[0].id]
      );

      res.json({
        chat: rows1[0],
        messages: rows2,
      });
    });
  },
  deleteChatRoom: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json({ message: "Session not found" });
        }
        const user_id = sessionData.profile_id;

        const { session_id } = req.params;
        await pool.query(
          `UPDATE trip_chat_sessions SET deleted_at = NOW() WHERE id = ? AND user_id = ?`,
          [session_id, user_id]
        );
        res.json({ success: true });
      });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },
  updateChatRoom: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json({ message: "Session not found" });
        }
        const user_id = sessionData.profile_id;

        const { session_id } = req.params;
        const { title, description } = req.body;
        await pool.query(
          `UPDATE trip_chat_sessions SET title = ?, description = ?, updated_at = updated_at WHERE id = ? AND user_id = ?`,
          [title, description, session_id, user_id]
        );
        res.json({ success: true });
      });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },
  itineraryID: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json({ message: "Session not found" });
        }

        const { id } = req.params;

        const [rows] = await pool.query(
          `SELECT content, is_saved, is_from_line, is_from_filter, created_by FROM trip_itineraries WHERE trip_id = ?`,
          [id]
        );

        if (rows.length === 0) {
          return res.status(404).json({ message: "Trip not found" });
        }

        if (
          (rows[0].is_from_line === 1 || rows[0].is_from_filter === 1) &&
          !rows[0].created_by
        ) {
          await pool.query(
            `UPDATE trip_itineraries SET created_by = ? WHERE trip_id = ?`,
            [sessionData.profile_id, id]
          );
        } else if (
          rows[0].is_from_line === 0 &&
          rows[0].created_by &&
          rows[0].created_by !== sessionData.profile_id
        ) {
          return res
            .status(404)
            .json({ message: "You are not the owner of this itinerary" });
        }

        let is_saved = rows[0].is_saved;

        //ทำถึงตรงนี้
        const [trip_chat_session] = await pool.query(`
          SELECT * FROM trip_messages
          JOIN trip_chat_sessions ON
            trip_chat_sessions.id = trip_messages.session_id
          WHERE trip_messages.id = ?
          `, [id])
        
        if(trip_chat_session && trip_chat_session.length > 0 && trip_chat_session[0].is_saved === 1){
          is_saved = 1;
        }

        let trip = JSON.parse(rows[0].content);
        const itinerary = await Promise.all(
          trip.itinerary.map(async (item) => {
            const points = await Promise.all(
              item.points.map(async (point) => {
                let recommended_pass_products = [];
                let recommended_train_ticket_products = [];
                if (point.recommended_pass) {
                  let rows = [];
                  if (typeof point.recommended_pass === "string") {
                    [rows] = await pool.query(
                      `SELECT * FROM products WHERE products_id = ?`,
                      [point.recommended_pass]
                    );
                  } else {
                    if (point.recommended_pass.length > 0) {
                      const placeholders = await point.recommended_pass
                        .map((i) => "?")
                        .join(",");
                      [rows] = await pool.query(
                        `SELECT * FROM products WHERE products_id IN (${placeholders})`,
                        point.recommended_pass
                      );
                    }
                  }
                  for (const item of rows) {
                    const [existing_selected_image] = await pool.query(
                      "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                      [item.products_id]
                    );
                    if (existing_selected_image.length > 0) {
                      item.product_cover_img_id =
                        existing_selected_image[0].product_cover_img_id;
                      item.url_img = existing_selected_image[0].url_img;
                    } else {
                      const [result] = await pool.query(
                        "SELECT * FROM product_cover_img WHERE products_id = ?",
                        [item.products_id]
                      );
                      item.product_cover_img_id =
                        result[0].product_cover_img_id;
                      item.url_img = result[0].url_img;
                    }
                  }
                  recommended_pass_products = await getProductDetailDataMore(
                    rows
                  );
                }
                if (point.recommended_train_ticket) {
                  let rows = [];
                  if (typeof point.recommended_train_ticket === "string") {
                    [rows] = await pool.query(
                      `SELECT * FROM products WHERE products_id = ?`,
                      [point.recommended_train_ticket]
                    );
                  } else {
                    if (point.recommended_train_ticket.length > 0) {
                      const placeholders = await point.recommended_train_ticket
                        .map((i) => "?")
                        .join(",");
                      [rows] = await pool.query(
                        `SELECT * FROM products WHERE products_id IN (${placeholders})`,
                        point.recommended_train_ticket
                      );
                    }
                  }
                  for (const item of rows) {
                    const [existing_selected_image] = await pool.query(
                      "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                      [item.products_id]
                    );
                    if (existing_selected_image.length > 0) {
                      item.product_cover_img_id =
                        existing_selected_image[0].product_cover_img_id;
                      item.url_img = existing_selected_image[0].url_img;
                    } else {
                      const [result] = await pool.query(
                        "SELECT * FROM product_cover_img WHERE products_id = ?",
                        [item.products_id]
                      );
                      item.product_cover_img_id =
                        result[0].product_cover_img_id;
                      item.url_img = result[0].url_img;
                    }
                  }
                  recommended_train_ticket_products =
                    await getProductDetailDataMore(rows);
                }
                return {
                  ...point,
                  recommended_pass: recommended_pass_products,
                  recommended_train_ticket: recommended_train_ticket_products,
                };
              })
            );
            return { ...item, points };
          })
        );
        const productIds = trip.product_list.includes(",")
          ? trip.product_list.split(",").map((s) => s.trim()) // If it contains commas, split into array
          : [trip.product_list.trim()];
        const placeholders = productIds.map(() => "?").join(", ");
        let [product_list] = await pool.query(
          `SELECT * FROM products WHERE products_id IN (${placeholders})`,
          productIds
        );
        for (const item of product_list) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
        product_list = await getProductDetailDataMore(product_list);

        let transportation = await Promise.all(
          itinerary.flatMap((item) => {
            const points_recommended_train_ticket_existing = item.points
              .filter((point) => point.recommended_train_ticket)
              .map((item) => item.recommended_train_ticket);
            return points_recommended_train_ticket_existing;
          })
        );
        transportation = transportation.flat();
        transportation = transportation
          .reduce((acc, product) => {
            if (!acc.some((p) => p.products_id === product.products_id)) {
              acc.push(product);
            }
            return acc;
          }, [])
          .map((item) => {
            const locations = trip.itinerary
              .map((item) => {
                const points = item.points.map((e) => ({
                  ...e,
                  day: item.day,
                }));
                return { ...item, points };
              })
              .flatMap((item) => item.points)
              .filter((point) => {
                 if(Array.isArray(point?.recommended_train_ticket)){
                 return (
                point?.recommended_train_ticket &&
                (point.recommended_train_ticket).includes(parseInt(item.products_id))
              );
              } else {
               return (
                point?.recommended_train_ticket &&
                parseInt(point.recommended_train_ticket) ===
                  parseInt(item.products_id)
              );
              }
              });
            return { ...item, locations };
          });

        let activities = await Promise.all(
          itinerary.flatMap((item) => {
            const points_recommended_pass_existing = item.points
              .filter((point) => point.recommended_pass)
              .map((item) => item.recommended_pass);
            return points_recommended_pass_existing;
          })
        );
        activities = activities.flat();
        activities = activities.reduce((acc, product) => {
          if (!acc.some((p) => p.products_id === product.products_id)) {
            acc.push(product);
          }
          return acc;
        }, []);

        const transportation_total_price = transportation
          .map((item) => parseFloat(item.product_price))
          .reduce((a, b) => a + b, 0);
        const activities_total_price = activities
          .map((item) => parseFloat(item.product_price))
          .reduce((a, b) => a + b, 0);
        const expenditure = [
          {
            type: 0,
            category: "การเดินทาง",
            amount: transportation_total_price.toFixed(2),
          },
          {
            type: 0,
            category: "สถานที่ท่องเที่ยว",
            amount: activities_total_price.toFixed(2),
          },
          { type: 0, category: "วางแผนการเดินทาง", amount: (0).toFixed(2) },
          {
            type: 1,
            category: "ยอดรวม",
            amount: (
              parseFloat(transportation_total_price) +
              parseFloat(activities_total_price)
            ).toFixed(2),
          },
        ];

        res.json({
          ...trip,
          itinerary,
          product_list,
          transportation,
          expenditure,
          is_saved,
        });
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  currentChatroom: (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json({ message: "Session not found" });
        }

        const { type } = req.query;
        const user_id = sessionData.profile_id;
        const [rows] = await pool.query(
          `SELECT * FROM trip_chat_sessions WHERE user_id = ? AND type = ? AND deleted_at IS NULL ORDER BY updated_at DESC`,
          [user_id, type]
        );

        if (rows.length === 0) {
          return res.status(404).json({ message: "Trip not found" });
        }

        const [rows2] = await pool.query(
          `SELECT * FROM trip_messages WHERE session_id = ?`,
          [rows[0].id]
        );
        res.json({
          chat: rows[0],
          messages: rows2,
        });
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  itineraryDownloadPDF: async (req, res) => {
    const { trip_id } = req.body;
    try {
      const filePath = path.join(__dirname, "../../formmail/trip", "trip.html");
      const fullPath = path.resolve(filePath);

      const html = await creatingPDF(fullPath, trip_id);

      const browser = await puppeteer.launch({
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });
      const page = await browser.newPage();

      await page.setContent(html, { waitUntil: "networkidle0" });

      const pdfBuffer = await page.pdf({
        format: "A4",
        printBackground: true,
      });

      await browser.close();

      res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${trip_id}"`,
      });

      res.send(pdfBuffer);
    } catch (err) {
      console.error(err);
      res.status(500).send("PDF generation failed");
    }
  },
  itineraryViewPDF: async (req, res) => {
    const { id } = req.params;

    try {
      const filePath = path.join(__dirname, "../../formmail/trip", "trip.html");
      const fullPath = path.resolve(filePath);

      const html = await creatingPDF(fullPath, id);

      const browser = await puppeteer.launch({
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });
      const page = await browser.newPage();

      await page.setContent(html, { waitUntil: "networkidle0" });

      const pdfBuffer = await page.pdf({
        format: "A4",
        printBackground: true,
      });

      await browser.close();

      res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${id}"`, // ⬅ show in browser
      });

      res.send(pdfBuffer);
    } catch (err) {
      console.error(err);
      res.status(500).send("PDF view failed");
    }
  },
  updateItinerary: async (req, res) => {
    try {
      let { trip_id, trip_data } = req.body;

      let [olderTrip] = await pool.query(
        `SELECT content FROM trip_itineraries WHERE trip_id = ?`,
        [trip_id]
      );
      if (olderTrip.length === 0) {
        res.status(404).json({ message: "Trip not found" });
      }
      olderTrip = JSON.parse(olderTrip[0].content);

      trip_data = {
        name_trip: trip_data.name_trip,
        note: trip_data.note,
        advice: trip_data.advice,
        days: trip_data.days,
        img: trip_data.img,
        itinerary: await Promise.all(
          trip_data.itinerary.map(async (item, index1) => ({
            ...item,
            points: await Promise.all(
              item.points.map(async (point, index2) => {
                return {
                  ...point,
                  url_img: isBase64(point.url_img)
                    ? await uploadImgBase64(
                        point.url_img,
                        trip_id,
                        olderTrip?.itinerary[index1]?.points[index2]?.url_img ||
                          null
                      )
                    : point.url_img,
                  recommended_pass: point.recommended_pass.map(
                    (product) => product.products_id
                  ),
                  recommended_train_ticket: point.recommended_train_ticket.map(
                    (product) => product.products_id
                  ),
                };
              })
            ),
          }))
        ),
        product_list: trip_data.product_list
          .map((product) => product.products_id)
          .join(","),
      };

      //tripdata Update Image Banner
      if (isBase64(trip_data.img)) {
        const returnURLtripBanner = await uploadImgBase64(
          trip_data.img,
          trip_id,
          olderTrip.img
        );
        trip_data = { ...trip_data, img: returnURLtripBanner };
      }

      trip_data = JSON.stringify(trip_data);
      await pool.query(
        `UPDATE trip_itineraries SET content = ?, updated_at = NOW() WHERE trip_id = ?`,
        [trip_data, trip_id]
      );

      res.json({ success: true, message: "Itinerary updated successfully." });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  saveTrip: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json({ message: "Session not found" });
        }

        const { trip_id } = req.body;
        const user_id = sessionData.profile_id;
        const itinerary_id = uuidv4();

        const [rows] = await pool.query(
          `SELECT content FROM trip_itineraries WHERE trip_id = ?`,
          [trip_id]
        );
        if (rows.length === 0) {
          return res.status(404).json({
            message: "ไม่พบแผนการเดินทาง กรุณาลองใหม่อีกครั้งภายหลัง",
          });
        }

        let trip = JSON.parse(rows[0].content);
        const itinerary = await Promise.all(
          trip.itinerary.map(async (item) => {
            const points = await Promise.all(
              item.points.map(async (point) => {
                let recommended_pass_products = [];
                let recommended_train_ticket_products = [];
                if (point.recommended_pass) {
                  let rows = [];
                  if (typeof point.recommended_pass === "string") {
                    [rows] = await pool.query(
                      `SELECT * FROM products WHERE products_id = ?`,
                      [point.recommended_pass]
                    );
                  } else {
                    if (point.recommended_pass.length > 0) {
                      const placeholders = await point.recommended_pass
                        .map((i) => "?")
                        .join(",");
                      [rows] = await pool.query(
                        `SELECT * FROM products WHERE products_id IN (${placeholders})`,
                        point.recommended_pass
                      );
                    }
                  }
                  for (const item of rows) {
                    const [existing_selected_image] = await pool.query(
                      "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                      [item.products_id]
                    );
                    if (existing_selected_image.length > 0) {
                      item.product_cover_img_id =
                        existing_selected_image[0].product_cover_img_id;
                      item.url_img = existing_selected_image[0].url_img;
                    } else {
                      const [result] = await pool.query(
                        "SELECT * FROM product_cover_img WHERE products_id = ?",
                        [item.products_id]
                      );
                      item.product_cover_img_id =
                        result[0].product_cover_img_id;
                      item.url_img = result[0].url_img;
                    }
                  }
                  recommended_pass_products = await getProductDetailDataMore(
                    rows
                  );
                }
                if (point.recommended_train_ticket) {
                  let rows = [];
                  if (typeof point.recommended_train_ticket === "string") {
                    [rows] = await pool.query(
                      `SELECT * FROM products WHERE products_id = ?`,
                      [point.recommended_train_ticket]
                    );
                  } else {
                    if (point.recommended_train_ticket.length > 0) {
                      const placeholders = await point.recommended_train_ticket
                        .map((i) => "?")
                        .join(",");
                      [rows] = await pool.query(
                        `SELECT * FROM products WHERE products_id IN (${placeholders})`,
                        point.recommended_train_ticket
                      );
                    }
                  }
                  for (const item of rows) {
                    const [existing_selected_image] = await pool.query(
                      "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                      [item.products_id]
                    );
                    if (existing_selected_image.length > 0) {
                      item.product_cover_img_id =
                        existing_selected_image[0].product_cover_img_id;
                      item.url_img = existing_selected_image[0].url_img;
                    } else {
                      const [result] = await pool.query(
                        "SELECT * FROM product_cover_img WHERE products_id = ?",
                        [item.products_id]
                      );
                      item.product_cover_img_id =
                        result[0].product_cover_img_id;
                      item.url_img = result[0].url_img;
                    }
                  }
                  recommended_train_ticket_products =
                    await getProductDetailDataMore(rows);
                }
                return {
                  ...point,
                  recommended_pass: recommended_pass_products,
                  recommended_train_ticket: recommended_train_ticket_products,
                };
              })
            );
            return { ...item, points };
          })
        );
        const productIds = trip.product_list.includes(",")
          ? trip.product_list.split(",").map((s) => s.trim()) // If it contains commas, split into array
          : [trip.product_list.trim()];
        const placeholders = productIds.map(() => "?").join(", ");
        let [product_list] = await pool.query(
          `SELECT * FROM products WHERE products_id IN (${placeholders})`,
          productIds
        );
        for (const item of product_list) {
          const [existing_selected_image] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
            [item.products_id]
          );
          if (existing_selected_image.length > 0) {
            item.product_cover_img_id =
              existing_selected_image[0].product_cover_img_id;
            item.url_img = existing_selected_image[0].url_img;
          } else {
            const [result] = await pool.query(
              "SELECT * FROM product_cover_img WHERE products_id = ?",
              [item.products_id]
            );
            item.product_cover_img_id = result[0].product_cover_img_id;
            item.url_img = result[0].url_img;
          }
        }
        product_list = await getProductDetailDataMore(product_list);

        let transportation = await Promise.all(
          itinerary.flatMap((item) => {
            const points_recommended_train_ticket_existing = item.points
              .filter((point) => point.recommended_train_ticket)
              .map((item) => item.recommended_train_ticket);
            return points_recommended_train_ticket_existing;
          })
        );
        transportation = transportation.flat();
        transportation = transportation
          .reduce((acc, product) => {
            if (!acc.some((p) => p.products_id === product.products_id)) {
              acc.push(product);
            }
            return acc;
          }, [])
          .map((item) => {
            const locations = trip.itinerary
              .map((item) => {
                const points = item.points.map((e) => ({
                  ...e,
                  day: item.day,
                }));
                return { ...item, points };
              })
              .flatMap((item) => item.points)
              .filter((point) => {
                return (
                  point?.recommended_train_ticket &&
                  parseInt(point.recommended_train_ticket) ===
                    parseInt(item.products_id)
                );
              });
            return { ...item, locations };
          });

        let activities = await Promise.all(
          itinerary.flatMap((item) => {
            const points_recommended_pass_existing = item.points
              .filter((point) => point.recommended_pass)
              .map((item) => item.recommended_pass);
            return points_recommended_pass_existing;
          })
        );
        activities = activities.flat();
        activities = activities.reduce((acc, product) => {
          if (!acc.some((p) => p.products_id === product.products_id)) {
            acc.push(product);
          }
          return acc;
        }, []);

        const transportation_total_price = transportation
          .map((item) => parseFloat(item.product_price))
          .reduce((a, b) => a + b, 0);
        const activities_total_price = activities
          .map((item) => parseFloat(item.product_price))
          .reduce((a, b) => a + b, 0);
        const average_expense = (
          parseFloat(transportation_total_price) +
          parseFloat(activities_total_price)
        ).toFixed(2);

        await pool.query(
          `INSERT INTO trip_user_itineraries (trip_user_itinerary_id, content, average_expense, days, created_by)
        VALUE (?, ?, ?, ?, ?)
        `,
          [itinerary_id, rows[0].content, average_expense, trip.days, user_id]
        );

        const [trip_chat_session] = await pool.query(`
          SELECT * FROM trip_messages
          JOIN trip_chat_sessions ON
            trip_chat_sessions.id = trip_messages.session_id
          WHERE trip_messages.id = ?
          `, [trip_id])
        
        if(trip_chat_session && trip_chat_session.length > 0){
          const chat_session_id = trip_chat_session[0].id;
          await pool.query(
            `UPDATE trip_chat_sessions SET is_saved = ? WHERE id = ?`,
            [1, chat_session_id]
          );
        }

         await pool.query(
          `UPDATE trip_itineraries SET is_saved = ? WHERE trip_id = ?`,
          [1, trip_id]
        );

        res.json({ success: true, message: "Itinerary saved successfully." });
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  detialItinerariesUser: async (req, res) => {
    try {
      const page = parseInt(req.query.page); // Default to page 1 if not provided
      const limit = parseInt(req.query.limit); // Default to 20 items per page if not provided
      const filter_days = req.query.filter1;
      const filter_normal = req.query.filter2;
      const offset = (page - 1) * limit;

      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }
        if (!sessionData) {
          return res
            .status(404)
            .json({ success: false, message: "Session not found" });
        }
        const user_id = sessionData.profile_id;

        let filter_days_query = "";
        if (filter_days === "1-day") {
          filter_days_query = "AND days = 1";
        } else if (filter_days === "2-day") {
          filter_days_query = "AND days = 2";
        } else if (filter_days === "3-day") {
          filter_days_query = "AND days = 3";
        } else if (filter_days === "4-day") {
          filter_days_query = "AND days = 4";
        } else if (filter_days === "5-day") {
          filter_days_query = "AND days = 5";
        } else if (filter_days === "more-than-5-day") {
          filter_days_query = "AND days > 5";
        }

        let filter_noraml_query = "";
        if (filter_normal === "price-high-to-low") {
          filter_noraml_query = "ORDER BY average_expense DESC";
        } else if (filter_normal === "price-low-to-high") {
          filter_noraml_query = "ORDER BY average_expense ASC";
        } else if (filter_normal === "popular") {
          filter_noraml_query = "ORDER BY scores DESC";
        } else {
          filter_noraml_query = "ORDER BY created_at DESC";
        }

        const [rows] = await pool.query(
          `SELECT * FROM trip_user_itineraries 
          WHERE created_by = ? 
          ${filter_days_query} ${filter_noraml_query}
          LIMIT ? OFFSET ?`,
          [user_id, limit, offset]
        );

        let data = [];
        for (const item of rows) {
          const parsedContent = JSON.parse(item.content);
          const parsedFilter = {
            name_trip: parsedContent.name_trip,
            img: parsedContent.img,
          };
          data.push({
            trip_user_itinerary_id: item.trip_user_itinerary_id,
            average_expense: item.average_expense,
            scores: item.scores,
            days: item.days,
            scores: item.scores,
            content: parsedFilter,
            created_by: item.created_by,
          });
        }

        let [count] = await pool.query(
          `SELECT COUNT(*) AS count FROM trip_user_itineraries WHERE created_by = ?
           ${filter_days_query} ${filter_noraml_query}
          `,
          [user_id]
        );
        count = count[0]?.count || 0;

        if (data.length > 0) {
          res.status(200).json({ success: true, data, count });
        } else {
          res
            .status(404)
            .json({ success: false, data: [], message: "Data not found" });
        }
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  overview: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }
        if (!sessionData) {
          return res
            .status(404)
            .json({ success: false, message: "Session not found" });
        }
        const user_id = sessionData.profile_id;

        let [user_trip_count] = await pool.query(
          `SELECT COUNT(*) AS count FROM trip_user_itineraries WHERE created_by = ?
          `,
          [user_id]
        );

        let [order_trip_count] = await pool.query(
          `SELECT COUNT(*) AS count FROM \`order\` WHERE users_applications_id = ? AND trip_id IS NOT NULL
          `,
          [user_id, 1]
        );

        const currentYearStart = new Date(new Date().getFullYear(), 0, 1); // Jan 1st of current year
        let [order_trip_amount_anniversary] = await pool.query(
          `SELECT SUM(sum_price) AS total_spent 
          FROM \`order\` 
          WHERE users_applications_id = ? 
            AND trip_id IS NOT NULL
            AND status >= 1
            AND updated_at >= ?`,
          [user_id, currentYearStart]
        );

        const [monthlySpendings] = await pool.query(
          `
        SELECT 
          MONTH(updated_at) AS month,
          SUM(sum_price) AS total_spent
        FROM \`order\`
        WHERE users_applications_id = ? 
          AND trip_id IS NOT NULL
          AND status >= 1
          AND updated_at >= ?
        GROUP BY MONTH(updated_at)
        ORDER BY MONTH(updated_at);
        `,
          [user_id, currentYearStart]
        );

        const months = [
          "มกราคม",
          "กุมภาพันธ์",
          "มีนาคม",
          "เมษายน",
          "พฤษภาคม",
          "มิถุนายน",
          "กรกฎาคม",
          "สิงหาคม",
          "กันยายน",
          "ตุลาคม",
          "พฤศจิกายน",
          "ธันวาคม",
        ];
        const labels = months;
        const data = new Array(12).fill(0);
        monthlySpendings.forEach((record) => {
          data[record.month - 1] = record.total_spent;
        });

        user_trip_count = user_trip_count[0].count;
        order_trip_count = order_trip_count[0].count;
        order_trip_amount_anniversary =
          order_trip_amount_anniversary[0].total_spent || 0;

        res.json({
          user_trip_count,
          order_trip_count,
          order_trip_amount_anniversary,
          chart: { labels, data },
        });
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  orders: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }
        if (!sessionData) {
          return res
            .status(404)
            .json({ success: false, message: "Session not found" });
        }
        const user_id = sessionData.profile_id;
        const page = parseInt(req.query.page);
        const limit = parseInt(req.query.limit);
        const offset = (page - 1) * limit;
        const state = req.query.state || null;

        let state_condition = "";
        if (state === "waiting") {
          state_condition =
            "AND `order`.status_cancel = 0 AND `order`.status = 0";
        } else if (state === "cancelled") {
          state_condition =
            "AND `order`.status_cancel = 1 AND `order`.status = 0";
        } else {
          state_condition = "AND `order`.status >= 1";
        }

        let [orders] = await pool.query(
          `        SELECT 
                  \`order\`.*, 
                  trip_user_itineraries.content AS trip_content,
                  GROUP_CONCAT(coupons.coupon_name) AS coupon_names,
                  GROUP_CONCAT(coupons.discount_type) AS discount_types,
                  GROUP_CONCAT(coupons.discount_amount) AS discount_amounts,
                  GROUP_CONCAT(coupons.coupon_start_date) AS coupon_start_dates,
                  GROUP_CONCAT(coupons.coupon_start_time) AS coupon_start_times,
                  GROUP_CONCAT(coupons.coupon_end_date) AS coupon_end_dates,
                  GROUP_CONCAT(coupons.coupon_end_time) AS coupon_end_times
                FROM 
                  \`order\`
                LEFT JOIN
                  coupons ON FIND_IN_SET(coupons.coupons_id, COALESCE(\`order\`.coupons_id, '')) > 0
                LEFT JOIN
                  trip_user_itineraries ON trip_user_itineraries.trip_user_itinerary_id = \`order\`.trip_id
                WHERE 
                  users_applications_id = ? AND trip_id IS NOT NULL
                  ${state_condition}
                GROUP BY 
                  \`order\`.order_id
                ORDER BY 
                  \`order\`.created_at DESC
                LIMIT ? OFFSET ?
                `,
          [user_id, limit, offset]
        );
        orders = orders.map((item) => ({
          ...item,
          trip_content: JSON.parse(item.trip_content),
        }));

        let [count] = await pool.query(
          `        SELECT 
                  COUNT(*) AS count
                FROM 
                  \`order\`
                WHERE 
                  users_applications_id = ? AND trip_id IS NOT NULL
                  ${state_condition}
                `,
          [user_id]
        );
        count = count[0]?.count || 0;

        res.json({ orders, count });
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  cancelOrder: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }
        if (!sessionData) {
          return res
            .status(404)
            .json({ success: false, message: "Session not found" });
        }
        const user_id = sessionData.profile_id;

        const { invoice } = req.params;

        // Update the order's status to canceled and set the created_at timestamp to the current time
        const [cancel_order] = await pool.query(
          `UPDATE \`order\` 
          SET status_cancel = ?, created_at = NOW() 
          WHERE number_order = ? AND status_cancel = 0 AND users_applications_id = ?`,
          [1, invoice, user_id]
        );

        // If no rows were affected, it means the order was either already canceled or not found.
        if (cancel_order.affectedRows === 0) {
          return res.status(400).json({
            status: "failed",
            message: "Order is already canceled or not found.",
          });
        }

        const [order] = await pool.query(
          "SELECT * FROM `order` WHERE number_order = ?",
          [invoice]
        );

        if (order[0] && order[0].coupons_id) {
          //check how many coupon left
          const [coupon_get] = await pool.query(
            `SELECT * FROM users_applications_coupons WHERE users_applications_id = ? AND coupons_id = ?`,
            [user_id, order[0].coupons_id]
          );

          if (coupon_get.length > 0) {
            //Return coupon uage by -1 if it already 0 , let it be 0
            const return_coupon_usage =
              coupon_get[0].usage > 0 ? parseInt(coupon_get[0].usage) - 1 : 0;
            await pool.query(
              `UPDATE users_applications_coupons SET \`usage\` = ?, used_at = ? WHERE users_applications_id = ? AND coupons_id = ?`,
              [return_coupon_usage, null, user_id, order[0].coupons_id]
            );
          }
        }

        res.status(200).json({
          status: "success",
          message: "Order has been successfully canceled.",
        });
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  orderDetail: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }
        if (!sessionData) {
          return res
            .status(404)
            .json({ success: false, message: "Session not found" });
        }
        const user_id = sessionData.profile_id;
        const { invoice } = req.params;

        let [orders] = await pool.query(
          `        SELECT 
                  \`order\`.*, 
                  trip_user_itineraries.content AS trip_content,
                  GROUP_CONCAT(coupons.coupon_name) AS coupon_names,
                  GROUP_CONCAT(coupons.discount_type) AS discount_types,
                  GROUP_CONCAT(coupons.discount_amount) AS discount_amounts,
                  GROUP_CONCAT(coupons.coupon_start_date) AS coupon_start_dates,
                  GROUP_CONCAT(coupons.coupon_start_time) AS coupon_start_times,
                  GROUP_CONCAT(coupons.coupon_end_date) AS coupon_end_dates,
                  GROUP_CONCAT(coupons.coupon_end_time) AS coupon_end_times
                FROM 
                  \`order\`
                LEFT JOIN
                  coupons ON FIND_IN_SET(coupons.coupons_id, COALESCE(\`order\`.coupons_id, '')) > 0
                LEFT JOIN
                  trip_user_itineraries ON trip_user_itineraries.trip_user_itinerary_id = \`order\`.trip_id
                WHERE 
                  \`order\`.users_applications_id = ? AND \`order\`.number_order = ? AND \`order\`.trip_id IS NOT NULL
                GROUP BY 
                  \`order\`.order_id
                ORDER BY 
                  \`order\`.created_at DESC
                `,
          [user_id, invoice]
        );

        orders = orders.map((item) => ({
          ...item,
          trip_content: JSON.parse(item.trip_content),
        }));

        for (const order of orders) {
          const order_id = order.order_id;
          //normal product
          const [order_travelers] = await pool.query(
            `
                  SELECT 
                    order_traveler.*, 
                    products.product_name AS product_name, 
                    products_plans.day, 
                    products_plans.json_data,
                    products.source,
                    products.type_form_linktivity AS form_product_id,
                    products.id_api
                  FROM 
                    order_traveler 
                  JOIN 
                    products_plans ON order_traveler.products_plans_id = products_plans.products_plans_id
                  JOIN 
                    products ON order_traveler.products_id = products.products_id
                  WHERE 
                    order_id = ? AND order_trip_planner_id IS NULL
                  `,
            [order_id]
          );

          for (const item of order_travelers) {
            if (item.source === "airalo") {
              const [result] = await pool.query(
                "SELECT * FROM arl_operators  WHERE id = ?",
                [item.id_api]
              );
              item.image = result[0].image;
            } else {
              const [existing_selected_image] = await pool.query(
                "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                [item.products_id]
              );
              if (existing_selected_image.length > 0) {
                item.image = existing_selected_image[0].url_img;
              } else {
                const [result] = await pool.query(
                  "SELECT * FROM product_cover_img WHERE products_id = ?",
                  [item.products_id]
                );
                item.image = result[0].url_img;
              }
            }
          }

          const order_products =
            groupTravelersIntoOrderProducts(order_travelers);
          order.order_products = order_products;

          //tripplanner product
          const [order_travelers_tripplanner] = await pool.query(
            `
                  SELECT \`order\`.*, order_trip_planner.*, trip_planner.name FROM order_trip_planner 
                  LEFT JOIN trip_planner ON
                    trip_planner.trip_planner_id = order_trip_planner.trip_planner_id
                  LEFT JOIN \`order\` ON 
                    \`order\`.order_id = order_trip_planner.order_id
                  LEFT JOIN
                    coupons ON FIND_IN_SET(coupons.coupons_id, COALESCE(\`order\`.coupons_id, '')) > 0
                  WHERE order_trip_planner.order_id = ?
                `,
            [order_id]
          );

          for (const item of order_travelers_tripplanner) {
            const [order_travelers2] = await pool.query(
              `
                    SELECT 
                      order_traveler.*, 
                      products.product_name AS product_name, 
                      products_plans.day, 
                      products_plans.json_data,
                      products.source,
                      products.type_form_linktivity AS form_product_id,
                      products.id_api
                    FROM 
                      order_traveler 
                    JOIN 
                      products_plans ON order_traveler.products_plans_id = products_plans.products_plans_id
                    JOIN 
                      products ON order_traveler.products_id = products.products_id
                    WHERE 
                      order_trip_planner_id = ? 
                    `,
              [item.order_trip_planner_id]
            );

            for (const item2 of order_travelers2) {
              if (item.source === "airalo") {
                const [result] = await pool.query(
                  "SELECT * FROM arl_operators  WHERE id = ?",
                  [item2.id_api]
                );
                item2.image = result[0].image;
              } else {
                const [existing_selected_image] = await pool.query(
                  "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                  [item2.products_id]
                );
                if (existing_selected_image.length > 0) {
                  item2.image = existing_selected_image[0].url_img;
                } else {
                  const [result] = await pool.query(
                    "SELECT * FROM product_cover_img WHERE products_id = ?",
                    [item2.products_id]
                  );
                  item2.image = result[0].url_img;
                }
              }
            }

            const order_products =
              groupTravelersIntoOrderProducts(order_travelers2);
            item.product_in_tripplanner = order_products;
          }

          order.order_products_tripplanner = order_travelers_tripplanner;
        }

        res.json(orders[0]);
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  tripDetail: async (req, res) => {
    try {
      const trip_user_itinerary_id = req.params.id;

      if (!trip_user_itinerary_id) {
        return res.status(400).json({ message: "Invalid ID format" });
      }

      const tripQuery = `
            SELECT * FROM trip_user_itineraries
            WHERE trip_user_itinerary_id = ?
        `;
      const tripValues = [trip_user_itinerary_id];
      const [rows] = await pool.query(tripQuery, tripValues);

      if (rows.length === 0) {
        return res
          .status(404)
          .json({ message: "Trip user itinerary not found" });
      }

      let trip = JSON.parse(rows[0].content);
      const itinerary = await Promise.all(
        trip.itinerary.map(async (item) => {
          const points = await Promise.all(
            item.points.map(async (point) => {
              let recommended_pass_products = [];
              let recommended_train_ticket_products = [];
              if (point.recommended_pass) {
                let rows = [];
                if (typeof point.recommended_pass === "string") {
                  [rows] = await pool.query(
                    `SELECT * FROM products WHERE products_id = ?`,
                    [point.recommended_pass]
                  );
                } else {
                  if (point.recommended_pass.length > 0) {
                    const placeholders = await point.recommended_pass
                      .map((i) => "?")
                      .join(",");
                    [rows] = await pool.query(
                      `SELECT * FROM products WHERE products_id IN (${placeholders})`,
                      point.recommended_pass
                    );
                  }
                }
                for (const item of rows) {
                  const [existing_selected_image] = await pool.query(
                    "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                    [item.products_id]
                  );
                  if (existing_selected_image.length > 0) {
                    item.product_cover_img_id =
                      existing_selected_image[0].product_cover_img_id;
                    item.url_img = existing_selected_image[0].url_img;
                  } else {
                    const [result] = await pool.query(
                      "SELECT * FROM product_cover_img WHERE products_id = ?",
                      [item.products_id]
                    );
                    item.product_cover_img_id = result[0].product_cover_img_id;
                    item.url_img = result[0].url_img;
                  }
                }
                recommended_pass_products = await getProductDetailDataMore(
                  rows
                );
              }
              if (point.recommended_train_ticket) {
                let rows = [];
                if (typeof point.recommended_train_ticket === "string") {
                  [rows] = await pool.query(
                    `SELECT * FROM products WHERE products_id = ?`,
                    [point.recommended_train_ticket]
                  );
                } else {
                  if (point.recommended_train_ticket.length > 0) {
                    const placeholders = await point.recommended_train_ticket
                      .map((i) => "?")
                      .join(",");
                    [rows] = await pool.query(
                      `SELECT * FROM products WHERE products_id IN (${placeholders})`,
                      point.recommended_train_ticket
                    );
                  }
                }
                for (const item of rows) {
                  const [existing_selected_image] = await pool.query(
                    "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
                    [item.products_id]
                  );
                  if (existing_selected_image.length > 0) {
                    item.product_cover_img_id =
                      existing_selected_image[0].product_cover_img_id;
                    item.url_img = existing_selected_image[0].url_img;
                  } else {
                    const [result] = await pool.query(
                      "SELECT * FROM product_cover_img WHERE products_id = ?",
                      [item.products_id]
                    );
                    item.product_cover_img_id = result[0].product_cover_img_id;
                    item.url_img = result[0].url_img;
                  }
                }
                recommended_train_ticket_products =
                  await getProductDetailDataMore(rows);
              }
              return {
                ...point,
                recommended_pass: recommended_pass_products,
                recommended_train_ticket: recommended_train_ticket_products,
              };
            })
          );
          return { ...item, points };
        })
      );
      const productIds = trip.product_list.includes(",")
        ? trip.product_list.split(",").map((s) => s.trim()) // If it contains commas, split into array
        : [trip.product_list.trim()];
      const placeholders = productIds.map(() => "?").join(", ");
      let [product_list] = await pool.query(
        `SELECT * FROM products WHERE products_id IN (${placeholders})`,
        productIds
      );
      for (const item of product_list) {
        const [existing_selected_image] = await pool.query(
          "SELECT * FROM product_cover_img WHERE products_id = ? AND status_home = 1",
          [item.products_id]
        );
        if (existing_selected_image.length > 0) {
          item.product_cover_img_id =
            existing_selected_image[0].product_cover_img_id;
          item.url_img = existing_selected_image[0].url_img;
        } else {
          const [result] = await pool.query(
            "SELECT * FROM product_cover_img WHERE products_id = ?",
            [item.products_id]
          );
          item.product_cover_img_id = result[0].product_cover_img_id;
          item.url_img = result[0].url_img;
        }

        //แยกส่วน ประเภทสินค้า
        if (item.source === "comboJTR") {
          const tag = [];
          let detailArray = "";
          const [groupCombolist] = await pool.query(
            `
            SELECT 
                products_group_combo_list_id,
                list_products_id,
                products_id,
                \`order\`,
                tags
            FROM products_group_combo_list
            WHERE list_products_id = ?  ORDER BY \`order\` ASC
          `,
            [item.products_id]
          );
          for (const i of groupCombolist) {
            detailArray = item.detail ? item.detail.split("|") : [];
            const tagsArray =
              [
                {
                  tag: i.tags.match(/#\S+(?:\s+\S+)*/g)[0],
                  products_id: i.products_id,
                },
              ] || [];
            tag.push(tagsArray);
          }
          const topic = await check(detailArray, tag);
          item.topic = topic;
        } else {
          [product_plan_rows] = await pool.query(
            "SELECT products_plans_id, products_id, linktivity_plans_id, nta_plans_id, product_no, day, name, json_data, initial_price, price, flash_sale_price FROM products_plans WHERE products_id = ? AND deleted_at IS NULL ORDER BY products_plans_id ASC",
            [item.products_id]
          );

          if (product_plan_rows.length > 0) {
            item.price_start = product_plan_rows[0].price;
          } else {
            item.price_start = null; // Or some default value
          }

          const now = moment();
          for (let i = 0; i < product_plan_rows.length; i++) {
            let product_plan = product_plan_rows[i];
            let diffDay = moment(new Date()).diff(
              moment(product_plan.updated_at),
              "days"
            );
            let isPromotionPeriod =
              item.promotion_start_datetime &&
              item.promotion_end_datetime &&
              now.isBetween(
                item.promotion_start_datetime,
                item.promotion_end_datetime
              );

            if (isPromotionPeriod && product_plan.flash_sale_price > 0) {
              product_plan.product_price = product_plan.flash_sale_price;
            } else {
              if (
                product_plan.price === "0.00" ||
                product_plan.price === "0" ||
                diffDay > 7
              ) {
                product_plan.product_price = product_plan.initial_price;
              } else {
                product_plan.product_price = product_plan.price;
              }
            }
          }
        }

        item.products_plans = product_plan_rows;
      }
      product_list = await getProductDetailDataMore(product_list);

      let transportation = await Promise.all(
        itinerary.flatMap((item) => {
          const points_recommended_train_ticket_existing = item.points
            .filter((point) => point.recommended_train_ticket)
            .map((item) => item.recommended_train_ticket);
          return points_recommended_train_ticket_existing;
        })
      );
      transportation = transportation.flat();
      transportation = transportation
        .reduce((acc, product) => {
          if (!acc.some((p) => p.products_id === product.products_id)) {
            acc.push(product);
          }
          return acc;
        }, [])
        .map((item) => {
          const locations = trip.itinerary
            .map((item) => {
              const points = item.points.map((e) => ({
                ...e,
                day: item.day,
              }));
              return { ...item, points };
            })
            .flatMap((item) => item.points)
            .filter((point) => {
              if(Array.isArray(point?.recommended_train_ticket)){
                 return (
                point?.recommended_train_ticket &&
                (point.recommended_train_ticket).includes(parseInt(item.products_id))
              );
              } else {
               return (
                point?.recommended_train_ticket &&
                parseInt(point.recommended_train_ticket) ===
                  parseInt(item.products_id)
              );
              }
            });
          return { ...item, locations };
        });

      let activities = await Promise.all(
        itinerary.flatMap((item) => {
          const points_recommended_pass_existing = item.points
            .filter((point) => point.recommended_pass)
            .map((item) => item.recommended_pass);
          return points_recommended_pass_existing;
        })
      );
      activities = activities.flat();
      activities = activities.reduce((acc, product) => {
        if (!acc.some((p) => p.products_id === product.products_id)) {
          acc.push(product);
        }
        return acc;
      }, []);

      const transportation_total_price = transportation
        .map((item) => parseFloat(item.product_price))
        .reduce((a, b) => a + b, 0);
      const activities_total_price = activities
        .map((item) => parseFloat(item.product_price))
        .reduce((a, b) => a + b, 0);
      const expenditure = [
        {
          type: 0,
          category: "การเดินทาง",
          amount: transportation_total_price.toFixed(2),
        },
        {
          type: 0,
          category: "สถานที่ท่องเที่ยว",
          amount: activities_total_price.toFixed(2),
        },
        { type: 0, category: "วางแผนการเดินทาง", amount: (0).toFixed(2) },
        {
          type: 1,
          category: "ยอดรวม",
          amount: (
            parseFloat(transportation_total_price) +
            parseFloat(activities_total_price)
          ).toFixed(2),
        },
      ];

      let is_favorite = 0;
      const sessionData = await new Promise((resolve, reject) => {
        req.sessionStore.get(req.sessionID, (err, sessionData) => {
          if (err) {
            reject(err);
          }
          resolve(sessionData);
        });
      });

      if (sessionData) {
        const user_id = sessionData.profile_id;
        const [rows] = await pool.query(
          `SELECT * FROM trip_user_favorites WHERE user_id = ? AND trip_id = ?`,
          [user_id, trip_user_itinerary_id]
        );

        if (rows && rows.length > 0) {
          is_favorite = 1;
        }
      }

      res.json({
        ...trip,
        scores: rows[0].scores,
        itinerary,
        product_list,
        transportation,
        expenditure,
        is_favorite,
      });
    } catch (error) {
      console.error("Error fetching trip user itinerary:", error);
      return res
        .status(500)
        .json({ message: "Internal Server Error", error: error.message });
    }
  },
  saveItineraryFromLine: async (req, res) => {
    try {
      const { json_itinerary } = req.body;
      const id = uuidv4();

      const trip_stringify = JSON.stringify(json_itinerary);

      await pool.query(
        `INSERT INTO trip_itineraries (trip_id, content, is_from_line)
        VALUE (?, ?, ?)
      `,
        [id, trip_stringify, 1]
      );

      res.json({ message: "Itinerary got saved", trip_id: id });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  saveOrder: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }
        const user_id = sessionData.profile_id;
        let dataReq = req.body;

        const invoice = await generateOrderNumber();
        dataReq = { ...dataReq, invoice };
        const [booker] = await pool.query(
          ` 
          SELECT 
                    users_applications_travelers.*, 
                    users_applications_travellers_address.*, 
                    users_applications_travelers_contact.*, 
                    users_applications_travelers_authentication.*,
                    genders.*
          FROM users_applications_travelers 
           LEFT JOIN users_applications_travellers_address 
                        ON users_applications_travelers.traveler_id = users_applications_travellers_address.traveler_id
                    LEFT JOIN users_applications_travelers_contact 
                        ON users_applications_travelers.traveler_id = users_applications_travelers_contact.traveler_id
                    LEFT JOIN users_applications_travelers_authentication 
                        ON users_applications_travelers.traveler_id = users_applications_travelers_authentication.traveler_id
                    LEFT JOIN genders 
                        ON users_applications_travelers.gender_id = genders.genders_id
          WHERE users_applications_travelers.traveler_id = ?
          `,
          [dataReq.booker_id]
        );
        if (booker && booker.length === 0) {
          return res.status(400).json("Booker format is invalid");
        }
        dataReq = { ...dataReq, booker: booker[0] };

        let forms = await Promise.all(
          dataReq.forms.map(async (form, _) => {
            const [traveler] = await pool.query(
              ` SELECT 
                    users_applications_travelers.*, 
                    users_applications_travellers_address.*, 
                    users_applications_travelers_contact.*, 
                    users_applications_travelers_authentication.*,
                    genders.*
          FROM users_applications_travelers 
           LEFT JOIN users_applications_travellers_address 
                        ON users_applications_travelers.traveler_id = users_applications_travellers_address.traveler_id
                    LEFT JOIN users_applications_travelers_contact 
                        ON users_applications_travelers.traveler_id = users_applications_travelers_contact.traveler_id
                    LEFT JOIN users_applications_travelers_authentication 
                        ON users_applications_travelers.traveler_id = users_applications_travelers_authentication.traveler_id
                    LEFT JOIN genders 
                        ON users_applications_travelers.gender_id = genders.genders_id
          WHERE users_applications_travelers.traveler_id = ? `,
              [form.traveler_id]
            );
            if (traveler && traveler.length === 0) {
              return null;
            }
            let [product] = await pool.query(
              `
          SELECT * FROM products WHERE products_id = ? 
          `,
              [form.products_id]
            );
            if (product && product.length === 0) {
              return null;
            }

            let [product_plan] = await pool.query(
              `
          SELECT products_plans.*, 
          type_product.name AS name, 
          sub_type_product.name AS name_en, 
          sub_type_product.sub_type_product_id
          FROM products_plans
          JOIN sub_type_product ON sub_type_product.name = products_plans.name
          JOIN type_product ON type_product.type_product_id = sub_type_product.type_product_id
          WHERE products_plans.products_plans_id = ? 
          `,
              [form.products_plans_id]
            );
            if (product_plan && product_plan.length === 0) {
              return null;
            }
            let price = 0.0;
            product_plan.map((plan) => {
              const flashSalePrice = check_flashsale(plan)
                ? plan.flash_sale_price
                : "0.00";
              price =
                parseFloat(flashSalePrice) > 0
                  ? flashSalePrice
                  : parseFloat(plan.price) > 0
                  ? plan.price
                  : plan.initial_price;
            });

            const [form_product] = await pool.query(
              `SELECT * FROM form_product WHERE form_product_id = ?`,
              [product[0].type_form_linktivity]
            );
            return {
              ...form,
              traveler: { ...traveler[0] },
              form_product: form_product[0],
              price: price,
              type: product_plan[0].name,
              type_en: product_plan[0].name_en,
              sub_type_product_id: product_plan[0].sub_type_product_id,
            };
          })
        );
        dataReq = { ...dataReq, forms };
        const sum_price = dataReq.forms.reduce(
          (accumulator, form) => accumulator + parseFloat(form.price),
          0
        );
        dataReq = {
          ...dataReq,
          sum_price,
          price: sum_price,
          coupons_price: 0.0,
          coupons_price_vat: 0.0,
        };

        const groupedProducts = dataReq.forms.reduce((acc, item) => {
          // If the product_id is not already in the accumulator, initialize it
          if (!acc[item.products_id]) {
            acc[item.products_id] = {
              products_id: item.products_id,
              product_name: item.product_name,
              products_plans_id: item.products_plans_id,
              days: {}, // Initialize days as an object
            };
          }

          // If the day is not already in the days object, initialize it
          if (!acc[item.products_id].days[item.day]) {
            acc[item.products_id].days[item.day] = {
              adult_count: 0,
              child_count: 0,
            };
          }

          // Determine if the item is adult or child and increment the appropriate count
          const isChild = [
            "เด็ก",
            "เด็ก (6 - 11 ปี)",
            "เด็ก (6 - 12 ปี)",
            "เด็ก (4-12 ปี)",
          ].includes(item.type);

          if (isChild) {
            acc[item.products_id].days[item.day].child_count += 1;
          } else {
            acc[item.products_id].days[item.day].adult_count += 1;
          }

          return acc;
        }, {});

        // Convert the grouped object into an array
        const groupedProductArray = Object.values(groupedProducts).map(
          (product) => {
            const daysAndCounts = Object.keys(product.days).map((day) => ({
              day,
              adult_count: product.days[day].adult_count,
              child_count: product.days[day].child_count,
            }));

            return {
              products_id: product.products_id,
              products_plans_id: product.products_plans_id,
              product_name: product.product_name,
              days_and_counts: daysAndCounts, // Array of day and associated adult/child counts
              status_download: 0,
            };
          }
        );
        dataReq = {
          ...dataReq,
          order_product: groupedProductArray,
          order_traveler: dataReq.forms,
          status: 0,
        };

        const number_order_vat = await generateOrderNumberVat();
        const number_order_no_vat = await generateOrderNumberNoVat();
        const code_user = padWithZeroes(user_id, 7);

        const order_product_check_vat = dataReq.order_product;
        for (const item of order_product_check_vat) {
          const [result] = await pool.query(
            `SELECT status_vat FROM products WHERE products_id = ?`,
            [item.products_id]
          );
          if (result && result.length > 0) {
            item.status_vat = result[0].status_vat;
          } else {
            item.status_vat = 0;
          }
        }

        // Real process - inserting order
        // This is where i should comment
        let save_order;
        // In case : there is only no vat in the order
        if (
          order_product_check_vat.filter((e) => e.status_vat === 1).length === 0
        ) {
          [save_order] = await pool.query(
            `
                        INSERT INTO \`order\` (
                        trip_id,
                        users_applications_id, 
                        number_order, 
                        number_order_no_vat,
                        code_user, 
                        prefix,
                        firstname,
                        lastname,
                        phone_number,
                        email,
                        address,
                        district_id,
                        amphur_id,
                        province_id,
                        country_id,
                        postal_code,
                        channel_code,
                        price,
                        sum_price,
                        coupons_id,
                        coupons_price,
                        coupons_price_vat,
                        created_at,
                        updated_at
                        ) VALUES
                        (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), now())
                        `,
            [
              dataReq.trip_id,
              user_id,
              dataReq.invoice,
              number_order_no_vat,
              `${code_user}-${dataReq.booker_id}`,
              dataReq.booker.prefix_id,
              dataReq.booker.firstname,
              dataReq.booker.lastname,
              dataReq.booker.tel,
              dataReq.booker.email,
              dataReq.booker.address,
              dataReq.booker.district_id,
              dataReq.booker.amphur_id,
              dataReq.booker.province_id,
              dataReq.booker.country_id,
              dataReq.booker.postal_code,
              dataReq.payment_channel,
              dataReq.price,
              dataReq.sum_price,
              dataReq.coupon_id,
              dataReq.coupons_price,
              dataReq.coupons_price_vat,
            ]
          );
        } else {
          //In case : There is vat in the order
          // In case : there is only vat in the order
          if (
            order_product_check_vat.filter((e) => e.status_vat === 1).length ===
            order_product_check_vat.length
          ) {
            [save_order] = await pool.query(
              `
                        INSERT INTO \`order\` (
                        trip_id,
                        users_applications_id, 
                        number_order, 
                        number_order_vat,
                        code_user, 
                        prefix,
                        firstname,
                        lastname,
                        phone_number,
                        email,
                        address,
                        district_id,
                        amphur_id,
                        province_id,
                        country_id,
                        postal_code,
                        channel_code,
                        price,
                        sum_price,
                        coupons_id,
                        coupons_price,
                        coupons_price_vat,
                        created_at,
                        updated_at
                        ) VALUES
                        (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), now())
                        `,
              [
                dataReq.trip_id,
                user_id,
                dataReq.invoice,
                number_order_vat,
                `${code_user}-${dataReq.booker_id}`,
                dataReq.booker.prefix_id,
                dataReq.booker.firstname,
                dataReq.booker.lastname,
                dataReq.booker.tel,
                dataReq.booker.email,
                dataReq.booker.address,
                dataReq.booker.district_id,
                dataReq.booker.amphur_id,
                dataReq.booker.province_id,
                dataReq.booker.country_id,
                dataReq.booker.postal_code,
                dataReq.payment_channel,
                dataReq.price,
                dataReq.sum_price,
                dataReq.coupon_id,
                dataReq.coupons_price,
                dataReq.coupons_price_vat,
              ]
            );
          } else {
            // In case : there is no vat and vat in the order
            [save_order] = await pool.query(
              `
                      INSERT INTO \`order\` (
                      trip_id,
                      users_applications_id, 
                      number_order, 
                      number_order_vat,
                      number_order_no_vat,
                      code_user, 
                      prefix,
                      firstname,
                      lastname,
                      phone_number,
                      email,
                      address,
                      district_id,
                      amphur_id,
                      province_id,
                      country_id,
                      postal_code,
                      channel_code,
                      price,
                      sum_price,
                      coupons_id,
                      coupons_price,
                      coupons_price_vat,
                      created_at,
                      updated_at
                      ) VALUES
                      (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), now())
                      `,
              [
                dataReq.trip_id,
                user_id,
                dataReq.invoice,
                number_order_vat,
                number_order_no_vat,
                `${code_user}-${order.booker_id}`,
                dataReq.booker.prefix_id,
                dataReq.booker.firstname,
                dataReq.booker.lastname,
                dataReq.booker.tel,
                dataReq.booker.email,
                dataReq.booker.address,
                dataReq.booker.district_id,
                dataReq.booker.amphur_id,
                dataReq.booker.province_id,
                dataReq.booker.country_id,
                dataReq.booker.postal_code,
                dataReq.booker.payment_channel,
                dataReq.price,
                dataReq.sum_price,
                dataReq.coupon_id,
                dataReq.coupons_price,
                dataReq.coupons_price_vat,
              ]
            );
          }
        }

        if (save_order.affectedRows > 0) {
          //Insert Order Travelers And Order Product
          //Insert Order Product
          for (const order_product of dataReq.order_product) {
            for (const item of order_product.days_and_counts) {
              const [save_order_product] = await pool.query(
                `
                              INSERT INTO order_product (
                              order_id,
                              products_id,
                              products_plans_id,
                              adult_count,
                              child_count,
                              status_download,
                              created_at,
                              updated_at
                              ) VALUES 
                              (?, ?, ?, ?, ?, ?, now(), now())
                          `,
                [
                  save_order.insertId,
                  order_product.products_id,
                  order_product.products_plans_id,
                  item.adult_count,
                  item.child_count,
                  order_product.status_download,
                ]
              );

              if (save_order_product.affectedRows > 0) {
                //Traveler ที่วไป
                const order_traveler_filter = dataReq.order_traveler.filter(
                  (e) =>
                    e.products_id === order_product.products_id &&
                    e.day === item.day
                );

                //Insert Order Travelers
                for (const item2 of order_traveler_filter) {
                  if (item2.type_product_id === 6) {
                    await pool.query(
                      `
                                    INSERT INTO order_traveler (
                                        order_id,
                                        order_product_id,
                                        products_id,
                                        products_plans_id,
                                        sub_type_product_id,
                                        type,
                                        type_en,
                                        prefix,
                                        firstname,
                                        lastname,
                                        gender,
                                        birthday,
                                        day_use,
                                        time_use,
                                        day_departure,
                                        passport,
                                        address,
                                        district_id,
                                        amphur_id,
                                        province_id,
                                        country_id,
                                        postal_code,
                                        price,
                                        time_start_flight,
                                        time_end_flight,
                                        outbound_flight,
                                        created_at,
                                        updated_at
                                    ) VALUES 
                                      (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
                                    `,
                      [
                        save_order.insertId,
                        save_order_product.insertId,
                        item2.products_id,
                        item2.products_plans_id,
                        item2.sub_type_product_id,
                        item2.type,
                        item2.type_en,
                        item2.prefix,
                        item2.traveler.firstname,
                        item2.traveler.lastname,
                        item2.traveler.name_th,
                        item2.traveler.birthday,
                        item2.day_use || item2.day,
                        item2.time_use,
                        item2.day_departure,
                        item2.traveler.passport,
                        item2.traveler.address,
                        item2.traveler.district_id,
                        item2.traveler.amphur_id,
                        item2.traveler.province_id,
                        item2.traveler.country_id,
                        item2.traveler.postal_code,
                        item2.price,
                        item2.time_start_flight,
                        item2.time_end_flight,
                        item2.outbound_flight,
                      ]
                    );
                  } else {
                    await pool.query(
                      `
                                  INSERT INTO order_traveler (
                                      order_id,
                                      order_product_id,
                                      products_id,
                                      products_plans_id,
                                      sub_type_product_id,
                                      type,
                                      type_en,
                                      prefix,
                                      firstname,
                                      lastname,
                                      gender,
                                      birthday,
                                      day_use,
                                      time_use,
                                      day_departure,
                                      passport,
                                      address,
                                      district_id,
                                      amphur_id,
                                      province_id,
                                      country_id,
                                      postal_code,
                                      price,
                                      time_start_flight,
                                      time_end_flight,
                                      outbound_flight,
                                      created_at,
                                      updated_at
                                  ) VALUES 
                                    (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
                                  `,
                      [
                        save_order.insertId,
                        save_order_product.insertId,
                        item2.products_id,
                        item2.products_plans_id,
                        item2.sub_type_product_id,
                        item2.type,
                        item2.type_en,
                        item2.traveler.prefix_id,
                        item2.traveler.firstname,
                        item2.traveler.lastname,
                        item2.traveler.name_th,
                        item2.traveler.birthday,
                        item2.day_use,
                        item2.time_use,
                        item2.day_departure,
                        item2.traveler.passport,
                        item2.traveler.address,
                        item2.traveler.district_id,
                        item2.traveler.amphur_id,
                        item2.traveler.province_id,
                        item2.traveler.country_id,
                        item2.traveler.postal_code,
                        item2.price,
                        item2.time_start_flight,
                        item2.time_end_flight,
                        item2.outbound_flight,
                      ]
                    );
                  }
                }
              }
            }
          }
        } else {
          res.status(500).json({ error: "Failed to insert order." });
        }

        //Payment Process
        const [order_result] = await pool.query(
          `
                          SELECT * FROM \`order\` WHERE order_id = ?
                        `,
          [save_order.insertId]
        );

        if (order_result.length === 0) {
          return res
            .status(404)
            .json({ error: "error creating order, please try again" });
        }

        //Cutting coupon process
        if (dataReq.coupon_id) {
          const order_result_coupon = order_result[0].coupons_id;
          const order_users_applications_id =
            order_result[0].users_applications_id;

          //check how many coupon left
          const [coupon_get] = await pool.query(
            `SELECT * FROM users_applications_coupons WHERE users_applications_id = ? AND coupons_id = ?`,
            [order_users_applications_id, order_result_coupon]
          );
          if (coupon_get.length === 0) {
            return res.status(404).json({ error: "Coupon not found." });
          }

          // Update the coupon usage count and set used_at timestamp
          const update_coupon_usage = coupon_get[0].usage + 1;
          const [coupon_cutting_result] = await pool.query(
            `
                           UPDATE users_applications_coupons SET \`usage\` = ?, used_at = NOW() WHERE users_applications_id = ? AND coupons_id = ?
                        `,
            [
              update_coupon_usage,
              order_users_applications_id,
              order_result_coupon,
            ]
          );

          // if coupon_cutting_result not update response errror
          if (coupon_cutting_result.affectedRows === 0) {
            return res
              .status(500)
              .json({ error: "Failed to update coupon usage." });
          }
        }

        //Check if there are any voucher products in the order, if yes, update status_voucher to 1
        const [rows_check_voucher] = await pool.query(
          `
                    SELECT products.type_form_linktivity, order_traveler.products_id 
                    FROM order_traveler 
                    JOIN products ON products.products_id = order_traveler.products_id
                    WHERE order_traveler.order_id = ?
                  `,
          [order_result[0].order_id]
        );

        //type_form_linktivity = 10 is the products that are voucher type
        const voucher_products_get = rows_check_voucher.filter(
          (e) => e.type_form_linktivity === 10
        );

        if (voucher_products_get.length > 0) {
          // Update status_voucher to 1
          await pool.query(
            `
                      UPDATE \`order\` SET status_voucher = 1 WHERE order_id = ?
                    `,
            [order_result[0].order_id]
          );
        }

        //If all every order got created completely
        const invoiceNo = order_result[0].number_order;
        const description = "JAP payment gateway";
        const amount = order_result[0].sum_price;
        let payload1;

        if (dataReq.payment_channel === "utrip") {
          payload1 = {
            merchantID: "764764000014153",
            invoiceNo: invoiceNo,
            description: description,
            amount: amount,
            currencyCode: "THB",
            paymentChannel: ["CC"],
            userDefined1: "550130",
            userDefined2: "55013000",
            frontendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2ptest`,
            backendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2p`,
          };
        } else {
          payload1 = {
            merchantID: "764764000014153",
            invoiceNo: invoiceNo,
            description: description,
            amount: amount,
            currencyCode: "THB",
            paymentChannel: [dataReq.payment_channel],
            frontendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2ptest`,
            backendReturnUrl: `${process.env.API_WEB_ORIGIN}/api/order/checkstate2c2p`,
          };
        }

        // const secretKey = process.env.SECRETKEY2C2P;
        const secretKey = process.env.SECRETKEY2C2P;
        const token = jwt.sign(payload1, secretKey, { expiresIn: "24h" });
        const data1 = {
          payload: token,
        };

        const options = {
          method: "POST",
          url: process.env.API2C2P,
          // url: "https://sandbox-pgw.2c2p.com/payment/4.3/paymenttoken",
          headers: {
            "Content-Type": "application/json",
          },
          data: data1,
        };
        axios(options)
          .then(async function (response) {
            const payload = response.data.payload;

            if (!payload) {
              throw new Error("No payload returned from 2C2P");
            }

            const decoded = jwt.verify(payload, secretKey);
            await pool.query(
              `UPDATE \`order\` SET payment_url = ? WHERE number_order = ?`,
              [decoded.webPaymentUrl, invoiceNo]
            );
            res.send({ webPaymentUrl: decoded.webPaymentUrl });
          })
          .catch(function (error) {
            console.error(error); // Display an error if there's an issue with the request
          });
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  likeTrip: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }
        const user_id = sessionData.profile_id;
        const { action, trip_id } = req.body;

        if (action === "like") {
          await pool.query(
            `
          INSERT INTO trip_user_favorites (user_id, trip_id)
          VALUES (?, ?)
          `,
            [user_id, trip_id]
          );
          res.json({ success: true, message: "The trip is favorite now" });
        } else if (action === "unlike") {
          await pool.query(
            `
          DELETE FROM trip_user_favorites WHERE user_id = ? AND trip_id = ?
          `,
            [user_id, trip_id]
          );
          res.json({ success: true, message: "The trip is unfavorite now" });
        } else {
          res.status(400).json({ message: "No action found" });
        }
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  allCities: async (_, res) => {
    try {
      const [rows] = await pool.query(`
        SELECT * FROM city_trip WHERE deleted_at IS NULL
      `);
      res.json(rows);
    } catch (error) {
      console.error(error);
      res.status(500).json({ success: false, error: error.message });
    }
  },
  allCategories: async (_, res) => {
    try {
      const [rows] = await pool.query(`
        SELECT DISTINCT tags.tags_id, tags.name
      FROM tags_tourism_trip 
      JOIN tags ON tags.tags_id = tags_tourism_trip.tags_id
      JOIN tourism_trip ON tourism_trip.tourism_trip_id = tags_tourism_trip.tourism_trip_id
      WHERE tourism_trip.deleted_at IS NULL
      `);
      res.json(rows);
    } catch (error) {
      console.error(error);
      res.status(500).json({ success: false, error: error.message });
    }
  },
  allLocations: async (req, res) => {
    try {
      let { search, filter, city, categories, budget_range } = req.query;
      const page = parseInt(req.query.page) || null;
      const limit = parseInt(req.query.limit) || null;
      const offset = (page - 1) * limit;

      if (budget_range) {
        budget_range = budget_range.split(",").map((item) => parseFloat(item));
      }
      if (categories) {
        categories = categories.split(",");
      }

      let rows = [];
      if (page && limit) {
        [rows] = await pool.query(
          `
        SELECT 
          tourism_trip.*, 
          city_trip.name AS city,
          GROUP_CONCAT(tags.tags_id ORDER BY tags.tags_id ASC) AS tags
        FROM tourism_trip
        JOIN city_trip ON city_trip.city_trip_id = tourism_trip.city_trip_id
        JOIN tags_tourism_trip ON tags_tourism_trip.tourism_trip_id = tourism_trip.tourism_trip_id
        JOIN tags ON tags.tags_id = tags_tourism_trip.tags_id   
        WHERE tourism_trip.deleted_at IS NULL
        ${search ? `AND tourism_trip.tourism_name LIKE "%${search}%"` : ""}
        ${city && city !== "all" ? `AND city_trip.name = "${city}"` : ""}
        ${
          budget_range && budget_range[0] === budget_range[1]
            ? `AND tourism_trip.minPrice >= ${budget_range[1]}`
            : budget_range
            ? `AND (tourism_trip.minPrice >= ${budget_range[0]} && tourism_trip.minPrice <= ${budget_range[1]})`
            : ""
        }
        GROUP BY tourism_trip.tourism_trip_id, tourism_trip.tourism_name
        ${
          categories && categories.length > 0
            ? categories
                .map(
                  (category, index) =>
                    `${
                      index === 0 ? `HAVING tags LIKE "%${category}%"` : ""
                    } OR tags LIKE "%${category}%"`
                )
                .join(" ")
            : ""
        }
        ${
          filter === "price-low" && filter !== "all"
            ? `ORDER BY tourism_trip.minPrice ASC`
            : ""
        }
        ${
          filter === "price-high" && filter !== "all"
            ? `ORDER BY tourism_trip.minPrice DESC`
            : ""
        }
        LIMIT ? OFFSET ?
      `,
          [limit, offset]
        );
      } else {
        [rows] = await pool.query(`
        SELECT 
          tourism_trip.*, 
          city_trip.name AS city,
          GROUP_CONCAT(tags.tags_id ORDER BY tags.tags_id ASC) AS tags
        FROM tourism_trip
        JOIN city_trip ON city_trip.city_trip_id = tourism_trip.city_trip_id
        JOIN tags_tourism_trip ON tags_tourism_trip.tourism_trip_id = tourism_trip.tourism_trip_id
        JOIN tags ON tags.tags_id = tags_tourism_trip.tags_id   
        WHERE tourism_trip.deleted_at IS NULL
        ${search ? `AND tourism_trip.tourism_name LIKE "%${search}%"` : ""}
        ${city && city !== "all" ? `AND city_trip.name = "${city}"` : ""}
        ${
          budget_range && budget_range[0] === budget_range[1]
            ? `AND tourism_trip.minPrice >= ${budget_range[1]}`
            : budget_range
            ? `AND (tourism_trip.minPrice >= ${budget_range[0]} && tourism_trip.minPrice <= ${budget_range[1]})`
            : ""
        }
        GROUP BY tourism_trip.tourism_trip_id, tourism_trip.tourism_name
        ${
          categories && categories.length > 0
            ? categories
                .map(
                  (category, index) =>
                    `${
                      index === 0 ? `HAVING tags LIKE "%${category}%"` : ""
                    } OR tags LIKE "%${category}%"`
                )
                .join(" ")
            : ""
        }
        ${
          filter === "price-low" && filter !== "all"
            ? `ORDER BY tourism_trip.minPrice ASC`
            : ""
        }
        ${
          filter === "price-high" && filter !== "all"
            ? `ORDER BY tourism_trip.minPrice DESC`
            : ""
        }
      `);
      }

      let [count] = await pool.query(`
        SELECT COUNT(*) AS count
        FROM tourism_trip
        JOIN city_trip ON city_trip.city_trip_id = tourism_trip.city_trip_id
        JOIN tags_tourism_trip ON tags_tourism_trip.tourism_trip_id = tourism_trip.tourism_trip_id
        JOIN tags ON tags.tags_id = tags_tourism_trip.tags_id   
        WHERE tourism_trip.deleted_at IS NULL
        ${search ? `AND tourism_trip.tourism_name LIKE "%${search}%"` : ""}
        ${city && city !== "all" ? `AND city_trip.name = "${city}"` : ""}
        ${
          budget_range && budget_range[0] === budget_range[1]
            ? `AND tourism_trip.minPrice >= ${budget_range[1]}`
            : budget_range
            ? `AND (tourism_trip.minPrice >= ${budget_range[0]} && tourism_trip.minPrice <= ${budget_range[1]})`
            : ""
        }
        GROUP BY tourism_trip.tourism_trip_id, tourism_trip.tourism_name
        ${
          categories && categories.length > 0
            ? categories
                .map(
                  (category, index) =>
                    `${
                      index === 0 ? `HAVING tags LIKE "%${category}%"` : ""
                    } OR tags LIKE "%${category}%"`
                )
                .join(" ")
            : ""
        }
        ${
          filter === "price-low" && filter !== "all"
            ? `ORDER BY tourism_trip.minPrice ASC`
            : ""
        }
        ${
          filter === "price-high" && filter !== "all"
            ? `ORDER BY tourism_trip.minPrice DESC`
            : ""
        }
      `);
      count = count.length;

      rows = await Promise.all(
        rows.map(async (item) => {
          let [tags] = await pool.query(
            `
          SELECT * FROM tags_tourism_trip 
          JOIN tags ON tags.tags_id  = tags_tourism_trip.tags_id
          WHERE tags_tourism_trip.tourism_trip_id = ?
          `,
            [item.tourism_trip_id]
          );
          tags = tags.map((item) => item.name.replace("#", ""));

          return { ...item, tags };
        })
      );

      res.json({
        data: rows,
        count: count,
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ success: false, error: error.message });
    }
  },
  saveItineraryFromFilter: async (req, res) => {
    try {
      const { days, note, location } = req.body;
      const id = uuidv4();
      const message_request = `
      ฉันอยากสร้างแผนการเดินทางโดยสถานที่ที่ไปจะต้องมีข้อมูลสถานที่ ${
        location.tourism_name
      } และไป ${days} วัน
      ${note ? `พร้อมทั้งมีสิ่งเพิ่มเติมคือ ${note}` : ""}
      `;

      try {
        response = await axios.post(
          `https://ai.nooxs.com/webhook/2f796810-c5be-4571-911c-bcbcd01d0c4b`,
          {
            session_id: id,
            message_request: message_request,
            type: "text",
            base64: null,
          }
        );
        console.log(response.data);
      } catch (error) {
        console.error(error);
      }
      const json_itinerary = response.data.json;
      const trip_stringify = JSON.stringify(json_itinerary);

      await pool.query(
        `INSERT INTO trip_itineraries (trip_id, content, is_from_filter)
        VALUE (?, ?, ?)
      `,
        [id, trip_stringify, 1]
      );

      res.json({ message: "Itinerary got saved", trip_id: id });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  recommendedTrips: async (req, res) => {
    try {
      let { search, sort_by, duration, rating, budget_range } = req.query;
      const page = parseInt(req.query.page) || null;
      const limit = parseInt(req.query.limit) || null;
      const offset = (page - 1) * limit;
      if (budget_range) {
        budget_range = budget_range.split(",").map((item) => parseFloat(item));
      }

      let rows = [];
      if (page && limit) {
        [rows] = await pool.query(
          `SELECT * FROM trip_user_itineraries WHERE is_recommended_package = ?
        ${search ? `AND trip_user_itineraries.content LIKE "%${search}%"` : ""}
        ${duration ? `AND trip_user_itineraries.days = ${duration}` : ""}
        ${
          rating && rating !== "all"
            ? `AND trip_user_itineraries.scores >= ${rating}`
            : ""
        }
        ${
          budget_range && budget_range[0] === budget_range[1]
            ? `AND trip_user_itineraries.average_expense >= ${budget_range[1]}`
            : budget_range
            ? `AND (trip_user_itineraries.average_expense >= ${budget_range[0]} && trip_user_itineraries.average_expense <= ${budget_range[1]})`
            : ""
        }
         ${
           sort_by === "price-low" && sort_by !== "all"
             ? `ORDER BY trip_user_itineraries.average_expense ASC`
             : ""
         }
         ${
           sort_by === "price-high" && sort_by !== "all"
             ? `ORDER BY trip_user_itineraries.average_expense DESC`
             : ""
         }
        ${
          sort_by === "rating" && sort_by !== "all"
            ? `ORDER BY trip_user_itineraries.scores DESC`
            : ""
        }
         ${
           sort_by === "duration" && sort_by !== "all"
             ? `ORDER BY trip_user_itineraries.days ASC`
             : ""
         }
        LIMIT ? OFFSET ?
        `,
          [1, limit, offset]
        );
      } else {
        [rows] = await pool.query(
          `SELECT * FROM trip_user_itineraries WHERE is_recommended_package = ?
        ${search ? `AND trip_user_itineraries.content LIKE "%${search}%"` : ""}
        ${duration ? `AND trip_user_itineraries.days = ${duration}` : ""}
        ${
          rating && rating !== "all"
            ? `AND trip_user_itineraries.scores >= ${rating}`
            : ""
        }
        ${
          budget_range && budget_range[0] === budget_range[1]
            ? `AND trip_user_itineraries.average_expense >= ${budget_range[1]}`
            : budget_range
            ? `AND (trip_user_itineraries.average_expense >= ${budget_range[0]} && trip_user_itineraries.average_expense <= ${budget_range[1]})`
            : ""
        }
         ${
           sort_by === "price-low" && sort_by !== "all"
             ? `ORDER BY trip_user_itineraries.average_expense ASC`
             : ""
         }
         ${
           sort_by === "price-high" && sort_by !== "all"
             ? `ORDER BY trip_user_itineraries.average_expense DESC`
             : ""
         }
        ${
          sort_by === "rating" && sort_by !== "all"
            ? `ORDER BY trip_user_itineraries.scores DESC`
            : ""
        }
         ${
           sort_by === "duration" && sort_by !== "all"
             ? `ORDER BY trip_user_itineraries.days ASC`
             : ""
         }
        `,
          [1]
        );
      }

      let [count] = await pool.query(
        `SELECT COUNT(*) AS count FROM trip_user_itineraries WHERE is_recommended_package = ?
          ${
            search ? `AND trip_user_itineraries.content LIKE "%${search}%"` : ""
          }
        ${search ? `AND trip_user_itineraries.content LIKE "%${search}%"` : ""}
        ${duration ? `AND trip_user_itineraries.days = ${duration}` : ""}
        ${
          rating && rating !== "all"
            ? `AND trip_user_itineraries.scores >= ${rating}`
            : ""
        }
        ${
          budget_range && budget_range[0] === budget_range[1]
            ? `AND trip_user_itineraries.average_expense >= ${budget_range[1]}`
            : budget_range
            ? `AND (trip_user_itineraries.average_expense >= ${budget_range[0]} && trip_user_itineraries.average_expense <= ${budget_range[1]})`
            : ""
        }
         ${
           sort_by === "price-low" && sort_by !== "all"
             ? `ORDER BY trip_user_itineraries.average_expense ASC`
             : ""
         }
         ${
           sort_by === "price-high" && sort_by !== "all"
             ? `ORDER BY trip_user_itineraries.average_expense DESC`
             : ""
         }
        ${
          sort_by === "rating" && sort_by !== "all"
            ? `ORDER BY trip_user_itineraries.scores DESC`
            : ""
        }
         ${
           sort_by === "duration" && sort_by !== "all"
             ? `ORDER BY trip_user_itineraries.days ASC`
             : ""
         }
        `,
        [1]
      );
      count = count[0].count;

      rows = await Promise.all(
        rows.map(async (row) => {
          const content = JSON.parse(row.content);

          let is_favorite = 0;
          const sessionData = await new Promise((resolve, reject) => {
            req.sessionStore.get(req.sessionID, (err, sessionData) => {
              if (err) {
                reject(err);
              }
              resolve(sessionData);
            });
          });
          if (sessionData) {
            const user_id = sessionData.profile_id;
            const [rows_user_favorites] = await pool.query(
              `SELECT * FROM trip_user_favorites WHERE user_id = ? AND trip_id = ?`,
              [user_id, row.trip_user_itinerary_id]
            );
            if (rows_user_favorites && rows_user_favorites.length > 0) {
              is_favorite = 1;
            }
          }

          let cities = content.itinerary.map((item) => item.city);
          cities = [...new Set(cities)];

          return {
            trip_user_itinerary_id: row.trip_user_itinerary_id,
            img: content.img,
            name_trip: content.name_trip,
            scores: row.scores,
            days: row.days,
            cities: cities,
            average_expense: row.average_expense,
            is_favorite: is_favorite,
          };
        })
      );

      let [original_count] = await pool.query(
        `
        SELECT COUNT(*) AS count FROM trip_user_itineraries WHERE is_recommended_package = ?
        `,
        [1]
      );
      original_count = original_count[0].count;

      res.json({
        trips: rows,
        count: count,
        original_count: original_count,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
  favoriteTrips: async (req, res) => {
    try {
      req.sessionStore.get(req.sessionID, async (err, sessionData) => {
        if (err) {
          console.error("Error accessing session:", err);
          return res.status(500).json({ "Internal server error": err });
        }

        if (!sessionData) {
          return res.status(404).json("Session not found");
        }
      const page = parseInt(req.query.page);
      const limit = parseInt(req.query.limit); 
      const offset = (page - 1) * limit;
      const user_id = sessionData.profile_id;

      let rows = [];
      if(page && limit) {
         [rows] = await pool.query(`
        SELECT * FROM trip_user_favorites 
        JOIN trip_user_itineraries ON
          	trip_user_itineraries.trip_user_itinerary_id = trip_user_favorites.trip_id
        WHERE user_id = ?
        LIMIT ? OFFSET ?
      `, [user_id, limit, offset]);
      } else {
         [rows] = await pool.query(`
        SELECT * FROM trip_user_favorites 
        JOIN trip_user_itineraries ON
          	trip_user_itineraries.trip_user_itinerary_id = trip_user_favorites.trip_id
        WHERE user_id = ?
      `, [user_id]);
      }

      rows = await Promise.all(
        rows.map(async (row) => {
          const content = JSON.parse(row.content);

          let is_favorite = 0;
          const sessionData = await new Promise((resolve, reject) => {
            req.sessionStore.get(req.sessionID, (err, sessionData) => {
              if (err) {
                reject(err);
              }
              resolve(sessionData);
            });
          });
          if (sessionData) {
            const user_id = sessionData.profile_id;
            const [rows_user_favorites] = await pool.query(
              `SELECT * FROM trip_user_favorites WHERE user_id = ? AND trip_id = ?`,
              [user_id, row.trip_user_itinerary_id]
            );
            if (rows_user_favorites && rows_user_favorites.length > 0) {
              is_favorite = 1;
            }
          }

          let cities = content.itinerary.map((item) => item.city);
          cities = [...new Set(cities)];

          return {
            trip_user_itinerary_id: row.trip_user_itinerary_id,
            img: content.img,
            name_trip: content.name_trip,
            scores: row.scores,
            days: row.days,
            cities: cities,
            average_expense: row.average_expense,
            is_favorite: is_favorite,
          };
        })
      );

     let [count] = await pool.query(`
        SELECT COUNT(*) AS count FROM trip_user_favorites 
        WHERE user_id = ?
      `, [user_id]);
      count = count[0].count;

      res.json({
        trips: rows,
        count: count,
      });

      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, error: err.message });
    }
  },
};
module.exports = tripController;
