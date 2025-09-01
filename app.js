const express = require("express");
const cors = require("cors");
const session = require("express-session");
const cookieParser = require("cookie-parser");
const passport = require("passport");
const dotenv = require("dotenv").config();
const Memcached = require("memcached");
const MemcachedStore = require("connect-memcached")(session);
const path = require("path");
const pool = require("./database/index");
const app = express();

// Website Routes //
const productlinktivityRouter = require("./website/routes/productlinktivity.router");
const productAiraloRouter = require("./website/routes/productAiralo.router");
const productVacayRouter = require("./website/routes/productVacay.router");
const orderyRouter = require("./website/routes/order.router");
const nationalityRouter = require("./website/routes/nationality.router");
const producsRouter = require("./website/routes/product.router");
const checkserverRouter = require("./website/routes/checkserver.router");
const customerRouter = require("./website/routes/customer.router");
const addressRouter = require("./website/routes/address.router");
const searchRouter = require("./website/routes/search.router");
const tripplannerRouter = require("./website/routes/trip_planner.router");
const sessionRouter = require("./website/routes/session.router");
const favoritesRouter = require("./website/routes/favorite.route");
const couponsRouter = require("./website/routes/coupon.router");
const comboRouter = require("./website/routes/combo.router");
const reviewRouter = require("./website/routes/review.router");
const bennerRouter = require("./website/routes/banner.router");
const BasketRouter = require("./website/routes/basket.router");
const translationRouter = require("./website/routes/translation.route");
const onlineFairRouter = require("./website/routes/onlineFair.router");
const articleRouter = require("./website/routes/article.router");
const discountRouter = require("./website/routes/discount.router");
const chatRouter = require("./website/routes/chat.router");
const productsPackageRouter = require("./website/routes/products_package.router")
const hotelsRouter = require("./website/routes/hotels.router")
const hotelsBackofficeRouter = require("./website/routes/hotelsBackoffice.router");
// const rewardsRouter = require("./website/routes/rewards.router");
// const ekiRouter = require("./website/routes/eki.router");
const tripRouter = require("./website/routes/trip.router")
// Mobile Routes //
const customerMobileRouter = require("./mobile/routes/customer.router");
const favoriteMobileRouter = require("./mobile/routes/favorite.router");
const searchMobileRouter = require("./mobile/routes/search.router");
const tripplannerMobileRouter = require("./mobile/routes/tripplanner.router");
const tripMobileRouter = require("./mobile/routes/trip.router")
const attractionsRouter = require("./website/routes/attractions.router")
const attractionBackofficeRouter = require("./website/routes/attractionBackoffice.router")

// CORS Configuration
app.use(cors({
  origin:(origin, callback) => {
    callback(null, true);      
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE'], // กำหนดเมธอดที่ยอมรับ
  credentials: true // อนุญาตการส่ง credentials
}));

// General Middlewares
app.set("trust proxy", 1);
app.use(cookieParser());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: false }));

// Determine whether the environment is production or development
const isProduction = process.env.NODE_ENV === "production";
console.log(`The server is running on the mode ${process.env.NODE_ENV}`)

// Memcached Configuration
let sessionStore;
if (isProduction) {
  const memcachedClient = new Memcached(process.env.HOST_FOR_MEMCACHED, {
    retries: 10,
    retry: 10000,
    remove: false,
  });

  sessionStore = new MemcachedStore({
    hosts: [process.env.HOST_FOR_MEMCACHED],
    secret: process.env.SECRETKEY,
    prefix: process.env.API_WEB_ORIGIN === "https://api.japanallpass.com" ? "japanallpass_" : "developers_",
    touchAfter: 0, // Disable touch to prevent expiry being refreshed unnecessarily
    stringify: false,
    client: memcachedClient,
    autoReconnect: true,
    retries: 10,
    retry: 10000,
  });
  console.log("Using Memcached session store");
} else {
  sessionStore = new session.MemoryStore(); // Use in-memory session store for development
  console.log("Using in-memory session store for development");
}
console.log(process.env.DomainConfig,"DomainConfig")
// Express-Session Configuration
app.use(
  session({
    secret: process.env.SECRETKEY,
    resave: false,
    saveUninitialized: false,
    rolling : false,
    store: sessionStore, 
    cookie: {
      domain: isProduction ? process.env.DomainConfig : undefined,
      maxAge: 24 * 1000 * 60 * 60, //*24 กำหนด timeout หน่วยเป็น millisecond
      httpOnly: false, // เพิ่มความปลอดภัยโดยป้องกันการเข้าถึงคุกกี้จาก client-side JavaScript
      secure: false,
      // sameSite: 'none',
    },
  })
); 

// Passport Configuration
app.use(passport.initialize());
app.use(passport.session());
require("./passport"); // Ensure passport strategy setup is correct
 
// Static Files Handling
const imageDirectory = path.join("/home/vhost/nooxs/backofficedevs/public");
const imageDirectoryApi = path.join("/home/vhost/nooxs/api/public");
const fileDirectoryApi = path.join("/home/vhost/nooxs/api/fileall");
const fileDirectoryApiDev = path.join("/home/vhost/nooxs/api_dev/fileall");
const imageDirectory2 = path.join("/home/vhost/nooxs/backoffice/public");

app.use("/images", express.static(imageDirectory));
app.use("/imagesApi", express.static(imageDirectoryApi));
app.use("/images2", express.static(imageDirectory2));
app.use("/fileApi", express.static(fileDirectoryApi));
app.use("/fileApiDev", express.static(fileDirectoryApiDev));
app.use("/public-images", express.static(path.join(__dirname, "/public/images")));
app.use("/public-videos", express.static(path.join(__dirname, "/public/videos")));
app.use("/trip-pdf-images", express.static(path.join(__dirname, "/formmail/trip/images")));
app.use('/trip-pdf-fonts', express.static(path.join(__dirname, '/formmail/trip/fonts')));

// Routes website
app.use("/api/productlinktivity", productlinktivityRouter);
app.use("/api/order", orderyRouter);
app.use("/api/nationality", nationalityRouter);
app.use("/api/customer", customerRouter);
app.use("/api/products", producsRouter);
app.use("/api/checkserver", checkserverRouter);
app.use("/api/address", addressRouter);
app.use("/api/search", searchRouter);
app.use("/api/airalo", productAiraloRouter);
app.use("/api/tripplanner", tripplannerRouter);
app.use("/api/session", sessionRouter);
app.use("/api/favorites", favoritesRouter);
app.use("/api/coupons", couponsRouter);
app.use("/api/combo", comboRouter);
app.use("/api/vacay", productVacayRouter);
app.use("/api/review", reviewRouter);
app.use("/api/banner", bennerRouter);
app.use("/api/basket", BasketRouter);
app.use("/api/translation", translationRouter);
app.use("/api/online_fair", onlineFairRouter);
app.use("/api/article", articleRouter);
app.use("/api/discount", discountRouter);
app.use("/api/chat", chatRouter);
app.use("/api/products_package",productsPackageRouter)
app.use("/api/hotels",hotelsRouter)
app.use("/api/hotels/backoffice",hotelsBackofficeRouter)
app.use("/api/attraction/backoffice",attractionBackofficeRouter)
// app.use("/api/rewards", rewardsRouter);
// app.use("/api/eki", ekiRouter);
app.use("/api/trip", tripRouter);
//Routes mobile
app.use("/api/customer/mobile", customerMobileRouter);
app.use("/api/favorite/mobile", favoriteMobileRouter);
app.use("/api/search/mobile", searchMobileRouter);
app.use("/api/tripplanner/mobile", tripplannerMobileRouter);
app.use("/api/trip/mobile", tripMobileRouter);
app.use("/api/attractions", attractionsRouter);
// Example Logout Route
app.post("/logout", (req, res) => {
  if (!req.session) {
    return res.status(400).json({ message: "No session found" });
  }

  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ message: "Failed to logout" });
    }

    // Clear the session cookie
    res.clearCookie("connect.sid", {
      path: "/",
      domain: isProduction ?  process.env.DomainConfig: undefined,
      httpOnly: false,
      secure: false,  // Secure only in production
    });

     // Clear the session cookie
     res.clearCookie("token", {
      path: "/",
      domain: isProduction ?  process.env.DomainConfig: undefined,
      httpOnly: false,
      secure: false,  // Secure only in production
    });

    // Clear the session cookie
    res.clearCookie("expire.at", {
      path: "/",
      domain: isProduction ?  process.env.DomainConfig : undefined,
      httpOnly: false,
      secure: false,  // Secure only in production
    });
    
    return res.json({ message: "Logout successful" });
  });
});

// Root Route//ฝฝ//test
app.get("/", (req, res) => {
  res.redirect(process.env.Host_web_origin);
});

// Server Start
////
const PORT = process.env.PORT || 3003;
app.listen(PORT, () => {
  console.log(`Server ready at: http://localhost:${PORT}`);
});
