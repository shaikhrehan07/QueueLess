const fs = require("fs");

const isProduction = process.env.NODE_ENV === "production";

const dbConfig = {

    host: process.env.DB_HOST,

    port: Number(process.env.DB_PORT || 3306),

    user: process.env.DB_USER,

    password: process.env.DB_PASSWORD,

    database: process.env.DB_NAME,

    ssl: {

        ca: fs.readFileSync(process.env.DB_SSL_CA),

        rejectUnauthorized: true,

        verifyIdentity: isProduction

    }

};

module.exports = dbConfig;