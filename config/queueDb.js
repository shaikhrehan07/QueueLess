const mysql = require("mysql2");
const dbConfig = require("./dbConfig");

const queueDb = mysql.createPool({

    ...dbConfig,

    waitForConnections: true,

    connectionLimit: 10,

    queueLimit: 0

});

module.exports = queueDb;