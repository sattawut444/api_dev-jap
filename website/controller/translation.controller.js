const pool = require("../../database/index");

const translationController = {
  index: async (req, res) => {
    const { lang } = req.params;
    const pathname = req.query.pathname ;
    // console.log(pathname)
    // Initialize conditions for page selection
    let pageCondition = `page IN ("global_variables", "navbar", "footer", "validation")`;
    if (pathname === "/") {
        pageCondition += ` OR page = "homepage"`;
    } else if (pathname.includes("/login") || pathname.includes("/register") || pathname.includes("/trip") || pathname.includes("/salepage")) {
        pageCondition += ` OR page = "loginpage"`;
        pageCondition += ` OR page = "registerpage"`;
    } else if (pathname.includes("/reset-password")){
        pageCondition += ` OR page = "resetpasswordpage"`; 
    } else if (pathname.includes("/flash-sale-deals")){
      pageCondition += ` OR page = "flashsalepage"`; 
    }  else if (pathname.includes("/profile")){
      pageCondition += ` OR page = "profilepage"`; 
    } else if (pathname.includes("/discount-coupon")){
      pageCondition += ` OR page = "couponpage"`; 
    } else if (pathname.includes("/promotion")){
      pageCondition += ` OR page = "promotionpage"`; 
    } else if (pathname.includes("/travel")){
      pageCondition += ` OR page = "travelpage"`; 
    } else if (pathname.includes("/attraction")){
      pageCondition += ` OR page = "attractionpage"`; 
    } else if (pathname.includes("/eSim")){
      pageCondition += ` OR page = "esimpage"`; 
    } else if (pathname.includes("/skyscanner")){
      pageCondition += ` OR page = "skyscannerpage"`; 
    } else if (pathname.includes("/skyscanner")){
      pageCondition += ` OR page = "skyscannerpage"`; 
    } else if (pathname.includes("/create-your-new-trip") || pathname.includes("/createTripPlanner")){
      pageCondition += ` OR page = "tripplanner_createpage"`; 
    } else if (pathname.includes("/add-and-edit-trip") || pathname.includes("/addEditTripPlanner")){
      pageCondition += ` OR page = "tripplanner_addandeditpage"`; 
    } else if (pathname.includes("/detailTableTripPlannerJourney") || pathname.includes("/summary-of-trip-details")){
      pageCondition += ` OR page = "tripplanner_detailjourneypage"`; 
    } else if (pathname.includes("/detailTableTripPlannerBudget") || pathname.includes("/summary-of-trip-expenses")){
      pageCondition += ` OR page = "tripplanner_detailbudgetpage"`; 
    } else if (pathname.includes("/tripPlannerSuccess") || pathname.includes("/create-trip-success")){
      pageCondition += ` OR page = "tripplanner_successfulpage"`; 
    } else if (pathname.includes("/tripplanner-product")){
      pageCondition += ` OR page = "tripplanner_productpage"`; 
    }  

    try {
        // Query your database for translations with the selected language and conditions
        const [translations] = await pool.query(`
          SELECT variable, value_${lang} AS translation
          FROM language_values
          WHERE value_${lang} IS NOT NULL
          AND (${pageCondition});
        `);

        // Transform the array of translations into an object
        const formattedTranslations = translations.reduce((acc, { variable, translation }) => {
            acc[variable] = translation;
            return acc;
        }, {});

        res.json(formattedTranslations);
    } catch (error) {
        console.error('Error fetching translations:', error);
        res.status(500).send('Error fetching translations');
    }
  }


    
}

module.exports = translationController;