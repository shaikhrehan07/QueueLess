require("dotenv").config();

const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const MySQLStore = require("express-mysql-session")(session);

const {
    generateCsrfToken,
    verifyCsrfToken
} = require("./middleware/csrfProtection");

const app = express();
const port = process.env.PORT || 3000;

const db = require("./config/db");
const dbConfig = require("./config/dbConfig");

const isProduction = process.env.NODE_ENV === "production";


// =========================================
// MYSQL SESSION STORE
// =========================================
// =========================================
// MYSQL SESSION STORE
// =========================================

const sessionStore = new MySQLStore({

    ...dbConfig,

    createDatabaseTable: true,

    clearExpired: true,

    checkExpirationInterval: 15 * 60 * 1000,

    expiration: 24 * 60 * 60 * 1000,

    schema: {

        tableName: "sessions",

        columnNames: {

            session_id: "session_id",

            expires: "expires",

            data: "data"

        }

    }

});


// =========================================
// SECURITY HEADERS
// =========================================

app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                scriptSrcAttr: ["'none'"],
                styleSrc: ["'self'"],
                styleSrcAttr: ["'none'"],
                imgSrc: ["'self'", "data:"],
                fontSrc: ["'self'"],
                connectSrc: ["'self'"],
                objectSrc: ["'none'"],
                frameSrc: ["'none'"],
                frameAncestors: ["'none'"],
                formAction: ["'self'"],
                baseUri: ["'self'"],
                upgradeInsecureRequests: isProduction ? [] : null
            }
        },

        strictTransportSecurity: isProduction ? undefined : false
    })
);

// =========================================
// BASIC CONFIGURATION
// =========================================

app.set("view engine", "ejs");

app.use(express.static("public"));

app.use(express.urlencoded({ extended: true }));

app.use(express.json());


// =========================================
// SESSION CONFIGURATION
// =========================================

app.use(session({

    name: "queueless.sid",

    secret: process.env.SESSION_SECRET,

    store: sessionStore,

    resave: false,

    saveUninitialized: false,

    cookie: {

        httpOnly: true,

        secure: isProduction,

        sameSite: "lax",

        maxAge: 24 * 60 * 60 * 1000

    }

}));


// =========================================
// CSRF TOKEN GENERATION
// =========================================

app.use(generateCsrfToken);


// =========================================
// CSRF VERIFICATION
// =========================================

app.use(verifyCsrfToken);


// =========================================
// MAKE SESSION DATA AVAILABLE IN EJS
// =========================================

app.use((req, res, next) => {

    res.locals.currentUser = req.session.userId

        ? {

            id: req.session.userId,

            name: req.session.name,

            email: req.session.email,

            role: req.session.role

        }

        : null;

    next();

});


// =========================================
// ROUTES
// =========================================

const userRoutes = require("./routes/userRoutes");

const adminRoutes = require("./routes/AdminRoutes");

app.use("/", userRoutes);

app.use("/admin", adminRoutes);


// =========================================
// START SERVER AFTER SESSION STORE IS READY
// =========================================

sessionStore.onReady()

    .then(() => {

        console.log("MySQL Session Store Connected Successfully");

        app.listen(port, () => {

            console.log(`Server started at port number ${port}`);

        });

    })

    .catch((err) => {

        console.error("Session Store Connection Failed:", err);

        process.exit(1);

    });