const pool = require("../../database/index");

const checkserverController = {
    checkstatus: async (req, res) => {
        try {
            const [rows, fields] = await pool.query("SELECT products_id  FROM products");
            res.send("serverOK");

        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : " , error});
        }
        
    }
}

module.exports = checkserverController;