const pool = require("../../database/index");

const nationalityController = {
    getAll: async (req, res) => {
        try {
            const [rows, fields] = await pool.query("SELECT * FROM nationality");
            res.json({
                data: rows
            });
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : " , error});
        }
    },
};

module.exports = nationalityController;