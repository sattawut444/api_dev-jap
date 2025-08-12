const pool = require("../../database/index");

const sessionController = {
    checkAllSession: async (req, res) => {
        try {
            const [allSessionIdResults] = await pool.query("SELECT session_id FROM users_credentials WHERE session_id IS NOT NULL");
            
            // allSessionIdResults might be a complex object depending on your database, so we extract the session IDs
            const allSessionIds = allSessionIdResults.map(row => row.session_id);

            // Collect all session data using Promise.all
            const sessionDataPromises = allSessionIds.map(session_id => {
                // console.log(session_id)
                return new Promise((resolve, reject) => {
                    req.sessionStore.get(session_id, (err, sessionData) => {
                        if (err) {
                            console.error("Error accessing session:", err);
                            return reject(err);  // Reject if there's an error
                        }
                        // console.log(sessionData)

                        if (!sessionData) {
                            return resolve({ session_id, error: "Session not found" });  // Resolve with a "not found" message if session is missing
                        }
    
                        // Attach session data to the session ID
                        resolve({ session_id, user: sessionData });
                    });
                });
            });
    
            // Wait for all promises to complete
            const allSessions = await Promise.all(sessionDataPromises);
            
            // Filter out the sessions that have errors
            const validSessions = allSessions.filter(session => !session.error);

            // Send the final response with only valid session data
            res.json({ data: validSessions });
            
        } catch (err) {
            console.error("Error fetching sessions:", err);
            res.status(500).json({ "Internal server error": err });
        }
    },
    testGroupJTR: async (req, res) => {
        const product_group_id = 1;

        const [product_group] = await pool.query(`
            SELECT * FROM products_sub_group 
            WHERE product_group_id = ?
        `,
        [product_group_id]
        )

        for (const item of product_group){
            const product_id = item.product_id;

            const [product_detail] = await pool.query(`SELECT products.*, product_cover_img.url_img  FROM products JOIN product_cover_img ON product_cover_img.products_id = products.products_id  WHERE products.products_id = ?`,[product_id]);
            const [plans] = await pool.query(`SELECT * FROM products_plans WHERE products_id = ?`, [product_id]);
            const plans_filter_product_price = plans.map((item)=>{
                let product_price = 0;
                if(parseFloat(item.flash_sale_price) > 0 ){
                    product_price = item.flash_sale_price;
                }
                else if(parseFloat(item.price) > 0){
                    product_price = item.price;
                }
                else{
                    product_price = item.initial_price
                }
                return {...item, product_price}
            })

            item.product_detail = product_detail;
            item.plans = plans_filter_product_price;
            
        }

        res.json({
            data : product_group
        })
        
    },
    getIP: async (req, res) => {
        // Extract the IP address from request headers or connection info
        const ip =
          req.headers['x-forwarded-for']?.split(',')[0] ||  // Client IP behind a proxy
          req.connection.remoteAddress ||                   // Standard field
          req.socket.remoteAddress ||                       // Newer versions of Node.js
          req.connection.socket?.remoteAddress;             // Compatibility fallback
        // console.log(ip)
        // Send the IP address as a response
        res.status(200).json({ ip: ip || null });
    }
    
    
}

module.exports = sessionController;