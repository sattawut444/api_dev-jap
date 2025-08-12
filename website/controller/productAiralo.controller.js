const pool = require("../../database/index");
const axios = require('axios');
const xml2js = require('xml2js');
const moment = require('moment');
const productAiraloController = {

    // Get Country ----------------------------------------
    GetCountry: async (req, res) => {
        try {
            const body = req.query;
            // console.log(body)
            const limit = parseInt(body.limit) || 10;
            const page = parseInt(body.page) || 1; 
            const offset = (page - 1) * limit;
            const queryOptions = []
            let query = `
            SELECT DISTINCT
                arl_product_type.id,
                arl_product_type.slug,
                arl_product_type.country_code,
                arl_product_type.title,
                arl_operators.type,
                arl_product_type.image,
                arl_product_type.create_at
            FROM arl_product_type
            INNER JOIN arl_operators ON arl_product_type.id = arl_operators.arl_product_type_id
            INNER JOIN products ON arl_operators.id = products.id_api
            WHERE products.source = 'airalo' AND products.status = 1 `;
            
            if (body.type) {
                query += `AND arl_operators.type = ?`;
                queryOptions.push(body.type);
                if(body.name){
                    query += `AND arl_product_type.slug = ?`;
                    queryOptions.push(body.name);
                }
            }
                query += `LIMIT ? OFFSET ?`;
                queryOptions.push(limit,offset);
            const [rows] = await pool.query(query,queryOptions);            
            if(rows.length === 0){
                res.status(404).json({ error: "No data found" });
            }else{
                res.status(200).json({data: rows, totelData: rows.length, page: page});
            }
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
        
    },
    productCount : async (req,res) => {
        try{
            const body = req.query;
            let query = `
            SELECT
                COUNT(DISTINCT arl_product_type.id) AS product_count
            FROM arl_product_type
            INNER JOIN arl_operators ON arl_product_type.id = arl_operators.arl_product_type_id
            INNER JOIN products ON arl_operators.id = products.id_api
            WHERE products.source = 'airalo' AND products.status = 1 AND arl_operators.type = ? `;

            const [rows] = await pool.query(query,[body.type]);            
            
            if (rows.length === 0){
                res.status(404).json({ error: "No data found" });
            } else {
                res.status(200).json({data: rows});
            }
        
        }
        catch(error){
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
    },
    // Get Product ----------------------------------------
    GetProduct: async (req, res) => {
        try {
            const body = req.query
            const [operators] = await pool.query("SELECT id FROM arl_operators WHERE arl_operators.arl_product_type_id = ?", [body.id]);
            let data = {
                operators: []
            }
            for(const Operator of operators){
                let packages = [];
                if(!body.category){
                    [packages] = await pool.query(`
                        SELECT 
                            products.products_id,
                            products.id_api,
                            products_plans.products_plans_id as products_plans_id,
                            products_plans.airalo_plans_id as pk_id,
                            arl_operators.id as arl_operators_id,
                            products.product_name,
                            products.desciption_name,
                            products_plans.day,
                            products_plans.initial_price,
                            products_plans.price,
                            products_plans.flash_sale_price,
                            products_plans.name as product_plan_name,
                            products.promotion_start_date,
                            products.promotion_end_date,
                            products.promotion_start_time,
                            products.promotion_end_time,
                            products.type_form_linktivity as form_product,
                            products.status_popular,
                            arl_operators.image,
                            arl_operators.gradient_start,
                            arl_operators.gradient_end,
                            products_plans.updated_at
                        FROM products 
                        INNER JOIN arl_operators ON products.id_api = arl_operators.id
                        INNER JOIN products_plans ON products.products_id  = products_plans.products_id
                        WHERE products.status = 1 AND products.status_confirm = 1 AND products.id_api = ? AND products.source = ? `, [Operator.id, 'airalo']
                    );
                } else {
                    [packages] = await pool.query(`
                        SELECT 
                            products.products_id,
                            products.id_api,
                            products_plans.products_plans_id as products_plans_id,
                            products_plans.airalo_plans_id as pk_id,
                            arl_operators.id as arl_operators_id,
                            products.product_name,
                            products.desciption_name,
                            products_plans.day,
                            products_plans.initial_price,
                            products_plans.price,
                            products_plans.flash_sale_price,
                            products_plans.name as product_plan_name,
                            products.promotion_start_date,
                            products.promotion_end_date,
                            products.promotion_start_time,
                            products.promotion_end_time,
                            products.type_form_linktivity as form_product,
                            products.status_popular,
                            arl_operators.image,
                            arl_operators.gradient_start,
                            arl_operators.gradient_end,
                            products_plans.updated_at
                        FROM products 
                        INNER JOIN arl_operators ON products.id_api = arl_operators.id
                        INNER JOIN products_plans ON products.products_id  = products_plans.products_id
                        WHERE products.status = 1 
                        AND products.status_confirm = 1 
                        AND products.id_api = ? 
                        AND products.source = ? 
                        AND TRIM(products_plans.category) = TRIM(?)
                        `, 
                        [Operator.id, 'airalo', body.category]
                    );
                }

                for(const item of packages){
                    const [image_checked_get] = await pool.query(`
                        SELECT url_img FROM product_cover_img WHERE products_id = ? AND status_home = 1
                    `,[item.products_id]);
                    
                    if(image_checked_get && image_checked_get.length > 0){
                        item.image = image_checked_get[0].url_img;
                    }else{
                        const [image_get] = await pool.query(`
                            SELECT url_img FROM product_cover_img WHERE products_id = ?
                        `, [item.products_id]);
                        if(image_get && image_get.length > 0){
                            item.image = image_get[0].url_img;  
                        }
                    }
                }

                let packagesData = await Promise.all(packages.map(async (pkg) => {
                    // console.log("popular: ",pkg.status_popular)
                    const [formProduct] = await pool.query("SELECT * FROM form_product WHERE form_product_id = ?",[pkg.form_product])
                    if(formProduct[0]){
                        pkg.form_product = formProduct[0]
                    }

                    const parts = pkg.day.split(" - ").map(part => part.trim());
                    const products_plans_day = pkg.day;
                    const promotionStartDate = moment(pkg.promotion_start_date).format('YYYY-MM-DD');
                    const promotionStartTime = pkg.promotion_start_time;

                    const promotionEndDate = moment(pkg.promotion_end_date).format('YYYY-MM-DD');
                    const promotionEndTime = pkg.promotion_end_time;

                    if (promotionStartDate && promotionStartTime) {
                        const startDateTime = `${promotionStartDate}T${promotionStartTime}`;
                        pkg.promotion_start_datetime = moment(startDateTime, moment.ISO_8601).format('YYYY-MM-DDTHH:mm:ss');
                    } else {
                        pkg.promotion_start_datetime = null;
                    }
        
                    if (promotionEndDate && promotionEndTime) {
                        const endDateTime = `${promotionEndDate}T${promotionEndTime}`;
                        pkg.promotion_end_datetime = moment(endDateTime, moment.ISO_8601).format('YYYY-MM-DDTHH:mm:ss');
                    } else {
                        pkg.promotion_end_datetime = null;
                    }
                    const now = moment();
                    let diffDay = moment(new Date()).diff(moment(pkg.updated_at), 'days');
                    let isPromotionPeriod = pkg.promotion_start_datetime && pkg.promotion_end_datetime &&
                    now.isBetween(pkg.promotion_start_datetime, pkg.promotion_end_datetime);

                    if (isPromotionPeriod && pkg.flash_sale_price > 0) {
                        pkg.product_price = pkg.flash_sale_price;
                    } else {
                        if (pkg.price === "0.00" || pkg.price === "0" || diffDay > 7) {
                            pkg.product_price = pkg.initial_price;
                        } else {
                            pkg.product_price = pkg.price;
                        }
                    }
                    let img = ''
                    if(pkg.url_img != null){
                        img = pkg.url_img
                    }else{
                        img = pkg.image
                    }
                    return {
                        id: pkg.products_id,
                        id_api: pkg.id_api,
                        pk_id: pkg.pk_id,
                        product_plan_id : pkg.products_plans_id,
                        arl_operators_id: pkg.arl_operators_id,
                        product_plan_initial_price : pkg.initial_price,
                        product_plan_promotion_price : pkg.price,
                        product_plan_flash_sale_price : pkg.flash_sale_price,
                        product_plan_name: pkg.product_plan_name,
                        name: pkg.product_name,
                        data: parts[0] || null,
                        calls: parts[2] || null,
                        texts: parts[1] || null,
                        days: parts[3] || null,
                        products_plans_day: products_plans_day,
                        price: pkg.product_price,
                        flash_sale_price: pkg.flash_sale_price,
                        status_popular:pkg.status_popular,
                        image: img,
                        desciption_name: pkg.desciption_name,
                        form_product: pkg.form_product,
                        gradient_start: pkg.gradient_start,
                        gradient_end: pkg.gradient_end,
                        updated_at: pkg.updated_at
                    };
                }));

                const package = []
                const packagesCall = []
                for(const packages of packagesData){
                    if(packages.calls){
                        packagesCall.push(packages);
                    }else{
                        package.push(packages);
                    }
                }
                if(package.length > 0){
                    data.operators.push({
                        packages: package
                    });
                }
                if(packagesCall.length > 0){
                    data.operators.push({
                        packagesCall: packagesCall
                    });
                }
                // data.operators.push({
                //     packages: packagesData
                // });
            }

            const [countries] = await pool.query(`
                SELECT 
                    arl_countries.id,
                    arl_countries.title,
                    arl_countries.image
                FROM arl_countries
                INNER JOIN arl_operators ON arl_countries.arl_operators_id = arl_operators.id
                WHERE arl_operators.arl_product_type_id = ?`, [body.id]
            );
            data.operators.push({
                countries: countries
            });
            if(data.length === 0){
                res.status(404).json({ error: "No data found" });
            }else{
                res.status(200).json({data: data, totelData: data.length });
            }
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }

    },
    // Get Detail ----------------------------------------
    GetDetail: async (req, res) => {
        try {
            const body = req.params
            let data = {
                operators: [],
                countries: []
            }
            const [operators] = await pool.query(`
                SELECT 
                    arl_operators.id,
                    products.product_name ,
                    arl_operators.plan_type,
                    arl_operators.activation_policy,
                    arl_operators.is_kyc_verify,
                    arl_operators.rechargeability,
                    arl_operators.other_info,
                    arl_operators.gradient_start,
                    arl_operators.gradient_end
                FROM arl_operators
                INNER JOIN products ON arl_operators.id = products.id_api
                WHERE arl_operators.id = ? AND products.source = ? `, [body.id,'airalo']
            );
            const [countries] = await pool.query(`
                SELECT DISTINCT
                    arl_coverages.id,
                    arl_coverages.name,
                    arl_countries.title,
                    arl_countries.image
                FROM arl_coverages
                INNER JOIN arl_countries ON arl_coverages.name = arl_countries.country_code
                WHERE arl_coverages.arl_operators_id = ?`, [body.id]
            );
            for(const Operator of operators){
                const kyc_verify = Operator.is_kyc_verify ? 'Required-Default' : 'Not Required';
                const ip_routing = Operator.rechargeability ? 'Yes' : 'No';
                const rechargeability = Operator.rechargeability ? 'Available' : 'Not Available';
                data.operators.push({
                    id: Operator.id,
                    name: Operator.product_name,
                    plan_type: Operator.plan_type,
                    activation_policy: Operator.activation_policy,
                    ip_routing: ip_routing,
                    is_kyc_verify: kyc_verify,
                    rechargeability: rechargeability,
                    other_info: Operator.other_info,
                    gradient_start: Operator.gradient_start,
                    gradient_end: Operator.gradient_end
                })
            }
            for (const country of countries) {
                const [coverages] = await pool.query("SELECT id, name, types FROM arl_networks WHERE arl_coverages_id = ?", [country.id]);
                data.countries.push({
                    name: country.title,
                    networks: coverages.map(coverage => ({
                        name: coverage.name,
                        types: coverage.types
                    })),
                    image: country.image,
                });
            }
            
            if(data.length === 0){
                res.status(404).json({ error: "No data found" });
            }else{
                res.status(200).json({data: data, totelData: data.length });
            }
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
    },
    // Get Search ----------------------------------------
    GetSearch: async (req, res) => {
        const {search} = req.params
        try {
            let query = `
            SELECT DISTINCT
                arl_product_type.id,
                arl_product_type.slug,
                arl_product_type.title,
                arl_product_type.image,
                arl_product_type.create_at
            FROM arl_product_type
            INNER JOIN arl_operators ON arl_product_type.id = arl_operators.arl_product_type_id
            INNER JOIN products ON arl_operators.id = products.id_api
            WHERE products.source = 'airalo' AND products.status = 1 AND arl_product_type.slug LIKE ? AND arl_operators.type = "local"`;
            const [country] = await pool.query(query, [`%${search}%`]);
            const data = country
            if(data.length === 0){
                res.status(404).json({ error: "No data found" });
            }else{
                res.status(200).json({data: data, totelData: data.length });
            }
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
    },
    // Get Devices ----------------------------------------
    GetDevices: async (req, res) => {
        try {
            const body = req.params;
            let values = [];
            let sql = `
                SELECT 
                    id,
                    model,
                    os,
                    brand,
                    name,
                    created_at,
                    updated_at
                FROM arl_devices`;
            if (body.brand) {
                sql += ` WHERE brand = ?`;
                values.push(body.brand);
            }
            const [rows] = await pool.query(sql, values);
            const data = rows
            if(data.length === 0){
                res.status(404).json({ error: "No data found" });
            }else{
                res.status(200).json({data: data, totelData: data.length });
            }
        } catch (error) {
            console.error("Error executing query:", error);
            res.status(500).json({ error: "Internal server error : ", error });
        }
    }
}
module.exports = productAiraloController;