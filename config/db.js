const mysql = require("mysql2");
const dbConfig = require("./dbConfig");

const db = mysql.createConnection(dbConfig);

db.connect((err) => {

    if (err) {
        console.error("Database connection failed:", err.message);
        return;
    }

    console.log("MySQL Connected Successfully");

});

module.exports = db;