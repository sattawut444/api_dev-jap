const pool = require("../../database/index");
const jwt = require("jsonwebtoken");
const isProduction = process.env.NODE_ENV === "production";

const passportcallbackController = {
    googleLogin: async (req, res) => {
        try {
            if (!req.user) {
                return res.status(400).redirect(`${process.env.Host_web_origin}/login/LoginFailure`);
            }

            const state = JSON.parse(req.query.state || '{}');
            const nextUrl = state.next || '/';
            const rememberMe = state.rememberMe;

            // console.log(nextUrl)
            // console.log(rememberMe)

            // // Retrieve user application data from users_applications table
            const sqlSelectApplications = "SELECT * FROM users_credentials WHERE google_id = ? AND deleted_at IS NULL";
            const sqlValuesApplications = [req.user.id];
            const [rows1] = await pool.query(sqlSelectApplications, sqlValuesApplications);

            // If user application data doesn't exist, return error
            if (rows1.length === 0) {
                return res.status(401).json({ message: "Invalid credentials", check: rows1, email: req.user.emails[0].value });
            }

            const querySelectSApplications = "SELECT * FROM users_applications WHERE users_credentials_id = ? AND deleted_at IS NULL";
            const queryValueApplications = [rows1[0].users_credentials_id];
            const [rows2] = await pool.query(querySelectSApplications, queryValueApplications);

            if (rows2.length === 0) {
                return res.status(401).json({ message: "Invalid credentials : rows2", check: rows2 });
            }

            const userAgent = req.headers["user-agent"];
            const xForwardedFor = req.headers['x-forwarded-for']?.split(',')[0] || // Client IP behind a proxy
                req.connection.remoteAddress ||  // Standard field
                req.socket.remoteAddress ||      // Newer versions of Node.js
                req.connection.socket?.remoteAddress || null;  // Compatibility fallback
            const realIp = req.headers["x-real-ip"] || req.ip;
            const addr = req.headers["remote_addr"];
            const currentDatetime = new Date();
            const Y = currentDatetime.getFullYear();
            const M = ("0" + (currentDatetime.getMonth() + 1)).slice(-2);
            const tableName = `log_login_${Y}_${M}`;
            const query = `SHOW TABLES LIKE '${tableName}'`;
            const [rowsCheckForNewMouth] = await pool.query(query);

            if (rowsCheckForNewMouth.length === 0) {
                const createTableQuery = `
            CREATE TABLE \`${tableName}\` (
            id INT(6) UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            userAgent VARCHAR(255) NOT NULL,
            xForwardedFor VARCHAR(255) NULL,
            realIp VARCHAR(255) NOT NULL,
            user_id INT(11) NOT NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL
            )
            `;
                await pool.query(createTableQuery);
                // console.log(`Table \`${tableName}\` created successfully`);
            } else {
                // console.log(`Table \`${tableName}\` already exists`);
            }

            const email1 = req.user.emails[0].value;
            req.session.user = email1;
            req.session.login_id = rows1[0].users_credentials_id;
            req.session.profile_id = rows2[0].users_applications_id;
            req.session.login_channel = "gmail"

            let xForwardedForReserve = "undefined";
            const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,xForwardedFor,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?)`;
            //const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,user_id,created_at,updated_at) VALUES (?,?,?,?,?)`;
            const LogLoginValues = [
                userAgent,
                realIp,
                xForwardedFor || xForwardedForReserve,
                rows1[0].users_credentials_id,
                currentDatetime,
                currentDatetime,
            ];
            // ดำเนินการ query หลังจากส่ง response แล้ว
            await pool.query(queryInsert, LogLoginValues);

            // Save session_id into the database
            const session_id = req.sessionID;
            const user_id = req.session.login_id;
            const insertCredentialsQuery =
                "UPDATE users_credentials SET session_id = ?, updated_at = now() WHERE users_credentials_id = ?";
            const credentialsValues = [session_id, user_id];
            await pool.query(insertCredentialsQuery, credentialsValues);

            //remember me 
            const currentDate = new Date();
            if (rememberMe === "true") {
                const time = 7 * 24 * 60 * 60 * 1000; // 7 days
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig  : undefined,
                    maxAge: time,
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            } else {
                const time = 1 * 24 * 60 * 60 * 1000;
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig  : undefined,
                    maxAge: time,  // Max age in milliseconds (1 day)
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            }

            // Redirect to the main application page
            res.status(200).redirect(nextUrl);
        } catch (error) {
            console.error("Error in Google callback:", error);
            const encodedUser = encodeURIComponent(JSON.stringify(req.user || {}));
            res.status(500).redirect(`${process.env.Host_web_origin}/login/ERROR_LOGIN_GMAIL_500?error=${encodeURIComponent(error.message)}&user=${encodedUser}`);
        }
    },
    facebookLogin: async (req, res) => {
        try {
            // Check if user is authenticated via Facebook OAuth
            if (!req.user) {
                return res.status(400).redirect(`${process.env.Host_web_origin}/login/LoginFailure`);
            }

            const state = JSON.parse(req.query.state || '{}');
            const nextUrl = state.next || '/';
            const rememberMe = state.rememberMe;

            // // Retrieve user application data from users_applications table
            const sqlSelectApplications = "SELECT * FROM users_credentials WHERE facebook_id = ? AND deleted_at IS NULL";
            const sqlValuesApplications = [req.user.id];
            const [rows1] = await pool.query(sqlSelectApplications, sqlValuesApplications);

            // If user application data doesn't exist, return error
            if (rows1.length === 0) {
                return res.status(400).redirect(`${process.env.Host_web_origin}/login/LoginFailure`);
            }

            const querySelectSApplications = "SELECT * FROM users_applications WHERE users_credentials_id = ? AND deleted_at IS NULL";
            const queryValueApplications = [rows1[0].users_credentials_id];
            const [rows2] = await pool.query(querySelectSApplications, queryValueApplications);

            if (rows2.length === 0) {
                return res.status(401).json({ message: "Invalid credentials : rows2", check: rows2 });
            }

            const userAgent = req.headers["user-agent"];
            const xForwardedFor = req.headers['x-forwarded-for']?.split(',')[0] || // Client IP behind a proxy
                req.connection.remoteAddress ||  // Standard field
                req.socket.remoteAddress ||      // Newer versions of Node.js
                req.connection.socket?.remoteAddress || null;  // Compatibility fallback
            const realIp = req.headers["x-real-ip"] || req.ip;
            const addr = req.headers["remote_addr"];
            const currentDatetime = new Date();
            const Y = currentDatetime.getFullYear();
            const M = ("0" + (currentDatetime.getMonth() + 1)).slice(-2);
            const tableName = `log_login_${Y}_${M}`;
            const query = `SHOW TABLES LIKE '${tableName}'`;
            const [rowsCheckForNewMouth] = await pool.query(query);

            if (rowsCheckForNewMouth.length === 0) {
                const createTableQuery = `
               CREATE TABLE \`${tableName}\` (
               id INT(6) UNSIGNED AUTO_INCREMENT PRIMARY KEY,
               userAgent VARCHAR(255) NOT NULL,
               xForwardedFor VARCHAR(255) NULL,
               realIp VARCHAR(255) NOT NULL,
               user_id INT(11) NOT NULL,
               created_at DATETIME NOT NULL,
               updated_at DATETIME NOT NULL
               )
               `;
                await pool.query(createTableQuery);
                // console.log(`Table \`${tableName}\` created successfully`);
            } else {
                // console.log(`Table \`${tableName}\` already exists`);
            }

            let xForwardedForReserve = "undefined";
            const email1 = req.user.emails[0].value;
            req.session.user = email1;
            req.session.login_id = rows1[0].users_credentials_id;
            req.session.profile_id = rows2[0].users_applications_id;
            req.session.login_channel = "facebook";

            const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,xForwardedFor,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?)`;
            //const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,user_id,created_at,updated_at) VALUES (?,?,?,?,?)`;
            const LogLoginValues = [
                userAgent,
                realIp,
                xForwardedFor || xForwardedForReserve,
                rows1[0].users_credentials_id,
                currentDatetime,
                currentDatetime,
            ];

            await pool.query(queryInsert, LogLoginValues);

            // Save session_id into the database
            const session_id = req.sessionID;
            const user_id = req.session.login_id;
            const insertCredentialsQuery =
                "UPDATE users_credentials SET session_id = ?, updated_at = now() WHERE users_credentials_id = ?";
            const credentialsValues = [session_id, user_id];
            await pool.query(insertCredentialsQuery, credentialsValues);

            //remember me 
            const currentDate = new Date();
            if (rememberMe === "true") {
                const time = 7 * 24 * 60 * 60 * 1000; // 7 days
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig  : undefined,
                    maxAge: time,
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            } else {
                const time = 1 * 24 * 60 * 60 * 1000;
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig  : undefined,
                    maxAge: time,  // Max age in milliseconds (1 day)
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            }

            // Redirect to the main application page
            res.status(200).redirect(nextUrl);
        }
        catch (error) {
            res.status(500).redirect(`${process.env.Host_web_origin}/login/ERROR_LOGIN_FACEBOOK_500`);
        }

    },
    googleSync: async (req, res) => {

        if (!req.user) {
            return res.status(500).json("Unauthorized");
        }

        const sqlselect = "SELECT * FROM users_credentials WHERE google_id = ?";
        const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE google_email = ?";
        const gmailvalueUsersApplications = [req.user.emails[0].value];
        const [rows1] = await pool.query(sqlselect, [req.user.id]);
        const [rows2] = await pool.query(sqlselectUsersApplications, gmailvalueUsersApplications);

        if (rows1[0] || rows2[0]) {
            return res.status(400).redirect(`${process.env.Host_web_origin}/profile/Authentication/SyncFailure/${req.user.emails[0].value}`);
        }

        req.sessionStore.get(req.sessionID, async (err, sessionData) => {

            if (err) {
                return res.status(500).json("Internal server error");
            }

            if (!sessionData) {
                return res.status(404).json("Session not found , you have not logged in yet");
            }

            try {

                const profile_id = sessionData.profile_id;

                // Check if profile_id exists in users_applications
                const selectQuery = `SELECT * FROM users_applications WHERE users_applications_id  = ?`;
                const [rows1] = await pool.query(selectQuery, [profile_id]);

                if (rows1.length > 0) {
                    const currentDate = new Date();
                    const credentialsUpdateQuery = `UPDATE users_credentials SET google_id = ?, updated_at = ? WHERE users_credentials_id = ?`;
                    const credentialsValueQuery = [req.user.id, currentDate, rows1[0].users_credentials_id];
                    const [credentialsResult] = await pool.query(credentialsUpdateQuery, credentialsValueQuery);

                    const applicationsUpdateQuery = `UPDATE users_applications SET google_email = ?, updated_at = ? WHERE users_credentials_id = ?`;
                    const applicationsValueQuery = [req.user.emails[0].value, currentDate, rows1[0].users_credentials_id];
                    const [applicationsResult] = await pool.query(applicationsUpdateQuery, applicationsValueQuery);

                    if (applicationsResult.affectedRows > 0 && credentialsResult.affectedRows > 0) {
                        // res.status(200).redirect(`${process.env.Host_web_origin}/profile/Authentication`);
                        res.status(200).redirect(`${process.env.Host_web_origin}/profile/Authentication`);
                    } else {
                        // return res.status(500).redirect(`${process.env.Host_web_origin}/profile/Authentication/server-error`);
                        return res.status(500).json('Internal server error , please try again')
                    }
                } else {
                    // return res.status(404).redirect(`${process.env.Host_web_origin}/profile/Authentication/not-found-account`);
                    return res.status(404).json("Not found the account");
                }

            } catch (error) {
                // return res.status(500).redirect(`${process.env.Host_web_origin}/profile/Authentication/server-error`);
                return res.status(500).json("Internal server error , please try again")
            }

        });

    },
    facebookSync: async (req, res) => {

        if (!req.user) {
            return res.status(400).redirect(`${process.env.Host_web_origin}/profile/Authentication`);
        }

        const sqlselect = "SELECT * FROM users_credentials WHERE facebook_id = ?";
        const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE facebook_email = ?";
        const facebookvalueUsersApplications = [req.user.emails[0].value];
        const [rows1] = await pool.query(sqlselect, [req.user.id]);
        const [rows2] = await pool.query(sqlselectUsersApplications, facebookvalueUsersApplications);

        if (rows1[0] || rows2[0]) {
            return res.status(400).redirect(`${process.env.Host_web_origin}/profile/Authentication/SyncFailure/${req.user.emails[0].value}`);
        }

        req.sessionStore.get(req.sessionID, async (err, sessionData) => {

            if (err) {
                return res.status(500).json("Internal server error");
            }

            if (!sessionData) {
                return res.status(404).json("Session not found , you have not logged in yet");
            }

            try {

                const profile_id = sessionData.profile_id;

                // Check if profile_id exists in users_applications
                const selectQuery = `SELECT * FROM users_applications WHERE users_applications_id  = ?`;
                const [rows1] = await pool.query(selectQuery, [profile_id]);

                if (rows1.length > 0) {
                    const currentDate = new Date();
                    const credentialsUpdateQuery = `UPDATE users_credentials SET facebook_id = ?, updated_at = ? WHERE users_credentials_id = ?`;
                    const credentialsValueQuery = [req.user.id, currentDate, rows1[0].users_credentials_id];
                    const [credentialsResult] = await pool.query(credentialsUpdateQuery, credentialsValueQuery);

                    const applicationsUpdateQuery = `UPDATE users_applications SET facebook_email = ?, updated_at = ? WHERE users_credentials_id = ?`;
                    const applicationsValueQuery = [req.user.emails[0].value, currentDate, rows1[0].users_credentials_id];
                    const [applicationsResult] = await pool.query(applicationsUpdateQuery, applicationsValueQuery);

                    if (applicationsResult.affectedRows > 0 && credentialsResult.affectedRows > 0) {
                        // res.status(200).redirect(`${process.env.Host_web_origin}/profile/Authentication`);
                        res.status(200).redirect(`${process.env.Host_web_origin}/profile/Authentication`);
                    } else {
                        // return res.status(500).redirect(`${process.env.Host_web_origin}/profile/Authentication/server-error`);
                        return res.status(500).json('Internal server error , please try again')
                    }
                } else {
                    // return res.status(404).redirect(`${process.env.Host_web_origin}/profile/Authentication/not-found-account`);
                    return res.status(404).json("Not found the account");
                }

            } catch (error) {
                // return res.status(500).redirect(`${process.env.Host_web_origin}/profile/Authentication/server-error`);
                return res.status(500).json("Internal server error , please try again")
            }

        });

    },
    googleLoginWindow: async (req, res) => {
        try {
            // Check if user is authenticated via Google OAuth
            if (!req.user) {
                return res.status(400).redirect(`${process.env.Host_web_origin}/login/LoginFailure`);
            }

            const state = JSON.parse(req.query.state || '{}');
            const nextUrl = state.next || '/';
            const rememberMe = state.rememberMe;

            // // Retrieve user application data from users_applications table
            const sqlSelectApplications = "SELECT * FROM users_credentials WHERE google_id = ? AND deleted_at IS NULL";
            const sqlValuesApplications = [req.user.id];
            const [rows1] = await pool.query(sqlSelectApplications, sqlValuesApplications);

            // If user application data doesn't exist, return error
            if (rows1.length === 0) {
                return res.status(401).json({ message: "Invalid credentials", check: rows1, email: req.user.emails[0].value });
            }

            const querySelectSApplications = "SELECT * FROM users_applications WHERE users_credentials_id = ? AND deleted_at IS NULL";
            const queryValueApplications = [rows1[0].users_credentials_id];
            const [rows2] = await pool.query(querySelectSApplications, queryValueApplications);

            if (rows2.length === 0) {
                return res.status(401).json({ message: "Invalid credentials : rows2", check: rows2 });
            }

            const userAgent = req.headers["user-agent"];
            const xForwardedFor = req.headers['x-forwarded-for']?.split(',')[0] || // Client IP behind a proxy
                req.connection.remoteAddress ||  // Standard field
                req.socket.remoteAddress ||      // Newer versions of Node.js
                req.connection.socket?.remoteAddress || null;  // Compatibility fallback
            const realIp = req.headers["x-real-ip"] || req.ip;
            const addr = req.headers["remote_addr"];
            const currentDatetime = new Date();
            const Y = currentDatetime.getFullYear();
            const M = ("0" + (currentDatetime.getMonth() + 1)).slice(-2);
            const tableName = `log_login_${Y}_${M}`;
            const query = `SHOW TABLES LIKE '${tableName}'`;
            const [rowsCheckForNewMouth] = await pool.query(query);

            if (rowsCheckForNewMouth.length === 0) {
                const createTableQuery = `
            CREATE TABLE \`${tableName}\` (
            id INT(6) UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            userAgent VARCHAR(255) NOT NULL,
            xForwardedFor VARCHAR(255) NULL,
            realIp VARCHAR(255) NOT NULL,
            user_id INT(11) NOT NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL
            )
            `;
                await pool.query(createTableQuery);
                // console.log(`Table \`${tableName}\` created successfully`);
            } else {
                // console.log(`Table \`${tableName}\` already exists`);
            }

            const email1 = req.user.emails[0].value;
            req.session.user = email1;
            req.session.login_id = rows1[0].users_credentials_id;
            req.session.profile_id = rows2[0].users_applications_id;
            req.session.login_channel = "gmail"

            let xForwardedForReserve = "undefined";
            const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,xForwardedFor,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?)`;
            //const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,user_id,created_at,updated_at) VALUES (?,?,?,?,?)`;
            const LogLoginValues = [
                userAgent,
                realIp,
                xForwardedFor || xForwardedForReserve,
                rows1[0].users_credentials_id,
                currentDatetime,
                currentDatetime,
            ];
            // ดำเนินการ query หลังจากส่ง response แล้ว
            await pool.query(queryInsert, LogLoginValues);

            // Save session_id into the database
            const session_id = req.sessionID;
            const user_id = req.session.login_id;
            const insertCredentialsQuery =
                "UPDATE users_credentials SET session_id = ?, updated_at = now() WHERE users_credentials_id = ?";
            const credentialsValues = [session_id, user_id];
            await pool.query(insertCredentialsQuery, credentialsValues);

                     //remember me 
            const currentDate = new Date();
            if (rememberMe === "true") {
                const time = 7 * 24 * 60 * 60 * 1000; // 7 days
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig  : undefined,
                    maxAge: time,
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            } else {
                const time = 1 * 24 * 60 * 60 * 1000;
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig  : undefined,
                    maxAge: time,  // Max age in milliseconds (1 day)
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            }

            // Redirect to the main application page
            res.send(`
                <script>
                  window.opener.postMessage('login-success', '*');
                  window.close();
                </script>
            `);
        } catch (error) {
            console.error("Error in Google callback:", error);
            const encodedUser = encodeURIComponent(JSON.stringify(req.user || {}));
            res.status(500).redirect(`${process.env.Host_web_origin}/login/ERROR_LOGIN_GMAIL_500?error=${encodeURIComponent(error.message)}&user=${encodedUser}`);
        }
    },
    facebookLoginWindow: async (req, res) => {
        try {
            // Check if user is authenticated via Facebook OAuth
            if (!req.user) {
                return res.status(400).redirect(`${process.env.Host_web_origin}/login/LoginFailure`);
            }

            const state = JSON.parse(req.query.state || '{}');
            const nextUrl = state.next || '/';
            const rememberMe = state.rememberMe;

            // // Retrieve user application data from users_applications table
            const sqlSelectApplications = "SELECT * FROM users_credentials WHERE facebook_id = ? AND deleted_at IS NULL";
            const sqlValuesApplications = [req.user.id];
            const [rows1] = await pool.query(sqlSelectApplications, sqlValuesApplications);

            // If user application data doesn't exist, return error
            if (rows1.length === 0) {
                return res.status(400).redirect(`${process.env.Host_web_origin}/login/LoginFailure`);
            }

            const querySelectSApplications = "SELECT * FROM users_applications WHERE users_credentials_id = ? AND deleted_at IS NULL";
            const queryValueApplications = [rows1[0].users_credentials_id];
            const [rows2] = await pool.query(querySelectSApplications, queryValueApplications);

            if (rows2.length === 0) {
                return res.status(401).json({ message: "Invalid credentials : rows2", check: rows2 });
            }

            const userAgent = req.headers["user-agent"];
            const xForwardedFor = req.headers['x-forwarded-for']?.split(',')[0] || // Client IP behind a proxy
                req.connection.remoteAddress ||  // Standard field
                req.socket.remoteAddress ||      // Newer versions of Node.js
                req.connection.socket?.remoteAddress || null;  // Compatibility fallback
            const realIp = req.headers["x-real-ip"] || req.ip;
            const addr = req.headers["remote_addr"];
            const currentDatetime = new Date();
            const Y = currentDatetime.getFullYear();
            const M = ("0" + (currentDatetime.getMonth() + 1)).slice(-2);
            const tableName = `log_login_${Y}_${M}`;
            const query = `SHOW TABLES LIKE '${tableName}'`;
            const [rowsCheckForNewMouth] = await pool.query(query);

            if (rowsCheckForNewMouth.length === 0) {
                const createTableQuery = `
               CREATE TABLE \`${tableName}\` (
               id INT(6) UNSIGNED AUTO_INCREMENT PRIMARY KEY,
               userAgent VARCHAR(255) NOT NULL,
               xForwardedFor VARCHAR(255) NULL,
               realIp VARCHAR(255) NOT NULL,
               user_id INT(11) NOT NULL,
               created_at DATETIME NOT NULL,
               updated_at DATETIME NOT NULL
               )
               `;
                await pool.query(createTableQuery);
                // console.log(`Table \`${tableName}\` created successfully`);
            } else {
                // console.log(`Table \`${tableName}\` already exists`);
            }

            let xForwardedForReserve = "undefined";
            const email1 = req.user.emails[0].value;
            req.session.user = email1;
            req.session.login_id = rows1[0].users_credentials_id;
            req.session.profile_id = rows2[0].users_applications_id;
            req.session.login_channel = "facebook";

            const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,xForwardedFor,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?)`;
            //const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,user_id,created_at,updated_at) VALUES (?,?,?,?,?)`;
            const LogLoginValues = [
                userAgent,
                realIp,
                xForwardedFor || xForwardedForReserve,
                rows1[0].users_credentials_id,
                currentDatetime,
                currentDatetime,
            ];

            await pool.query(queryInsert, LogLoginValues);

            // Save session_id into the database
            const session_id = req.sessionID;
            const user_id = req.session.login_id;
            const insertCredentialsQuery =
                "UPDATE users_credentials SET session_id = ?, updated_at = now() WHERE users_credentials_id = ?";
            const credentialsValues = [session_id, user_id];
            await pool.query(insertCredentialsQuery, credentialsValues);

                                //remember me 
            const currentDate = new Date();
            if (rememberMe === "true") {
                const time = 7 * 24 * 60 * 60 * 1000; // 7 days
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig  : undefined,
                    maxAge: time,
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            } else {
                const time = 1 * 24 * 60 * 60 * 1000;
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig  : undefined,
                    maxAge: time,  // Max age in milliseconds (1 day)
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            }

            res.send(`
                <script>
                  window.opener.postMessage('login-success', '*');
                  window.close();
                </script>
                `);
        }
        catch (error) {
            res.status(500).redirect(`${process.env.Host_web_origin}/login/ERROR_LOGIN_FACEBOOK_500`);
        }

    },
    appleLogin: async (req, res) => {
        try {
            
            if (!req.user) {
                return res.redirect(`${process.env.Host_web_origin}/login`);
            }

            const idToken = req.user;
            const decodedToken = jwt.decode(idToken);
            const user_id_apple = decodedToken.sub;
            const user_email_apple = decodedToken.email;

            const state = JSON.parse(req.query.state || '{}');
            const nextUrl = state.next || '/';
            const rememberMe = state.rememberMe;


            // // Retrieve user application data from users_applications table
            const sqlSelectApplications = "SELECT * FROM users_credentials WHERE apple_id = ? AND deleted_at IS NULL";
            const sqlValuesApplications = [user_id_apple];
            const [rows1] = await pool.query(sqlSelectApplications, sqlValuesApplications);

            // If user application data doesn't exist, return error
            if (rows1.length === 0) {
                return res.status(401).json({ message: "Invalid credentials", check: rows1, email: user_email_apple });
            }

            const querySelectSApplications = "SELECT * FROM users_applications WHERE users_credentials_id = ? AND deleted_at IS NULL";
            const queryValueApplications = [rows1[0].users_credentials_id];
            const [rows2] = await pool.query(querySelectSApplications, queryValueApplications);

            if (rows2.length === 0) {
                return res.status(401).json({ message: "Invalid credentials : rows2", check: rows2 });
            }

            const userAgent = req.headers["user-agent"];
            const xForwardedFor = req.headers['x-forwarded-for']?.split(',')[0] || // Client IP behind a proxy
                req.connection.remoteAddress ||  // Standard field
                req.socket.remoteAddress ||      // Newer versions of Node.js
                req.connection.socket?.remoteAddress || null;  // Compatibility fallback
            const realIp = req.headers["x-real-ip"] || req.ip;
            const addr = req.headers["remote_addr"];
            const currentDatetime = new Date();
            const Y = currentDatetime.getFullYear();
            const M = ("0" + (currentDatetime.getMonth() + 1)).slice(-2);
            const tableName = `log_login_${Y}_${M}`;
            const query = `SHOW TABLES LIKE '${tableName}'`;
            const [rowsCheckForNewMouth] = await pool.query(query);

            if (rowsCheckForNewMouth.length === 0) {
                const createTableQuery = `
        CREATE TABLE \`${tableName}\` (
        id INT(6) UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        userAgent VARCHAR(255) NOT NULL,
        xForwardedFor VARCHAR(255) NULL,
        realIp VARCHAR(255) NOT NULL,
        user_id INT(11) NOT NULL,
        created_at DATETIME NOT NULL,
        updated_at DATETIME NOT NULL
        )
        `;
                await pool.query(createTableQuery);
                // console.log(`Table \`${tableName}\` created successfully`);
            } else {
                // console.log(`Table \`${tableName}\` already exists`);
            }

            const email1 = user_email_apple;
            req.session.user = email1;
            req.session.login_id = rows1[0].users_credentials_id;
            req.session.profile_id = rows2[0].users_applications_id;
            req.session.login_channel = "apple"

            let xForwardedForReserve = "undefined";
            const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,xForwardedFor,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?)`;
            //const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,user_id,created_at,updated_at) VALUES (?,?,?,?,?)`;
            const LogLoginValues = [
                userAgent,
                realIp,
                xForwardedFor || xForwardedForReserve,
                rows1[0].users_credentials_id,
                currentDatetime,
                currentDatetime,
            ];
            // ดำเนินการ query หลังจากส่ง response แล้ว
            await pool.query(queryInsert, LogLoginValues);

            // Save session_id into the database
            const session_id = req.sessionID;
            const user_id = req.session.login_id;
            const insertCredentialsQuery =
                "UPDATE users_credentials SET session_id = ?, updated_at = now() WHERE users_credentials_id = ?";
            const credentialsValues = [session_id, user_id];
            await pool.query(insertCredentialsQuery, credentialsValues);

            //remember me 
            const currentDate = new Date();
            if (rememberMe === "true") {
                const time = 7 * 24 * 60 * 60 * 1000; // 7 days
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig  : undefined,
                    maxAge: time,
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            } else {
                const time = 1 * 24 * 60 * 60 * 1000;
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig  : undefined,
                    maxAge: time,  // Max age in milliseconds (1 day)
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            }

            // Redirect to the main application page
            res.status(200).redirect(nextUrl);
        } catch (error) {
            console.error("Error in Apple callback:", error);
            const encodedUser = encodeURIComponent(JSON.stringify(req.user || {}));
            res.status(500).redirect(`${process.env.Host_web_origin}/login/ERROR_LOGIN_APPLEL_500?error=${encodeURIComponent(error.message)}&user=${encodedUser}`);
        }
    },
    appleSync: async (req, res) => {

        if (!req.user) {
            return res.redirect(`${process.env.Host_web_origin}/login`);
        }

        const idToken = req.user;
        const decodedToken = jwt.decode(idToken);
        const user_id_apple = decodedToken.sub;
        const user_email_apple = decodedToken.email;

        if (!req.user) {
            return res.status(500).json("Unauthorized");
        }

        const sqlselect = "SELECT * FROM users_credentials WHERE apple_id = ?";
        const sqlselectUsersApplications = "SELECT * FROM users_applications WHERE apple_email = ?";
        const gmailvalueUsersApplications = [user_email_apple];
        const [rows1] = await pool.query(sqlselect, [user_id_apple]);
        const [rows2] = await pool.query(sqlselectUsersApplications, gmailvalueUsersApplications);

        if (rows1[0] || rows2[0]) {
            return res.status(400).redirect(`${process.env.Host_web_origin}/profile/Authentication/SyncFailure/${user_email_apple}`);
        }

        req.sessionStore.get(req.sessionID, async (err, sessionData) => {

            if (err) {
                return res.status(500).json("Internal server error");
            }

            if (!sessionData) {
                return res.status(404).json("Session not found , you have not logged in yet");
            }

            try {

                const profile_id = sessionData.profile_id;

                // Check if profile_id exists in users_applications
                const selectQuery = `SELECT * FROM users_applications WHERE users_applications_id  = ?`;
                const [rows1] = await pool.query(selectQuery, [profile_id]);

                if (rows1.length > 0) {
                    const currentDate = new Date();
                    const credentialsUpdateQuery = `UPDATE users_credentials SET apple_id = ?, updated_at = ? WHERE users_credentials_id = ?`;
                    const credentialsValueQuery = [user_id_apple, currentDate, rows1[0].users_credentials_id];
                    const [credentialsResult] = await pool.query(credentialsUpdateQuery, credentialsValueQuery);

                    const applicationsUpdateQuery = `UPDATE users_applications SET apple_email = ?, updated_at = ? WHERE users_credentials_id = ?`;
                    const applicationsValueQuery = [user_email_apple, currentDate, rows1[0].users_credentials_id];
                    const [applicationsResult] = await pool.query(applicationsUpdateQuery, applicationsValueQuery);

                    if (applicationsResult.affectedRows > 0 && credentialsResult.affectedRows > 0) {
                        // res.status(200).redirect(`${process.env.Host_web_origin}/profile/Authentication`);
                        res.status(200).redirect(`${process.env.Host_web_origin}/profile/Authentication`);
                    } else {
                        // return res.status(500).redirect(`${process.env.Host_web_origin}/profile/Authentication/server-error`);
                        return res.status(500).json('Internal server error , please try again')
                    }
                } else {
                    // return res.status(404).redirect(`${process.env.Host_web_origin}/profile/Authentication/not-found-account`);
                    return res.status(404).json("Not found the account");
                }

            } catch (error) {
                // return res.status(500).redirect(`${process.env.Host_web_origin}/profile/Authentication/server-error`);
                return res.status(500).json("Internal server error , please try again")
            }

        });

    },
    appleLoginWindow: async (req, res) => {
        try {
            if (!req.user) {
                return res.redirect(`${process.env.Host_web_origin}/login/window`);
            }

            const idToken = req.user;
            const decodedToken = jwt.decode(idToken);
            const user_id_apple = decodedToken.sub;
            const user_email_apple = decodedToken.email;

            // Check if user is authenticated via Google OAuth
            if (!req.user) {
                return res.status(400).redirect(`${process.env.Host_web_origin}/login/window/LoginFailure`);
            }

            const state = JSON.parse(req.query.state || '{}');
            const rememberMe = state.rememberMe;

            // // Retrieve user application data from users_applications table
            const sqlSelectApplications = "SELECT * FROM users_credentials WHERE apple_id = ? AND deleted_at IS NULL";
            const sqlValuesApplications = [user_id_apple];
            const [rows1] = await pool.query(sqlSelectApplications, sqlValuesApplications);

            // If user application data doesn't exist, return error
            if (rows1.length === 0) {
                return res.status(401).json({ message: "Invalid credentials", check: rows1, email: user_email_apple });
            }

            const querySelectSApplications = "SELECT * FROM users_applications WHERE users_credentials_id = ? AND deleted_at IS NULL";
            const queryValueApplications = [rows1[0].users_credentials_id];
            const [rows2] = await pool.query(querySelectSApplications, queryValueApplications);

            if (rows2.length === 0) {
                return res.status(401).json({ message: "Invalid credentials : rows2", check: rows2 });
            }

            const userAgent = req.headers["user-agent"];
            const xForwardedFor = req.headers['x-forwarded-for']?.split(',')[0] || // Client IP behind a proxy
                req.connection.remoteAddress ||  // Standard field
                req.socket.remoteAddress ||      // Newer versions of Node.js
                req.connection.socket?.remoteAddress || null;  // Compatibility fallback
            const realIp = req.headers["x-real-ip"] || req.ip;
            const addr = req.headers["remote_addr"];
            const currentDatetime = new Date();
            const Y = currentDatetime.getFullYear();
            const M = ("0" + (currentDatetime.getMonth() + 1)).slice(-2);
            const tableName = `log_login_${Y}_${M}`;
            const query = `SHOW TABLES LIKE '${tableName}'`;
            const [rowsCheckForNewMouth] = await pool.query(query);

            if (rowsCheckForNewMouth.length === 0) {
                const createTableQuery = `
            CREATE TABLE \`${tableName}\` (
            id INT(6) UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            userAgent VARCHAR(255) NOT NULL,
            xForwardedFor VARCHAR(255) NULL,
            realIp VARCHAR(255) NOT NULL,
            user_id INT(11) NOT NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL
            )
            `;
                await pool.query(createTableQuery);
                // console.log(`Table \`${tableName}\` created successfully`);
            } else {
                // console.log(`Table \`${tableName}\` already exists`);
            }

            const email1 = user_email_apple;
            req.session.user = email1;
            req.session.login_id = rows1[0].users_credentials_id;
            req.session.profile_id = rows2[0].users_applications_id;
            req.session.login_channel = "apple"

            let xForwardedForReserve = "undefined";
            const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,xForwardedFor,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?)`;
            //const queryInsert = `INSERT INTO ${tableName} (userAgent,realIp,user_id,created_at,updated_at) VALUES (?,?,?,?,?)`;
            const LogLoginValues = [
                userAgent,
                realIp,
                xForwardedFor || xForwardedForReserve,
                rows1[0].users_credentials_id,
                currentDatetime,
                currentDatetime,
            ];
            // ดำเนินการ query หลังจากส่ง response แล้ว
            await pool.query(queryInsert, LogLoginValues);

            // Save session_id into the database
            const session_id = req.sessionID;
            const user_id = req.session.login_id;
            const insertCredentialsQuery =
                "UPDATE users_credentials SET session_id = ?, updated_at = now() WHERE users_credentials_id = ?";
            const credentialsValues = [session_id, user_id];
            await pool.query(insertCredentialsQuery, credentialsValues);

            //remember me 
            const currentDate = new Date();
            if (rememberMe === "true") {
                const time = 7 * 24 * 60 * 60 * 1000; // 7 days
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig : undefined,
                    maxAge: time,
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            } else {
                const time = 1 * 24 * 60 * 60 * 1000;
                res.cookie("expire.at", new Date(currentDate.getTime() + time), {
                    domain: isProduction ? process.env.DomainConfig  : undefined,
                    maxAge: time,  // Max age in milliseconds (1 day)
                    httpOnly: false,
                    secure: false,
                });

                req.session.cookie.maxAge = time;
            }

            res.send(`
                <script>
                  window.opener.postMessage('login-success', '*');
                  window.close();
                </script>
            `);

        } catch (error) {
            console.error("Error in Apple callback:", error);
            const encodedUser = encodeURIComponent(JSON.stringify(req.user || {}));
            res.status(500).redirect(`${process.env.Host_web_origin}/login/window/ERROR_LOGIN_APPLEL_500?error=${encodeURIComponent(error.message)}&user=${encodedUser}`);
        }
    },
}

module.exports = passportcallbackController;