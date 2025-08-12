const pool = require("../../database/index");

const bannerController = {
    index: async (req, res) => {
    try{
      const {name} = req.params

      let banners;
      if(name === "homepage-banner-discounts"){
        [banners] = await pool.query(
          `SELECT banner_c2b.*, discount_codes.*, discount_codes.name AS discount_code_name FROM banner_c2b
          JOIN discount_codes ON
            discount_codes.discount_code_id = banner_c2b.item
          WHERE banner_c2b.name = ?
          ORDER BY id ASC
          `,[name]);
      }else{
        [banners] = await pool.query(
          `SELECT * FROM banner_c2b WHERE name = ?
          ORDER BY id ASC
          `,[name]);
      }

      res.json({
        data: banners
      })

    } catch (error) {
      console.error('Error get Banner:', error);
      res.status(500).json({ message: 'Internal server error', error: error.message });
    }
    },
};

module.exports = bannerController;