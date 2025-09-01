const pool = require("../../database/index");
const jwt = require("jsonwebtoken");
const bcrypt = require('bcrypt');
const fs = require('fs');
const path = require('path');
const dayjs = require('dayjs');
const isSameOrBefore = require('dayjs/plugin/isSameOrBefore');
const e = require("express");
const it = require("it");
const nodemailer = require("nodemailer");

let transporter = nodemailer.createTransport({
  host: "mail.jobbkk.com",
  port: 25,
  secure: false,
  auth: {
    user: "system@japanallpass.com",
    pass: "Njnosxs123!@#",
  },
});

function modDri(numId) {
  const sub1 = numId % 16;
  const sub1Hex = sub1.toString(16).padStart(2, '0').toUpperCase();
  const sub2 = numId % 4096;
  const sub2Hex = sub2.toString(16).padStart(3, '0').toUpperCase();
  const sub3Hex = numId.toString(16).padStart(6, '0').toUpperCase();

  return `${sub1Hex}/${sub2Hex}/${sub3Hex}`;
}
async function Sendmail(id,mailOptions) {
    let data = ''
    transporter.sendMail(mailOptions, async function (error, info) {
        if (error) {
          console.log(error);
          return res
            .status(500)
            .send({ status: "failed", message: error.message });
        } else {
            let sql = `
                UPDATE hote_order
                SET 
                    status_mail = ?,
                    updated_at = NOW()
                WHERE id = ?`
            const values = [1, id];
            data = await pool.query(sql, values);
            return data.affectedRows
        }
    });
  return data.affectedRows === 0
}
async function Addimages(req) {
    try {
        const id = req.body.hotel_id
        const [existingImageResult] = await pool.query(
          `SELECT image FROM hotel WHERE id = ?`,
          [id]
        );
        if (existingImageResult.length === 0) {
            return res.status(404).json({ message: 'User not found' });
        }
        const existingImageUrl = existingImageResult[0].image;
        if (existingImageUrl) {
          // Replace the virtual path /public-images with the actual path /public/images
          const relativePath = existingImageUrl.replace('/public-images', '/public/images');
          const existingImagePath = path.join(__dirname, '..', '..', relativePath);
          console.log('existingImagePath: ',existingImagePath)
          // Check if the file exists and delete it
          if (fs.existsSync(existingImagePath)) {
            fs.unlinkSync(existingImagePath); // Delete the file
          }
        } //filename
        const image = []
        for(const i of req.files){
            const imageUrl = `/public-images/room_imges/${modDri(id)}/${i.filename}`;
            // console.log('imageUrl: ',imageUrl)
            image.push(imageUrl)
        }
        const url = image.join(', ')
        return url
    } catch (error) {
        console.error('Error:', error);
        res.status(500).send('Internal Server Error');
    }
}

async function SaveProductPlans(body,image) {
  try {
    const hotelId = body.hotel_id;
    const roomCode = body.room_code;
    let affectedRows = 0
    let data2 = ''
    let sql = `
        SELECT
            p.products_id,
            hp.id AS hotel_plans_id,
            hp.price
        FROM products p
        join hotel h ON p.id_api = h.id
        join hotel_plans hp ON h.id = hp.hotel_id
        WHERE p.id_api = ? AND p.source = ? AND hp.room_code = ?`
    const [data] = await pool.query(sql, [hotelId, 'hotel_hokuto', roomCode]);
    let sqlType = `
        SELECT
            name
        FROM hotel_type
        WHERE id = ?`
    const [type] = await pool.query(sqlType, [body.type]);
    let sqlUob = `
        SELECT
            price_thb
        FROM currency_uob
        WHERE name = ?`
    const [uob] = await pool.query(sqlUob, ['JPY']);
    if (data.length > 0) {
        const products_id = data[0].products_id || 0
        const hotel_plans_id = data[0].hotel_plans_id || 0
        const price = data[0].price || 0
        const priceTH = price*uob[0].price_thb
        let query = `
            INSERT INTO products_plans (
                products_id,
                hotels_plans_id,
                day,
                name,
                original_amount,
                initial_price,
                created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `;
        const values = [
            products_id,
            hotel_plans_id,
            type[0].name,
            type[0].name,
            price,
            priceTH,
            new Date()
        ];
        const [plans] = await pool.query(query, values);
        data2 = plans
        // let sqlPlans = `
        //     SELECT
        //         products_plans_id
        //     FROM products_plans
        //     WHERE hotels_plans_id = ?`
        // const [products_plans] = await pool.query(sqlPlans, [hotel_plans_id]);
        // let queryImage = `
        //     INSERT INTO products_plans_img (
        //         products_id,
        //         products_plans_id,
        //         url_img,
        //         number,
        //         created_at
        //     ) VALUES (?, ?, ?, ?, ?)
        // `;
        // const Image2 = image.split(',')
        // let number = 1
        // for(const i of Image2){
        //     const valuesImage = [
        //         products_id,
        //         products_plans[0].products_plans_id,
        //         i,
        //         number,
        //         new Date()
        //     ];
        //     number++
        //     const [image3] = await pool.query(queryImage, valuesImage);
        //     data2 = image3
        // }
        return data2
    }
    return affectedRows
  } catch (error) {
    console.error('Error:', error);
    res.status(500).send('Internal Server Error');
  }
}

async function UpdateProductPlans(body,type,image) {
  try {
    const roomCode = body.room_code;
    const status = body.status
    let affectedRows = 0;
    let sql1 = `
        SELECT
            hotel_id
        FROM hotel_plans
        WHERE room_code = ?`
    const [hotel] = await pool.query(sql1, [roomCode]);
    const hotelId = hotel[0].hotel_id;
    let sql = `
        SELECT
            p.products_id,
            hp.id AS hotel_plans_id,
            hp.price
        FROM products p
        join hotel h ON p.id_api = h.id
        join hotel_plans hp ON h.id = hp.hotel_id
        WHERE p.id_api = ? AND p.source = ? AND hp.room_code = ?`
    const [data] = await pool.query(sql, [hotelId, 'hotel_hokuto', roomCode]);
    let sqlUob = `
        SELECT
            price_thb
        FROM currency_uob
        WHERE name = ?`
    const [uob] = await pool.query(sqlUob, ['JPY']);
    if (data.length > 0) {
        const products_id = data[0].products_id || 0
        const hotel_plans_id = data[0].hotel_plans_id || 0
        const price = data[0].price || 0
        const priceTH = price * (uob[0].price_thb)
        let sqlPlans = `
            SELECT
                products_plans_id
            FROM products_plans
            WHERE hotels_plans_id = ?`
        const [products_plans] = await pool.query(sqlPlans, [hotel_plans_id]);
        if(products_plans.length > 0){
            const products_plans_id = products_plans[0].products_plans_id || 0
            // let sql2 = `
            //     SELECT
            //         name
            //     FROM hotel_type
            //     WHERE id = ?`
            // const [typeName] = await pool.query(sql2, [type]);
            if(status == 1){
                let sqlUpdate = `
                    UPDATE products_plans
                    SET 
                        original_amount = ?, 
                        initial_price = ?,
                        updated_at = ?
                    WHERE products_plans_id = ?`;
                const values = [ price, priceTH,new Date(), products_plans_id];
                const data2 = await pool.query(sqlUpdate, values);
                return data2
            }else{
                let sqlUpdate = `
                    UPDATE products_plans
                    SET 
                        original_amount = ?, 
                        initial_price = ?,
                        status,
                        updated_at = NOW()
                    WHERE products_plans_id = ?`;
                const values = [ price, priceTH, status, products_plans_id];
                const data2 = await pool.query(sqlUpdate, values);
                return data2
            }
            // let sql4 = `
            //     SELECT
            //         products_plans_img_id,
            //         url_img
            //     FROM products_plans_img
            //     WHERE products_plans_id = ?`
            // const [dataImage] = await pool.query(sql4, [products_plans[0].products_plans_id]);
            // const imageDB = []
            // const images = image.split(',')
            // for(const i of dataImage){
            //     imageDB.push(i.url_img)
            // }
            // หาค่าที่อยู่ใน imageDB แต่ไม่อยู่ใน images
            // const DeleteImg = imageDB.filter(url => !images.includes(url));
            // const updateImg = images.filter(url => !imageDB.includes(url));
            // for(const i of DeleteImg){
            //     if (i) {
            //         // Replace the virtual path /public-images with the actual path /public/images
            //         const relativePath = i.replace('/public-images', '/public/images');
            //         const existingImagePath = path.join(__dirname, '..', '..', relativePath);
            //         // Check if the file exists and delete it
            //         if (fs.existsSync(existingImagePath)) {
            //             fs.unlinkSync(existingImagePath); // Delete the file
            //         }
            //         let sqlDelete = `
            //         DELETE 
            //         FROM products_plans_img 
            //         WHERE url_img = ?
            //         `
            //         await pool.query(sqlDelete, i);
            //     } //filename
            // }
            // let number = 1
            // if(updateImg.length > 0){
            //     for(const i of updateImg){
            //         let sqlimage = `
            //             INSERT INTO products_plans_img (
            //                 products_id,
            //                 products_plans_id,
            //                 url_img,
            //                 number,
            //                 created_at
            //             ) VALUES (?, ?, ?, ?, ?)`
            //         const values = [products_id, products_plans[0].products_plans_id, i, number, new Date()];
            //         number++
            //         const data = await pool.query(sqlimage, values);
            //         return data
            //     }
            // }
            affectedRows === 2
            return affectedRows
        }
    }
    return affectedRows
  } catch (error) {
    console.error('Error:', error);
    res.status(500).send('Internal Server Error');
  }
}

// async function totalInUse(hotel_stock_id, hotel_plans_id,date,inUse) {
//   try {
//     const sql = `
//         SELECT 
//             *
//         FROM hote_order
//         WHERE check_in = ?
//             AND  hotel_plans_id = ?`
//     const [rows] = await pool.query(sql, [date, hotel_plans_id]);
//     let sql2 = `
//         UPDATE hotel_stock
//         SET 
//             in_use = ?, 
//             updated_at = NOW()
//         WHERE hotel_stock_id = ?`;
    
//     // console.log('rows: ',rows)
//     // console.log('hotel_stock_id: ',hotel_stock_id,'hotel_plans_id',hotel_plans_id,'rows: ',rows.length)
//     let total = 0
//     total = rows.length
//     const values = [total, hotel_stock_id];
//     await pool.query(sql2, values);
//     return total;
//   } catch (error) {
//     console.error('Error calculating totalInUse:', error);
//     return 0;
//   }
// }
const hotelsBackofficeController = {
    LoginUser: async (req, res) => {
        try {
            const { username, password } = req.body;
            const sql = `
            SELECT 
                users_hotel.id,
                hotel.name,
                users_hotel.firstname,
                users_hotel.lastname,
                users_hotel.email,
                users_hotel.password,
                users_hotel.hotel_id,
                users_hotel.type
            FROM users_hotel 
            JOIN hotel ON hotel.id = users_hotel.hotel_id
            WHERE users_hotel.username = ? `;
            const [rows1] = await pool.query(sql, username);
            const sqlType = `
            SELECT 
                name
            FROM users_hotel_type
            WHERE id = ? `;
            const [type] = await pool.query(sqlType, rows1[0].type);

            const hashFromPHP = rows1[0]?.password;
            if(!hashFromPHP) {
                return res.status(401).json({status: false, message: 'An error occurred while logging in.'});
            }else{
                const adjustedHash = hashFromPHP.replace(/^\$2y\$/, '$2a$');
                bcrypt.compare(password, adjustedHash, function(err, result) {
                    if (err) throw err;
                    if (result) {
                        const payload1 = {
                            username: rows1[0].username,
                            password: rows1[0].password,
                        };
                        const secretKey = process.env.SECRETKEY;
                        const token = jwt.sign(payload1, secretKey, { expiresIn: "30d" });
                        res.status(200).json({status: true, message: 'Password is valid!', user_attraction_id:rows1[0].id, hotel_id:rows1[0].hotel_id, type:type[0].name ,name:rows1[0].name, firstname:rows1[0].firstname, lastname:rows1[0].lastname, tokenJWT: token,});
                    
                    } else {
                        res.status(200).json({status: true, message: 'Invalid password.'});
                    }
                });
            }
        } catch (error) {
            console.error('ข้อผิดพลาดในการเข้าสู่ระบบ:', error);
            return res.status(500).json({
                error: 'ข้อผิดพลาดภายในเซิร์ฟเวอร์',
                details: error.message
            });
        }
    },
    ResetPassword: async (req, res) => {
        try {
            const body = req.body;
            
            const saltRounds = 10; 
            const password = body.newPassword;
            // แฮชรหัสผ่านให้เสร็จสมบูรณ์
            const hashedPassword = await bcrypt.hash(password, saltRounds);
            // สร้างคำสั่ง SQL เพื่ออัปเดตรหัสผ่าน
            let sql = `
                UPDATE users_hotel
                SET password = ?, updated_at = NOW()
                WHERE email = ?`;
        
            const values = [hashedPassword, body.email];
            
            // เรียกใช้ pool.query() เพื่อทำการอัปเดตข้อมูลในฐานข้อมูล
            const [data] = await pool.query(sql, values);
            
            // ตรวจสอบผลลัพธ์การอัปเดต
            if (data.affectedRows === 0) {
                res.status(400).json({ status: false, error: "Update Unsuccessful" });
            } else {
                res.status(200).json({ status: true, message: 'Update Successful' });
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    GetRoomList: async (req, res) => {
        try {
            const {id} = req.params;
            let query = `
                SELECT
                    *
                FROM hotel_plans 
                WHERE hotel_id = ?
                AND status != 2
            `;
            let sql = `
                SELECT
                    *
                FROM hotel_type 
                WHERE id = ?
            `;
            let sql2 = `
                SELECT
                    stock
                FROM hotel_stock 
                WHERE hotel_plans_id = ?
            `;
            let sql3 = `
                SELECT
                    ho.id
                FROM hote_order ho
                JOIN order_traveler ot ON ho.order_id = ot.order_id
                WHERE ot.hotel_plans_id = ? AND ho.status_confirm = ?
            `;
            const [rows] = await pool.query(query, id);
            const data = await Promise.all(rows.map(async (row) => {
                const [type] = await pool.query(sql, row.type);
                const [stock] = await pool.query(sql2, row.id);
                const [order] = await pool.query(sql3, [row.id, 1]);
                const inUse = (row.all_room - order.length)
                const images = []
                if(row.image){
                    const image = row.image.split(',')
                    for(const i of image){
                        images.push(i)
                    }
                }
                return {
                    hotels_plans_id: row.id,
                    room_code: row.room_code,
                    hotel_id: row.hotel_id,
                    room_name: row.name || '-',
                    room_type: type.length > 0 ? type[0].name : '-',
                    category: row.category,
                    facilities: row.facilities,
                    google_map: row.google_map || '-',
                    detail: row.detail,
                    number_beds: row.number_beds,
                    number_guests: row.number_guests,
                    all_room: row.all_room,
                    remaining_rooms: inUse,
                    in_use: order.length,
                    price: row.price,
                    status: row.status,
                    created_at: row.created_at,
                    updated_at: row.updated_at,
                    image: images || [],
                };
            }));
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    GetRoomListRoomCode: async (req, res) => {
        try {
            const {room_code, hotel_id} = req.query;
            let query = `
                SELECT
                    hp.*,
                    hs.hotel_plans_id,
                    hs.hotel_stock_id,
                    hs.date,
                    hs.stock,
                    hs.in_use,
                    hs.status AS stock_status,
                    hs.created_at AS stock_created_at
                FROM hotel_plans hp
                JOIN hotel_stock hs ON hp.id = hs.hotel_plans_id
                WHERE hp.room_code = ? AND hotel_id = ?
                ORDER BY hs.date ASC
            `;
            let sql = `
                SELECT
                    *
                FROM hotel_type 
                WHERE id = ?
            `;
            const [rows] = await pool.query(query, [room_code, hotel_id]);
            console.log('rows: ',rows)
            const data = await Promise.all(rows.map(async (row) => {
                // const in_use = await totalInUse(row.hotel_stock_id, row.hotel_plans_id, row.date, row.in_use)
                // console.log('in_use: ',in_use)
                // available_room = row.stock - row.in_use
                
                const utcDate = new Date(row.date);
                // บวก 7 ชั่วโมงเป็นเวลาไทย
                const bangkokOffsetMs = 7 * 60 * 60 * 1000;
                const bangkokDate = new Date(utcDate.getTime() + bangkokOffsetMs);
                // แสดงวันที่ไทยแบบ YYYY-MM-DD
                const yyyy = bangkokDate.getFullYear();
                const mm = String(bangkokDate.getMonth() + 1).padStart(2, '0');
                const dd = String(bangkokDate.getDate()).padStart(2, '0');
                const day_use = `${yyyy}-${mm}-${dd}`;
                const [type] = await pool.query(sql, row.type);
                return {
                    hotel_stock_id: row.hotel_stock_id,
                    hotels_plans_id: row.id,
                    room_code: row.room_code,
                    hotel_id: row.hotel_id,
                    room_name: row.name,
                    stock: row.stock,
                    room_type: type[0].name,
                    category: row.category,
                    facilities: row.facilities,
                    detail: row.detail,
                    number_beds: row.number_beds,
                    number_guests: row.number_guests,
                    all_room: row.all_room,
                    remaining_rooms: row.remaining_rooms,
                    price: row.price,
                    day_use: day_use,
                    available_room: (row.stock - row.in_use),
                    in_use: row.in_use,
                    status: row.stock_status,
                    created_at: row.created_at,
                    updated_at: row.updated_at,
                };
            }));
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    AddRooms: async (req, res) => {
        try {
            const body = req.body
            const image = await Addimages(req)
            let sql = `
                SELECT
                    id,
                    room_code
                FROM hotel_plans
                WHERE room_code = ? AND hotel_id = ?`
            const [rows] = await pool.query(sql, [body.room_code, body.hotel_id]);
            let query = `
                INSERT INTO hotel_plans (
                    room_code,
                    hotel_id,
                    name,
                    type,
                    category,
                    facilities,
                    detail,
                    number_beds,
                    number_guests,
                    all_room,
                    price,
                    image,
                    status,
                    created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;
            const values = [
                body.room_code,
                body.hotel_id,
                body.name,
                body.type,
                body.category,
                body.facilities,
                body.detail,
                body.number_beds,
                body.number_guests,
                body.all_room,
                body.price,
                image,
                body.status,
                new Date()
            ];
            if(rows.length > 0){
                res.status(404).json({ status: false, error: "Insert Unsuccessful" });
            }else{
                const [data] = await pool.query(query, values);

                // เพิ่มข้อมูลไปที่ product plans
                const saveProductPlans = await SaveProductPlans(body,image)
                if(saveProductPlans.affectedRows === 0){
                    res.status(400).json({ status: false, error: "Insert Unsuccessful" });
                }else{
                    res.status(200).json({status: true, message: 'Insert Successful'});
                }
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    AddStock: async (req, res) => {
        try {
            const body = req.body;
            const startDate = new Date(body.start_date.replace(/\//g, '-'));
            const endDate = new Date(body.end_date.replace(/\//g, '-'));
            const hotelStockList = [];
            for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
              hotelStockList.push({
                hotel_plans_id: body.hotel_plans_id,
                date: d.toISOString().split('T')[0], // แปลงเป็น yyyy-mm-dd
                stock: body.stock,
                status: body.status
              });
            }
            let query = `
                INSERT INTO hotel_stock (
                    hotel_plans_id,
                    date,
                    stock,
                    status,
                    created_at
                ) VALUES (?, ?, ?, ?, ?)
            `;

            let data = "";
            for(const item of hotelStockList){
                const values = [
                    item.hotel_plans_id,
                    item.date,
                    item.stock,
                    item.status,
                    new Date()
                ];
                const [row] = await pool.query(query, values);
                data = row
            }
            
            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Insert Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Insert Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    EditStock: async (req, res) => {
        try {
            const body = req.body
            console.log('body: ',body)
            const hotel_stock_id = body.hotel_stock_id
            let sql = `
                UPDATE hotel_stock
                SET 
                    stock = ?,
                    date = ?,
                    status = ?, 
                    updated_at = NOW()
                WHERE hotel_stock_id = ?`;
            const values = [body.stock,body.date,body.status, hotel_stock_id];
            const [data] = await pool.query(sql, values);
            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Insert Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Insert Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    EditStockStatus: async (req, res) => {
        try {
            const body = req.body
            const hotel_stock_id = body.hotel_stock_id
            let sql = `
                UPDATE hotel_stock
                SET 
                    status = ?, 
                    updated_at = NOW()
                WHERE hotel_stock_id = ?`;
            const values = [body.status, hotel_stock_id];
            const [data] = await pool.query(sql, values);
            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Insert Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Insert Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    DeleteStock: async (req, res) => {
        try {
            const id = req.params.id;
            let sql = `
                DELETE 
                FROM hotel_stock
                WHERE hotel_stock_id = ?`
            const [data] = await pool.query(sql,id);
            const affectedRows = 1
            if(affectedRows === 0){
                res.status(400).json({ status: false, error: "Delete Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Delete Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    UpdateRoom: async (req, res) => {
        try {
            const body = req.body
            let data = ''
            const id = body.id
            const image = []
            let sql2 = `
                SELECT
                    *
                FROM hotel_type
                WHERE name = ?`
            const [row] = await pool.query(sql2, body.room_type);
            let sql = `
                UPDATE hotel_plans
                SET 
                    room_code = ?, 
                    type = ?, 
                    detail = ?, 
                    price = ?, 
                    number_beds = ?, 
                    number_guests = ?, 
                    all_room = ?, 
                    image = ?, 
                    status = ?, 
                    updated_at = NOW()
                WHERE id = ?`
            if (body.image != undefined && body.existing_images != undefined) {
                const ImageDB = body.image.split(',')
                const existing_images = body.existing_images
                // หาค่าที่อยู่ใน ImageDB แต่ไม่อยู่ใน existing_images
                const DeleteImage = ImageDB.filter(url => !existing_images.includes(url));
                if(DeleteImage.length > 0){
                    const deleteImg = DeleteImage.join(', ')
                // Replace the virtual path /public-images with the actual path /public/images
                    const relativePath = deleteImg.replace('/public-images', '/public/images');
                    const existingImagePath = path.join(__dirname, '..', '..', relativePath);
                    // Check if the file exists and delete it
                    if (fs.existsSync(existingImagePath)) {
                      fs.unlinkSync(existingImagePath); // Delete the file
                    }
                }
            }
            for(const i of req.files){
                const images = `/public-images/room_imges/${modDri(id)}/${i.filename}`;
                image.push(images)
            }
            // image.push(body.existing_images)
            if(body.existing_images){
                const existingImages = body.existing_images.join(',')
                image.push(existingImages)
            }
            const ImageUrl = image.join(',')
            if(row.length > 0){
                const type = row[0].id
                const values = [body.room_code, type, body.detail,body.price,body.number_beds,body.number_guests,body.all_room, ImageUrl, body.status, body.id];
                const [row2] = await pool.query(sql, values);
                const pp = await UpdateProductPlans(body,type,ImageUrl)
                if(pp.affectedRows === 2){
                    data = row2
                }else{
                    data = pp
                }
            }else{
                const values = [body.room_code, body.room_type, body.detail,body.price,body.number_beds,body.number_guests,body.all_room, ImageUrl, body.status, body.id];
                const [row3] = await pool.query(sql, values);
                const pp = await UpdateProductPlans(body,body.room_type,ImageUrl)
                if(pp.affectedRows === 2){
                    data = row3
                }else{
                    data = pp
                }

            }
            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Update Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Update Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    DeleteRoom: async (req, res) => {
        try {
            const id = req.params.id;
            let sql = `
                DELETE 
                FROM hotel_plans
                WHERE id = ?`;
            const [data] = await pool.query(sql, [id]);
            if (data.affectedRows === 0) {
                res.status(400).json({ status: false, error: "Delete Unsuccessful" });
            } else {
                res.status(200).json({ status: true, message: 'Delete Successful' });
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    GetFacilities: async (req, res) => {
        try {
            let sql = `
                SELECT
                    *
                FROM hotel_facilities`
            const [data] = await pool.query(sql);
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    GetType: async (req, res) => {
        try {
            const {id,hotel_id} = req.query;
            let data = ""
            let sql = `
                SELECT
                    *
                FROM hotel_type`
            if (id) {
                // หากมี id ก็ใช้ id ใน WHERE clause ด้วย
                sql += " WHERE id = ? AND status = 1";
                const [row] = await pool.query(sql, [id]);
                data = row;
            } else if (hotel_id,id != undefined) {
                // หากไม่มี id แต่มี hotel_id ใช้แค่ hotel_id
                sql += " WHERE hotel_id = ? AND id = ? AND status = 1";
                const [row] = await pool.query(sql, [hotel_id,id]);
                data = row;

            }else {
                // หากไม่มี id ใช้แค่ hotel_id
                sql += " WHERE hotel_id = ? AND status = 1";
                const [row] = await pool.query(sql, [hotel_id]);
                data = row;
            }
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    GetCreateType: async (req, res) => {
        try {
            const {id,hotel_id} = req.query;
            let data = ""
            let sql = `
                SELECT
                    *
                FROM hotel_type`
            if (id) {
                // หากมี id ก็ใช้ id ใน WHERE clause ด้วย
                sql += " WHERE id = ?";
                const [row] = await pool.query(sql, [id]);
                data = row;
            } else if (hotel_id,id != undefined) {
                // หากไม่มี id แต่มี hotel_id ใช้แค่ hotel_id
                sql += " WHERE hotel_id = ? AND id = ?";
                const [row] = await pool.query(sql, [hotel_id,id]);
                data = row;

            }else {
                // หากไม่มี id ใช้แค่ hotel_id
                sql += " WHERE hotel_id = ?";
                const [row] = await pool.query(sql, [hotel_id]);
                data = row;
            }
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    GetTypID: async (req, res) => {
        try {
            const body = req.query;
            let sql = `
                SELECT
                    *
                FROM hotel_type
                WHERE name = ?`
                const [data] = await pool.query(sql, body.name);
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    AddRoomsType: async (req, res) => {
        try {
            const body = req.body;
            let query = `
                INSERT INTO hotel_type (
                    hotel_id,
                    name,
                    type,
                    status,
                    created_at
                ) VALUES (?,?,?,?, NOW())
            `;

            const values = [
                body.hotel_id,
                body.name,
                body.type,
                body.status,
            ];
            const [data] = await pool.query(query, values);
            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Insert Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Insert Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    GetProfileHotel: async (req, res) => {
        try {
            const id = req.params.id;
            let sql = `
                SELECT 
                    *
                FROM hotel
                WHERE hotel.id = ?; `;
            const [rows] = await pool.query(sql,id);
            const data = await Promise.all(rows.map(async (row) => {
                let photo = ''
                if(row.image){
                    photo = row.image.split(',').map(str => str.trim());
                }
                return {
                    id: row.id,
                    name: row.name,
                    opening_hours: row.opening_hours,
                    category: row.category,
                    type: row.type,
                    email: row.email,
                    facilities: row.facilities,
                    google_maps_url: row.url_google_map,
                    phone_number: row.phone_number,
                    address: row.address,
                    detail: row.detail,
                    created_at: row.created_at,
                    updated_at: row.updated_at,
                    image: photo
                };
            }));
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    UpdateProfileHotel: async (req, res) => {
        try {
            const body = req.body
            let sql = `
                UPDATE hotel
                SET name = ?, 
                    opening_hours = ?,
                    email = ?,
                    address = ?,
                    detail = ?,
                    facilities = ?,
                    url_google_map = ?,
                    phone_number = ?,
                    updated_at = NOW()
                WHERE hotel.id = ?`
            const values = [body.name, body.opening_hours,body.email, body.address, body.detail, body.facilities,body.google_maps_url, body.phone_number,body.id];
            const [data] = await pool.query(sql, values);
            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Update Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Update Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    GetProfile: async (req, res) => {
        try {
            const id = req.params.id;
            let sql = `
                SELECT 
                    h.id,
                    h.name,
                    u.firstname,
                    u.lastname,
                    u.email,
                    h.category,
                    h.type,
                    h.detail,
                    h.facilities,
                    h.address,
                    h.phone_number,
                    h.image,
                    h.created_at
                FROM users_hotel u
                JOIN hotel h ON h.id = u.hotel_id
                WHERE h.id = ?; `;
            const [data] = await pool.query(sql,id);
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    UpdateProfile: async (req, res) => {
        try {
            const body = req.body
            let sql = `
                UPDATE users_hotel AS u
                JOIN hotel AS h ON u.hotel_id = h.id
                SET h.name = ?, 
                    h.category = ?,
                    h.address = ?,
                    h.detail = ?,
                    h.type = ?,
                    h.facilities = ?,
                    h.phone_number = ?,
                    h.image = ?,
                    u.firstname = ?,
                    u.lastname = ?,
                    h.updated_at = NOW()
                WHERE h.id = ?`
            const values = [body.name, body.category, body.address, body.detail, body.type, body.facilities, body.phone_number, body.image, body.firstname, body.lastname, body.id];
            const [data] = await pool.query(sql, values);
            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Update Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Update Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    UpdateimageProFile: async (req, res) => {
        try {
            const body = req.body
            let sql = `
                UPDATE hote_order
                SET 
                    status_confirm = ?,
                    updated_at = NOW()
                WHERE number_order = ?`
            const values = [body.status_confirm, body.id];
            const [data] = await pool.query(sql, values);

            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Update Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Update Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    GetMuseumList: async (req, res) => {
        try {
            const id = req.params.id;
            let query = `
                SELECT
                    *
                FROM museum 
                WHERE hotel_id = ?
            `;
            const [rows] = await pool.query(query, id);
            const data = await Promise.all(rows.map(async (row) => {
                return {
                    museum_plans_id: row.id,
                    hotel_id: row.hotel_id,
                    museum_code: row.museum_code,
                    museum_name: row.museum_name,
                    museum_type: row.museum_type,
                    category: row.category,
                    website: row.website,
                    capacity: row.capacity,
                    opening_hours: row.opening_hours,
                    adult_price: row.adult_price,
                    child_price: row.child_price,
                    address: row.address,
                    facilities: row.facilities,
                    all_room: row.all_room,
                    remaining_rooms: row.remaining_rooms,
                    detail: row.detail,
                    status: row.status,
                    created_at: row.created_at,
                    updated_at: row.updated_at
                };
            }));
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    AddMuseum: async (req, res) => {
        try {
            const body = req.body;
            let query = `
                INSERT INTO museum (
                    museum_code,
                    hotel_id,
                    museum_name,
                    museum_type,
                    category,
                    website,
                    capacity,
                    opening_hours,
                    adult_price,
                    child_price,
                    address,
                    facilities,
                    all_room,
                    remaining_rooms,
                    detail,
                    status,
                    created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;
            const values = [
                body.museum_code,
                body.hotel_id,
                body.museum_name,
                body.museum_type,
                body.category,
                body.website,
                body.capacity,
                body.opening_hours,
                body.adult_price,
                body.child_price,
                body.address,
                body.facilities,
                body.all_room,
                body.remaining_rooms,
                body.detail,
                body.status,
                new Date()
            ];
            const [data] = await pool.query(query, values);
            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Insert Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Insert Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    UpdateMuseum: async (req, res) => {
        try {
            const body = req.body
            let sql = `
                UPDATE museum
                SET 
                    museum_code =?,
                    museum_name =?,
                    museum_type =?,
                    category =?,
                    website = ?,
                    capacity = ?,
                    opening_hours = ?,
                    adult_price =?,
                    child_price = ?,
                    address = ?,
                    facilities = ?,
                    all_room = ?,
                    remaining_rooms = ?,
                    detail = ?,
                    status = ?,
                    updated_at = NOW()
                WHERE id = ?`
            const values = [body.museum_code, body.museum_name, body.museum_type, body.category, body.website, body.capacity, body.opening_hours, body.adult_price, body.child_price, body.address, body.facilities, body.all_room, body.remaining_rooms, body.detail, body.status, body.id];
            const [data] = await pool.query(sql, values);
            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Update Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Update Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    GetOrders: async (req, res) => {
        try {
            const id = req.params.id;
            let sql = `
                SELECT
                    *
                FROM hote_order
                WHERE hotel_id = ?
                    AND category = 'hotel'
                    AND status_confirm = 0 
                    AND deleted_at IS NULL
                GROUP BY order_id
                ORDER BY id DESC
            `;
            let sql2 = `
                SELECT
                    price
                FROM hote_order
                WHERE
                    order_id = ?
                    AND status_confirm = 0
                    AND deleted_at IS NULL
            `;
            const [rows] = await pool.query(sql, id);
            const data = await Promise.all(rows.map(async (row) => {
                const [rows2] = await pool.query(sql2, row.order_id);
                let totel_price = 0
                for(const item of rows2){
                    totel_price = +item.price + +totel_price
                }
                const check_in = row.check_in.toLocaleDateString("th-TH");
                const check_out = row.check_out.toLocaleDateString("th-TH");
                return {
                    id : row.id,
                    order_id: row.order_id,
                    hotel_plans_id: row.hotel_plans_id,
                    number_order: row.number_order,
                    hotel_id: row.hotel_id,
                    room_code: row.room_code,
                    customer_name: row.customer_name,
                    category: row.category,
                    room_name: row.room_name,
                    email: row.email,
                    phone_number: row.phone_number,
                    check_in: check_in,
                    check_out: check_out,
                    guests: row.guests,
                    adult_price: row.adult_price,
                    child_price: row.child_price,
                    totel_price: totel_price,
                    path_vouher: row.path_vouher,
                    payment: row.payment,
                    status_confirm: row.status_confirm,
                    status: row.status,
                    created_at: row.created_at,
                    updated_at: row.updated_at
                };
            }));
            
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    GetOrdersConfirm: async (req, res) => {
        try {
            const id = req.params.id;
            let sql = `
                SELECT
                    *
                FROM hote_order
                WHERE hotel_id = ? AND status_confirm != 0
                GROUP BY order_id
                ORDER BY id DESC
            `;
            let sql2 = `
                SELECT
                    price
                FROM hote_order
                WHERE
                    order_id = ?
            `;
            const [rows] = await pool.query(sql, id);
            const data = await Promise.all(rows.map(async (row) => {
                const [rows2] = await pool.query(sql2, row.order_id);
                let totel_price = 0
                for(const item of rows2){
                    totel_price = +item.price + +totel_price
                }
                return {
                    id : row.id,
                    order_id: row.order_id,
                    hotel_plans_id: row.hotel_plans_id,
                    number_order: row.number_order,
                    hotel_id: row.hotel_id,
                    room_code: row.room_code,
                    customer_name: row.customer_name,
                    category: row.category,
                    room_name: row.room_name,
                    email: row.email,
                    phone_number: row.phone_number,
                    check_in: row.check_in,
                    check_out: row.check_out,
                    guests: row.guests,
                    adult_price: row.adult_price,
                    child_price: row.child_price,
                    totel_price: totel_price,
                    path_vouher: row.path_vouher,
                    payment: row.payment,
                    status_confirm: row.status_confirm,
                    status: row.status,
                    created_at: row.created_at,
                    updated_at: row.updated_at
                };
            }));
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    GetOrdersCancelled: async (req, res) => {
        try {
            const id = req.params.id;
            let sql = `
                SELECT
                    *
                FROM hote_order
                WHERE hotel_id = ? AND status_confirm = 2 AND status = 2
                ORDER BY id DESC
            `;
            const [data] = await pool.query(sql, id);

            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    UpdateStatusConfirm: async (req, res) => {
        try {
            const body = req.body
            let sql = `
                UPDATE hote_order
                SET 
                    status_confirm = ?,
                    updated_at = NOW()
                WHERE number_order = ?`
            const values = [body.status_confirm, body.id];
            const [data] = await pool.query(sql, values);

            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Update Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Update Successful'});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    UpdateOrderPDF: async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({ message: 'No file uploaded' });
            }
            if (req.file.mimetype !== 'application/pdf') {
                return res.status(400).json({ message: 'Only PDF files are allowed' });
            }

            // รับ number_order จาก query หรือ body
            const numberOrder = req.query.number_order || req.body.number_order || 'unknown_order';

            res.status(200).json({
                status: true,
                message: 'File successfully uploaded',
                numberOrder: numberOrder,
                fileName: req.file.filename,
                filePath: req.file.path
            });
        } catch (error) {
            console.error('Error:', error);
            res.status(500).json({ message: 'Internal Server Error' });
        }
    },
    GetOrderRoomList: async (req, res) => {
        try {
            const id = req.params.id;
            let query = `
                SELECT
                    *
                FROM hote_order 
                WHERE number_order = ?
            `;
            const [data] = await pool.query(query, [id]);
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    GetReports: async (req, res) => {
        try {
           const id = req.params.id;
            let sql = `
                SELECT
                    *
                FROM hote_order
                WHERE hotel_id = ? AND status_confirm != 0
                GROUP BY order_id
                ORDER BY id DESC
            `;
            let sql2 = `
                SELECT
                    price
                FROM hote_order
                WHERE
                    order_id = ?
            `;
            let totel_confirmed_price = 0
            let toel_cancelled_price = 0
            const [rows] = await pool.query(sql, id);
            const data = await Promise.all(rows.map(async (row) => {
                const [rows2] = await pool.query(sql2, row.order_id);
                let totel_price = 0
                for(const item of rows2){
                    totel_price = +item.price + +totel_price
                }
                if(row.status_confirm === 1){
                    totel_confirmed_price = +totel_price + +totel_confirmed_price
                }else{
                    toel_cancelled_price = +totel_price + +toel_cancelled_price
                }
                return {
                    id : row.id,
                    order_id: row.order_id,
                    hotel_plans_id: row.hotel_plans_id,
                    number_order: row.number_order,
                    hotel_id: row.hotel_id,
                    room_code: row.room_code,
                    customer_name: row.customer_name,
                    category: row.category,
                    room_name: row.room_name,
                    email: row.email,
                    phone_number: row.phone_number,
                    check_in: row.check_in,
                    check_out: row.check_out,
                    guests: row.guests,
                    adult_price: row.adult_price,
                    child_price: row.child_price,
                    totel_price: totel_price,
                    path_vouher: row.path_vouher,
                    payment: row.payment,
                    status_confirm: row.status_confirm,
                    status: row.status,
                    created_at: row.created_at,
                    updated_at: row.updated_at
                };
            }));
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length,totel_confirmed_price: totel_confirmed_price, toel_cancelled_price: toel_cancelled_price, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    SendmailCancelReservation: async (req, res) => {
        try {
            const body = req.body;
            let data = ''
            console.log('body: ',body)
            let sql = `
                SELECT
                    ho.*,
                    h.name AS hotel_name,
                    h.email AS hotel_mail
                FROM hote_order ho
                JOIN hotel h ON ho.hotel_id = h.id
                WHERE ho.id = ?
            `;
            let htmlContent = fs.readFileSync(
                path.join(__dirname + "/../../formmail/mail-hotel.html"),
                "utf8"
            );
            const productHtml = [];
            const id_oder = []
            let number_order = ''
            let mail = ''
            let hotel_mail = ''
            for(const id of body['body[]']){
                id_oder.push(id)
                const [rows] = await pool.query(sql, id);
                for(const item of rows){
                    mail = item.email
                    hotel_mail = item.hotel_mail
                    number_order = item.number_order
                    const status_confirm = item.status_confirm
                    const checkInDate = new Date(item.check_in);
                    const check_in = checkInDate.toISOString().split('T')[0];
                    const checkOutDate = new Date(item.check_out);
                    const check_out = checkOutDate.toISOString().split('T')[0];
                    const createdDate = new Date(item.created_at);
                    const created_at = createdDate.toISOString().split('T')[0];
                    let title = ''
                    if(status_confirm === 1){
                      title = 'การจองสำเร็จ'
                    }else if(status_confirm === 2){
                      title = 'การจองถูกยกเลิก'
                    }else{
                      title = 'ยังไม่ได้ยืนยัน'
                    }
                    productHtml.push(`
                        <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
                          หมายเลขอ้างอิงการจอง : <span style="font-weight: normal;">${number_order}</span>
                        </p>
                        <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
                          ${item.category} name: ${item.hotel_name}
                        </p>
                        <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
                          หมายเลขห้อง ${item.room_code}
                        </p>
                        <p style="font-size: 16px; margin-bottom: 4px">
                          จองโดย : <span style="font-size: 16px; margin-bottom: 4px">${item.customer_name}</span>
                        </p>
                        <p style="font-size: 16px; margin-bottom: 4px">
                          วันที่ Check in : <span style="font-size: 16px; margin-bottom: 4px">${check_in}</span>
                        </p>
                        <p style="font-size: 16px; margin-bottom: 4px">
                          วันที่ Check out : <span style="font-size: 16px; margin-bottom: 4px">${check_out}</span>
                        </p>
                        <p style="font-size: 16px; margin-bottom: 4px">
                          จองวันที่ : <span style="font-size: 16px; margin-bottom: 4px">${created_at} </span>
                        </p><br>
                        <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">สถานะการจอง : ${title}</p>
                        <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">ผู้เข้าพักจำนวน : ${item.guests} คน</p>
                    `)
                }
            }
            htmlContent = htmlContent.replace("{productHtml}", productHtml);
            let mailOptions = {
              from: "JAPAN ALL PASS <system@japanallpass.com>",
              to: mail,
              subject: "ยืนยันการจอง",
              html: htmlContent, // Use HTML content here
            };
            let mailOptions2 = {
              from: "JAPAN ALL PASS <system@japanallpass.com>",
              to: hotel_mail,
              subject: "ยืนยันการจอง",
              html: htmlContent, // Use HTML content here
            };
            data = await Sendmail(id_oder[0],mailOptions)
            data = await Sendmail(id_oder[1],mailOptions2)

            if(data.affectedRows === 0){
                res.status(400).json({ status: false, error: "Update Unsuccessful" });
            }else{
                res.status(200).json({status: true, message: 'Update Successful'});
            }
            } catch (error) {
              res.status(400).json({ error: error.message });
            }
      },
      GetCheckRoomID: async (req, res) => {
        try {
            const body = req.query;
            let sql = `
                SELECT
                    *
                FROM hotel_plans
                WHERE id = ?`
                const [data] = await pool.query(sql, body.name);
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    ImageFrofile: async (req, res) => {
        try {
            const id = req.body.hotel_id;
            const image = []
            const addImage = []
            let url = ''
            const [existingImageResult] = await pool.query(
              `SELECT image FROM hotel WHERE id = ?`,
              [id]
            );
            let existingImageResultURL = existingImageResult[0].image
            if (existingImageResult.length === 0) {
                return res.status(404).json({ message: 'User not found' });
            }
            for(const i of req.files){
                const images = `/public-images/hotel_imges/${modDri(id)}/${i.filename}`;
                image.push(images)
            }
            if(existingImageResultURL){
                existingImageResultURL = existingImageResultURL.split(', ');
                // หาค่าที่อยู่ใน existingImageUrl แต่ไม่อยู่ใน image_url
                const onlyInExisting = existingImageResultURL.filter(url => !image.includes(url));
                addImage.push(onlyInExisting)
                addImage.push(image)
                url = addImage.join(', ');
            }else{
                url = image.join(', ');
            }
            const [data] = await pool.query(
                `UPDATE hotel 
                    SET image = ? 
                    WHERE id = ?`,
                [url, id]
            );
            if (data.affectedRows === 0) {
                res.status(400).json({ status: false, error: "Unsuccessful" });
            } else {
                res.status(200).json({ status: true, message: 'Successful' });
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    DeleteImageFrofile: async (req, res) => {
        try {
            const body = req.body
            const id = body.hotel_id
            const image_url = body.image_urls
            const [existingImageResult] = await pool.query(
              `SELECT image FROM hotel WHERE id = ?`,
              [id]
            );
            const existingImageUrl = existingImageResult[0].image.split(', '); 
            for(const i of existingImageUrl){
                for(const ii of image_url){
                    if (ii === i) {
                      // Replace the virtual path /public-images with the actual path /public/images
                      const relativePath = i.replace('/public-images', '/public/images');
                      const existingImagePath = path.join(__dirname, '..', '..', relativePath);
                      // console.log(existingImagePath)
                      // Check if the file exists and delete it
                      if (fs.existsSync(existingImagePath)) {
                        fs.unlinkSync(existingImagePath); // Delete the file
                      }
                    }
                }
            }
            // หาค่าที่อยู่ใน existingImageUrl แต่ไม่อยู่ใน image_url
            const image = existingImageUrl.filter(url => !image_url.includes(url));
            const url = image.join(', ')
            const [data] = await pool.query(
                `UPDATE hotel 
                    SET image = ? 
                    WHERE id = ?`,
                [url, id]
            );
            if (data.affectedRows === 0) {
                res.status(400).json({ status: false, error: "Delete Unsuccessful" });
            } else {
                res.status(200).json({ status: true, message: 'Delete Successful' });
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    GetCheckRoomID: async (req, res) => {
        try {
            const body = req.query;
            let sql = `
                SELECT
                    *
                FROM hotel_plans
                WHERE id = ?`
                const [data] = await pool.query(sql, body.name);
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    GetDateStock: async (req, res) => {
        try {
            const id = req.params.id;
            let sql = `
                SELECT
                    *
                FROM hotel_stock
                WHERE hotel_plans_id = ?`
                const [data] = await pool.query(sql, id);
                console.log(data)
            if(data.length === 0){
                res.status(404).json({status: false, error: "No data found" });
            }else{
                res.status(200).json({status: true, message: 'success',totelData: data.length, data: data});
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    SendmailHokuto: async (req, res) => {
        try {
            const number_order = req.params.id;
            let sql = `
                SELECT
                    *
                FROM \`order\`
                WHERE number_order = ?`
            const [data_order] = await pool.query(sql, number_order);
            let sql2 = `
                SELECT
                    *
                FROM order_traveler
                WHERE order_traveler_id = ?`
            const [data_order_traveler] = await pool.query(sql2, data_order[0].order_id);
            let mail = []
            let customerName = `${data_order[0].firstname} ${data_order[0].lastname}`
            const createdAt = new Date(data_order[0].created_at);
            const formattedDate = createdAt.toLocaleDateString("th-TH");
            let productHtml = []
            for(const traveler of data_order_traveler){
                if(traveler.hotel_id){
                    let sql3 = `
                        SELECT
                            *
                        FROM hotel
                        WHERE hotel_id = ?`
                    const [data_hotel] = await pool.query(sql3, traveler.hotel_id);
                    mail.push(data_hotel[0].email)
                    
                }
            }
            productHtml.push(`
                <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
                  Order Number : <span style="font-weight: normal;">${number_order}</span>
                </p>
                <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
                  Customer Name : ${customerName}
                </p>
                <p style="font-weight: bold; font-size: 16px; margin-bottom: 4px">
                  Order Date : ${formattedDate}
                </p>
                <p style="font-size: 16px; margin-bottom: 4px">
                  Please take the following steps to check and coordinate to ensure the order is handled efficiently.
                </p>
            `)
            let htmlContent = fs.readFileSync(
              path.join(__dirname + "/../../formmail/mail_order_hokuto.html"),
              "utf8"
            );

            htmlContent = htmlContent.replace("{invoiceNo}", number_order)
                                    .replace("{productHtml}", productHtml)
            let responseData = {number_order:number_order}
            if(mail.length > 0){
                for(const Email of mail){
                    let mailOptions = {
                      from: "JAPAN ALL PASS <system@japanallpass.com>",
                      to: Email,
                      subject: "Order notification",
                      html: htmlContent, // Use HTML content here
                    };
                
                    transporter.sendMail(mailOptions, async function (error, info) {
                      if (error) {
                        console.log(error);
                        responseData = { status: "failed", message: error.message }
                        // return response
                        //   .status(500)
                        //   .send({ status: "failed", message: error.message });
                      } else {
                        responseData = { status: true ,number_order: number_order }
                        // res.send({ status: true ,number_order: number_order });
                      }
                    });
                }
            }else{
                // responseData = { status: false , message: 'ไม่พบเมลของเจ้าของร้านค้า' }
                res.status(400).json({ status: false , message: 'ไม่พบเมลของเจ้าของร้านค้า' });
            }
            res.status(200).json(responseData);
        } catch (error) {
          res.status(400).json({ error: error.message });
        }
      },

};

module.exports = hotelsBackofficeController; 