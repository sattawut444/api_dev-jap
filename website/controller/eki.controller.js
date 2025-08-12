// const pool = require ('../../database/index')

// const getEkiStamp = async (req, res) => {
//     try {
//         // ดึงข้อมูลจากตาราง eki_location
//         const result = await pool.query('SELECT * FROM eki_location');

//          // ตรวจสอบผลลัพธ์ที่ได้รับจากฐานข้อมูล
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

// const getEkiById = async (req, res) => {
//     const ekiId = req.params.id;  // รับค่าจาก URL parameter
//     try {
//         // เปลี่ยนเป็นใช้ ? แทน $1 สำหรับ MySQL
//         const result = await pool.query('SELECT * FROM eki_location WHERE eki_id = ?', [ekiId]);
        
//         if (result[0].length === 0) {
//             return res.status(404).json({ message: `No reward found with id ${ekiId}` });
//         }

//         res.status(200).json(result[0][0]);  // ส่งข้อมูลรางวัลที่พบกลับไป
//     } catch (error) {
//         console.error('Error in getEkiById controller:', error);
//         res.status(500).send('Server error');
//     }
// };

// const getEkiLocationImages = async (req, res) => {
//     try {
//         const result = await pool.query('SELECT * FROM eki_location_images');
        
//         if (!result || !result[0]) {
//             return res.status(500).json({ message: 'Database query returned no data' });
//         }

//         if (result[0].length === 0) {
//             return res.status(404).json({ message: 'No location images found' });
//         }

//         res.status(200).json(result[0]);
//     } catch (error) {
//         console.error('Error in getEkiLocationImages controller:', error);
//         res.status(500).send('Server error');
//     }
// };

// const getEkiStampImages = async (req, res) => {
//     try {
//         const result = await pool.query('SELECT * FROM eki_stamp_images');
        
//         if (!result || !result[0]) {
//             return res.status(500).json({ message: 'Database query returned no data' });
//         }

//         if (result[0].length === 0) {
//             return res.status(404).json({ message: 'No stamp images found' });
//         }

//         res.status(200).json(result[0]);
//     } catch (error) {
//         console.error('Error in getEkiStampImages controller:', error);
//         res.status(500).send('Server error');
//     }
// };

// const getEkiImagesById = async (req, res) => {
//     const ekiId = req.params.id;
//     try {
//         // Query both location images and stamp images for the given eki_id
//         const [locationImages, stampImages] = await Promise.all([
//             pool.query('SELECT * FROM eki_location_images WHERE eki_id = ?', [ekiId]),
//             pool.query('SELECT * FROM eki_stamp_images WHERE eki_id = ?', [ekiId])
//         ]);

//         // Combine the results
//         const response = {
//             location_images: locationImages[0],
//             stamp_images: stampImages[0]
//         };

//         // Check if any images were found
//         if (locationImages[0].length === 0 && stampImages[0].length === 0) {
//             return res.status(404).json({ message: `No images found for eki_id ${ekiId}` });
//         }

//         res.status(200).json(response);
//     } catch (error) {
//         console.error('Error in getEkiImagesById controller:', error);
//         res.status(500).send('Server error');
//     }
// };

// const getAllEkiData = async (req, res) => {
//     try {
//         // Query all required data simultaneously
//         const [ekiLocations, locationImages, stampImages] = await Promise.all([
//             pool.query('SELECT * FROM eki_location'),
//             pool.query('SELECT * FROM eki_location_images'),
//             pool.query('SELECT * FROM eki_stamp_images')
//         ]);

//         // Check if any data was found
//         if (!ekiLocations[0] || !locationImages[0] || !stampImages[0]) {
//             return res.status(500).json({ message: 'Database query returned no data' });
//         }

//         // Map the location images and stamp images to their respective eki_id
//         const locationImagesByEkiId = locationImages[0].reduce((acc, image) => {
//             if (!acc[image.eki_id]) acc[image.eki_id] = [];
//             acc[image.eki_id].push(image);
//             return acc;
//         }, {});

//         const stampImagesByEkiId = stampImages[0].reduce((acc, image) => {
//             if (!acc[image.eki_id]) acc[image.eki_id] = [];
//             acc[image.eki_id].push(image);
//             return acc;
//         }, {});

//         // Combine all data into a single response
//         const response = ekiLocations[0].map(location => {
//             return {
//                 ...location, // Spread location data
//                 location_images: locationImagesByEkiId[location.eki_id] || [],
//                 stamp_images: stampImagesByEkiId[location.eki_id] || []
//             };
//         });

//         res.status(200).json({ eki_locations: response });
//     } catch (error) {
//         console.error('Error in getAllEkiData controller:', error);
//         res.status(500).send('Server error');
//     }
// };

// const approveStamp = async (verificationId, userId) => {
//     try {
//         // Get the verification record
//         const verification = await pool.query('SELECT * FROM eki_stamp_verification WHERE verification_id = ?', [verificationId]);

//         if (verification[0].status_verification !== 'Pending') {
//             throw new Error('This stamp has already been verified');
//         }

//         // Get the associated eki_id and user_applications_id
//         const { eki_id, users_applications_id } = verification[0];

//         // Get the points for the associated eki_id
//         const eki = await pool.query('SELECT eki_points FROM eki_location WHERE eki_id = ?', [eki_id]);

//         if (!eki[0].eki_points) {
//             throw new Error('Eki location not found or points missing');
//         }

//         const points = eki[0].eki_points;

//         // Update the verification status to Approved
//         await pool.query('UPDATE eki_stamp_verification SET status_verification = "Approved", verified_by = ?, verified_at = NOW() WHERE verification_id = ?', [userId, verificationId]);

//         // Add points to the user
//         await pool.query('UPDATE users_applications SET points = points + ? WHERE users_applications_id = ?', [points, users_applications_id]);

//         // Log the points added in the history
//         await pool.query('INSERT INTO user_points_history (users_applications_id, points_added, reason) VALUES (?, ?, ?)', [users_applications_id, points, 'Approved stamp']);

//         return { message: 'Stamp approved and points added' };
//     } catch (error) {
//         console.error('Error approving stamp:', error);
//         throw new Error('Error approving stamp');
//     }
// };

// const submitStampVerification = async (req, res) => {
//     try {
//         const { eki_id, users_applications_id, url_img } = req.body;
//         console.log(eki_id,users_applications_id,url_img,'777');
//         console.log(req.body,'888');
//         // Validate required fields
//         if (!eki_id || !users_applications_id || !url_img) {
//             return res.status(400).json({ 
//                 message: 'Missing required fields: eki_id, users_applications_id, and url_img are required' 
//             });
//         }
//         console.log(req.body,666);

//         // Check if the eki_id exists
//         const ekiCheck = await pool.query('SELECT eki_id FROM eki_location WHERE eki_id = ?', [eki_id]);
//         if (ekiCheck[0].length === 0) {
//             return res.status(404).json({ message: 'EKI location not found' });
//         }
//         console.log(ekiCheck,777);
//         // Check if the user exists
//         const userCheck = await pool.query('SELECT users_applications_id FROM users_applications WHERE users_applications_id = ?', [users_applications_id]);
//         if (userCheck[0].length === 0) {
//             return res.status(404).json({ message: 'User not found' });
//         }

//         // Check if there's already a pending verification for this user and eki
//         const existingVerification = await pool.query(
//             'SELECT eki_stamp_verification_id FROM eki_stamp_verification WHERE eki_id = ? AND users_applications_id = ? AND status_verification = "Pending"',
//             [eki_id, users_applications_id]
//         );
//         console.log(existingVerification,888);
//         if (existingVerification[0].length > 0) {
//             return res.status(400).json({ message: 'You already have a pending verification for this stamp' });
//         }

//         // Insert the new verification record
//         const result = await pool.query(
//             'INSERT INTO eki_stamp_verification (eki_id, users_applications_id, url_img, status_verification) VALUES (?, ?, ?, "Pending")',
//             [eki_id, users_applications_id, url_img]
//         );
        

//         res.status(201).json({
//             message: 'Stamp verification submitted successfully',
//             verification_id: result[0].insertId
//         });


//     } catch (error) {
//         console.error('Error in submitStampVerification:', error);
//         res.status(500).json({ message: 'Server error' });
//     }
// };

// module.exports = { 
//     getEkiStamp, 
//     getEkiById, 
//     getEkiLocationImages, 
//     getEkiStampImages, 
//     getEkiImagesById,
//     getAllEkiData,
//     approveStamp,
//     submitStampVerification
// };