const mysql = require("mysql2/promise");
const dotenv = require("dotenv");
dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
 
});

// Ensure queries run smoothly on MySQL 5.7+ / 8.0+ by removing ONLY_FULL_GROUP_BY for all pool connections
pool.on("connection", (connection) => {
  connection.query(
    "SET SESSION sql_mode=(SELECT REPLACE(@@sql_mode, 'ONLY_FULL_GROUP_BY', ''))",
    (err) => {
      if (err) {
        console.warn("Notice: Could not modify session sql_mode:", err.message);
      }
    }
  );
});

async function checkConnection() {
  try {
    const connection = await pool.getConnection();
    console.log("Connected to MySQL database");
    connection.release();
  } catch (err) {
    console.error("Database connection failed:", err.stack);
  }
}

checkConnection();

module.exports = pool;