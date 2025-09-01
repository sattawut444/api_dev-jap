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


const attractionBackofficeController = {
    ScanDataStatus: async (req, res) => {
        try {
            const body = req.body
            console.log('body :', body);
            let sql = `
                SELECT
                    o.order_id,
                    o.number_order,
                    ot.order_traveler_id,
                    o.users_applications_id,
                    a.attraction_id,
                    oal.status_check,
                    a.usage_limit
                FROM order_traveler ot
                JOIN order_attraction_list oal ON ot.order_traveler_id = oal.order_traveler_id
                JOIN attraction a ON ot.attraction_id = a.attraction_id
                JOIN \`order\` o ON ot.order_id = o.order_id
                WHERE ot.order_traveler_id = ?
            `;
            const [data] = await pool.query(sql, [body.order_traveler_id]);
            let status_check = 0
            if(data.length > 0){
                const usage_limit = data[0].usage_limit || 0;
                for(const item of data){
                    if(item.status_check > 0){
                        status_check += 1
                    }
                }
                if(usage_limit > status_check){
                    const sql = `
                        SELECT 
                            attraction_list_id
                        FROM attraction_list
                        WHERE user_attraction_id = ?
                    `;       
                    const [DataList] = await pool.query(sql, [
                      body.user_attraction_id
                    ]);
                    console.log('DataList :',DataList);
                    if(DataList.length > 0){
                        const sql2 = `
                            SELECT 
                                order_attraction_list_id,
                                status_check
                            FROM order_attraction_list
                            WHERE attraction_list_id = ?
                            AND order_traveler_id = ?
                            AND user_attraction_id = ?
                        `;       
                        const [order_attraction_list] = await pool.query(sql2, [
                            DataList[0].attraction_list_id,
                            body.order_traveler_id,
                            body.user_attraction_id
                        ]);

                        if(order_attraction_list[0].status_check === 0){
                            const sqlUpdate = `
                                UPDATE order_attraction_list
                                SET status_check = ?,
                                updated_at = ?
                                WHERE attraction_list_id = ? AND order_traveler_id = ?
                            `;
                            status_check += 1
                            const values = [status_check, new Date(), DataList[0].attraction_list_id, body.order_traveler_id];
                            const data1 = await pool.query(sqlUpdate, values);
                            if (data1.affectedRows === 0) {
                                res.status(400).json({code: 200, status: false, error: `QR Code scanning failed.(การสแกน QR Code ล้มเหลว)`});
                            } else {
                                res.status(200).json({code: 200, status: true, message: `QR Code scan successful.(การสแกน QR Code สำเร็จ)` });
                            }
                        }else{
                            res.status(200).json({code: 200, status: true, message: `QR Code has been used and cannot be reused.(QR Code ถูกใช้แล้วและไม่สามารถนำกลับมาใช้ซ้ำได้)` });
                        }
                    }else{
                        res.status(200).json({code: 200,status: true, message: `QR Code cannot be used because there is no product in the purchased package.(ไม่สามารถใช้งาน QR Code ได้ เนื่องจากไม่มีสินค้าภายในแพ็คเกจที่ซื้อมา)`});
                    }
                }else{
                   res.status(200).json({code: 200, status: false, message: `You have used up your package.(คุณได้ใช้แพ็คเกจครบแล้ว)` }); 
                }
            }else{
                res.status(200).json({code: 200,status: false, message: `QR Code cannot be used because there is no product in the purchased package.(ไม่สามารถใช้งาน QR Code ได้ เนื่องจากไม่มีสินค้าภายในแพ็คเกจที่ซื้อมา)`}); 
            }
        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('QR Code cannot be used because there is no product in the purchased package.');
        }
    },

    GetOrdersAttraction: async (req, res) => {
        try {
            const id = req.params.id;
            console.log('id: ',id)
            let sql = `
                SELECT
                    oal.order_attraction_list_id,
                    o.number_order,
                    a.attraction_id,
                    al.attraction_list_name,
                    al.attraction_list_price_jpy,
                    o.firstname,
                    o.lastname,
                    o.email,
                    o.phone_number,
                    oal.status_check,
                    oal.status,
                    oal.created_at,
                    oal.updated_at
                FROM order_attraction_list oal
                jOIN \`order\` o ON oal.order_id = o.order_id
                jOIN attraction a ON oal.attraction_id = a.attraction_id
                jOIN attraction_list al ON oal.attraction_list_id = al.attraction_list_id
                WHERE oal.user_attraction_id = ? AND oal.status_check = 1
                ORDER BY oal.order_attraction_list_id DESC
                `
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

};

module.exports = attractionBackofficeController; 