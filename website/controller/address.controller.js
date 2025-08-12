const pool = require("../../database/index");

const addressController = {
    country: async (req, res) => {
        try {
            const [rows, fields] = await pool.query("SELECT * FROM country");
            res.json({
                data: rows
            });

        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    province: async (req, res) => {
        try {
            const [rows, fields] = await pool.query("SELECT * FROM province");
            res.json({
                data: rows
            });

        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    amphur: async (req, res) => {
        try {
            const id = req.params.id
            const [rows, fields] = await pool.query("SELECT * FROM amphur where province_id = ? ",[id] );
            res.json({
                data: rows
            });

        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    district: async (req, res) => {
        try {
            const id = req.params.id
            const [rows, fields] = await pool.query("SELECT * FROM district where amphur_id = ? ",[id] );
            res.json({
                data: rows
            });

        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    prefix: async (req, res) => {
        try {
            const [rows, fields] = await pool.query("SELECT * FROM prefix");
            res.json({
                data: rows
            });

        } catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },

    nameCountry: async (req, res) => {
        try{
            const id = req.params.id
            const [rows] = await pool.query(`SELECT country_name AS name FROM country WHERE country_id = ?`,[id]);
            if(rows && rows.length > 0){
                res.json({data : rows[0].name});
            }else{
                res.json({data : "ไม่ระบุ"});
            }
        }
        catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    nameProvince: async (req, res) => {
        try{
            const id = req.params.id
            const [rows] = await pool.query(`SELECT name FROM province WHERE province_id = ?`,[id]);
            if(rows && rows.length > 0){
                res.json({data : rows[0].name});
            }else{
                res.json({data : "ไม่ระบุ"});
            }
        }
        catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    nameAmphur: async (req, res) => {
        try{
            const id = req.params.id
            const [rows] = await pool.query(`SELECT name FROM amphur WHERE amphur_id = ?`,[id]);
            if(rows && rows.length > 0){
                res.json({data : rows[0].name});
            }else{
                res.json({data : "ไม่ระบุ"});
            }
        }
        catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    nameDistrict: async (req, res) => {
        try{
            const id = req.params.id
            const [rows] = await pool.query(`SELECT name FROM district WHERE district_id = ?`,[id]);
            if(rows && rows.length > 0){
                res.json({data : rows[0].name});
            }else{
                res.json({data : "ไม่ระบุ"});
            }
        }
        catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
    namePrefix: async (req, res) => {
        try{
            const id = req.params.id
            const [rows] = await pool.query(`SELECT name FROM prefix WHERE prefix_id = ?`,[id]);
            if(rows && rows.length > 0){
                res.json({data : rows[0].name});
            }else{
                res.json({data : "ไม่ระบุ"});
            }
        }
        catch (error) {
            console.error('Error:', error);
            res.status(500).send('Internal Server Error');
        }
    },
}


module.exports = addressController;