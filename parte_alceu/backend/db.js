const mysql = require('mysql2');

const pool = mysql.createPool({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: 'senai', 
    database: 'lactea_sul',
    dateStrings: true
});

module.exports = pool.promise();
