const bcrypt = require("bcrypt");
const pool = require("./config/db");

const insertUser = async () => {
  try {
    const name = "Admin"; // Replace with desired name
    const email = "admin@example.com"; // Replace with desired email
    const plainPassword = "Password123@"; // Replace with desired password
    const hashedPassword = await bcrypt.hash(plainPassword, 10);
    const role = "admin"; // Replace if you have different roles
    const status = 1; // 1 for active, 0 for inactive

    await pool.query(
      "INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)",
      [name, email, hashedPassword, role, status]
    );

    console.log("User inserted successfully");
  } catch (error) {
    console.error("Error inserting user:", error);
  }
};

insertUser();

