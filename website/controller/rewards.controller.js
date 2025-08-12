// const pool = require("../../database/index");

// const getRewards = async (req, res) => {
//     try {
//         const result = await pool.query('SELECT * FROM rewards');
        
//         // ตรวจสอบผลลัพธ์ที่ได้รับจากฐานข้อมูล
//         console.log('Full result:', result);  // ดูข้อมูลทั้งหมดที่ได้รับ
//         console.log('Rows:', result[0]);  // ตรวจสอบ rows

//         // ตรวจสอบว่า result[0] (หรือ result.rows) มีข้อมูลหรือไม่
//         if (!result || !result[0]) {
//             return res.status(500).json({ message: 'Database query returned no data' });
//         }

//         if (result[0].length === 0) {
//             return res.status(404).json({ message: 'No rewards found' });
//         }

//         // ส่งข้อมูลกลับไปยัง client
//         res.status(200).json(result[0]);
//     } catch (error) {
//         console.error('Error in getRewards controller:', error);
//         res.status(500).send('Server error');
//     }
// };

// // เพิ่มฟังก์ชัน getRewardsById เพื่อดึงข้อมูลรางวัลตาม ID
// const getRewardsById = async (req, res) => {
//     const rewardId = req.params.id;  // รับค่าจาก URL parameter
//     try {
//         // เปลี่ยนเป็นใช้ ? แทน $1 สำหรับ MySQL
//         const result = await pool.query('SELECT * FROM rewards WHERE rewards_id = ?', [rewardId]);
        
//         if (result[0].length === 0) {
//             return res.status(404).json({ message: `No reward found with id ${rewardId}` });
//         }

//         res.status(200).json(result[0][0]);  // ส่งข้อมูลรางวัลที่พบกลับไป
//     } catch (error) {
//         console.error('Error in getRewardsById controller:', error);
//         res.status(500).send('Server error');
//     }
// };

// module.exports = { getRewards, getRewardsById };