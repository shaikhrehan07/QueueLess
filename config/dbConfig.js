const fs = require("fs");

const isProduction = process.env.NODE_ENV === "production";

let caCertificate;

if (isProduction) {
    if (!process.env.DB_SSL_CA_BASE64) {
        throw new Error("Production CA certificate is missing.");
    }

    caCertificate = Buffer.from(
        process.env.DB_SSL_CA_BASE64,
        "base64"
    ).toString("utf8");

} else {
    if (!process.env.DB_SSL_CA) {
        throw new Error("Local CA certificate path is missing.");
    }

    caCertificate = fs.readFileSync(process.env.DB_SSL_CA);
}

const dbConfig = {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,

    ssl: {
        ca: caCertificate,
        rejectUnauthorized: true,
        verifyIdentity: isProduction
    }
};

module.exports = dbConfig;