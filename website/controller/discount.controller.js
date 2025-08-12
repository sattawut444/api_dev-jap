const pool = require("../../database/index");

const discountController = {
    index: async (req, res) => {
        try {
            const page = parseInt(req.query.page) || null; // Default to page 1 if not provided
            const limit = parseInt(req.query.limit) || null; // Default to 10 items per page if not provided
            const offset = (page - 1) * limit;

            let count = 0;
            const [count_get] = await pool.query(`
                SELECT COUNT(*) AS count FROM discount_codes 
            `)
            if(count_get && count_get.length > 0){
                count = count_get[0].count
            }
            
            let rows = [];
            if(page && limit){
                [rows] = await pool.query(`
                    SELECT * FROM discount_codes
                    ORDER BY discount_code_id ASC
                    LIMIT ? OFFSET ?
                `,[limit, offset]);
            }else{
                [rows] = await pool.query(`
                    SELECT * FROM discount_codes 
                    ORDER BY discount_code_id ASC
                `,[]);  
            }

            res.json({data : {
                discounts: rows,
                count: count
            }});

        }
        catch (error) {
            res.status(500).json({ "Internal server error": error });
            console.log(error);
        }
    }
}


module.exports = discountController;