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
const queueDb = require("./config/queueDb");

const isProduction = process.env.NODE_ENV === "production";
if (isProduction) {
    app.set("trust proxy", 1);
}


// =========================================
// MYSQL SESSION STORE
// =========================================
// =========================================
// MYSQL SESSION STORE
// =========================================

const sessionStore = new MySQLStore(
    {
        createDatabaseTable: false,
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
    },
    queueDb.promise()
);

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

async function startServer() {
    try {
        // Verify database connectivity
        await queueDb.promise().query("SELECT 1");

        console.log("Database Connection Verified");

        // Verify sessions table accessibility
        await queueDb.promise().query(
            "SELECT 1 FROM sessions LIMIT 1"
        );

        // Wait for session store initialization
        await sessionStore.onReady();

        console.log("MySQL Session Store Ready");

        app.listen(port, "0.0.0.0", () => {
            console.log(`Server started at port number ${port}`);
        });

    } catch (err) {
        console.error("Server Startup Failed:", err.message);
        process.exit(1);
    }
}

startServer();