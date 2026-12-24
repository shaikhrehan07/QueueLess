const { rateLimit } = require("express-rate-limit");


// CUSTOMER LOGIN LIMITER

const customerLoginLimiter = rateLimit({

    windowMs: 15 * 60 * 1000,

    limit: 5,

    standardHeaders: true,

    legacyHeaders: false,

    skipSuccessfulRequests: true,

    handler: (req, res) => {

        return res.status(429).render("customer-login", {

            error: "Too many login attempts. Please try again later."

        });

    }

});


// ADMIN LOGIN LIMITER

const adminLoginLimiter = rateLimit({

    windowMs: 15 * 60 * 1000,

    limit: 5,

    standardHeaders: true,

    legacyHeaders: false,

    skipSuccessfulRequests: true,

    handler: (req, res) => {

        return res.status(429).render("login", {

            error: "Too many login attempts. Please try again later."

        });

    }

});


module.exports = {

    customerLoginLimiter,

    adminLoginLimiter

};