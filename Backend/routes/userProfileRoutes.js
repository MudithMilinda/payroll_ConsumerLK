const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const multerS3 = require("multer-s3");
const s3 = require("../config/awsConfig");
const path = require("path");
const { getSignedUrlForKey } = require("../utils/s3Utils");

const auth = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "Unauthorized" });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(403).json({ message: "Invalid token" });
  }
};

const uploadToS3 = multer({
  storage: multerS3({
    s3,
    bucket: process.env.AWS_BUCKET_NAME,
    metadata: (req, file, cb) => cb(null, { fieldName: file.fieldname }),
    key: (req, file, cb) => {
      cb(
        null,
        `users/profile/${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`
      );
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png/;
    if (allowed.test(file.mimetype)) return cb(null, true);
    cb(new Error("Only JPG/PNG allowed"));
  },
});

router.get("/", auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, name, email, image FROM users WHERE id=?",
      [req.user.id]
    );
    if (!rows.length) return res.status(404).json({ message: "User not found" });

    const user = rows[0];

    if (user.image) {
      user.imageUrl = await getSignedUrlForKey(
        user.image.replace(
          `https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`,
          ""
        )
      );
    }

    res.json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch profile" });
  }
});

router.put("/image", auth, uploadToS3.single("image"), async (req, res) => {
  const { name, email } = req.body;

  if (!name || !email)
    return res.status(400).json({ message: "Name and email required" });

  try {
    const image = req.file?.location || null;

    let sql = "UPDATE users SET name=?, email=?";
    const params = [name, email];

    if (image) {
      sql += ", image=?";
      params.push(image);
    }

    sql += " WHERE id=?";
    params.push(req.user.id);

    await pool.query(sql, params);

    const [rows] = await pool.query(
      "SELECT id, name, email, image FROM users WHERE id=?",
      [req.user.id]
    );

    const user = rows[0];

    if (user.image) {
      user.imageUrl = await getSignedUrlForKey(
        user.image.replace(
          `https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`,
          ""
        )
      );
    }

    res.json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Profile update failed" });
  }
});
router.post("/change-password", auth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword)
    return res.status(400).json({ message: "Both passwords required" });

  try {
    const [user] = await pool.query("SELECT password FROM users WHERE id = ?", [req.user.id]);
    if (!user.length) return res.status(404).json({ message: "User not found" });

    const bcrypt = require("bcryptjs");
    const match = await bcrypt.compare(currentPassword, user[0].password);
    if (!match) return res.status(400).json({ message: "Current password incorrect" });

    const hashed = await bcrypt.hash(newPassword, 10);
    await pool.query("UPDATE users SET password=? WHERE id=?", [hashed, req.user.id]);

    res.json({ success: true, message: "Password changed successfully!" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
