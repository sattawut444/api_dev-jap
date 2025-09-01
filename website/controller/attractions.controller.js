const pool = require("../../database/index");

const attractionsController = {
    getAttractions: async (req, res) => {
        try {   

        const [rows] = await pool.query(`SELECT 
            products.products_id,
            products.product_name,
            products.detail,
            products.id_api,
            products.detail,
            products.type_form_linktivity as form_id,
            products.product_params,
            products.desciption_name,
            products.promotion_type,
            products.source
            FROM products
            WHERE status = 1 AND status_confirm = 1
             AND source NOT IN ('airalo', 'vacay') AND source='attraction'
             limit 4`);
             if (rows.length === 0) {
                return res.status(404).send("Product not found");
            }   
            for (const item of rows) {
                const [row12] = await pool.query(
                    `SELECT *,
                    (SELECT COUNT(*) FROM attraction_list WHERE products_plans_id = products_plans.products_plans_id) as attraction_list_count
                    FROM products_plans
                    WHERE products_id = ?`,
                    [item.products_id]
                );
                if (row12.length > 0) {
                    // Find the minimum initial_price (as number) among all plans
                    // let minInitialPrice = Math.min(
                    //     ...row12
                    //         .map(plan => parseFloat(plan.initial_price))
                    //         .filter(price => !isNaN(price))
                    // );
                    // Set product__price = minInitialPrice for the plan(s) with the minimum initial_price
                 await row12.forEach(async (plan) => {
            
                        if (parseFloat(plan.price) > 0.00) {
                            plan.product_price = parseFloat(plan.price);
                        } else {
                            plan.product_price = parseFloat(plan.initial_price);
                        }
                    });
                    item.products_plans = row12.filter(plan =>  Math.min(parseFloat(plan.product_price)) ); 
                }
            }
        res.status(200).json({data:rows});
    } catch (error) {
        console.error("Error:", error);
        res.status(500).send("Internal Server Error");
    }
    }
}

module.exports = attractionsController;  