const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware"); 

router.get("/", authMiddleware, async (req, res) => {
  try {
    const [results] = await pool.query("SELECT * FROM allowance_options");
    res.json(results);
  } catch (err) {
    console.error("GET /allowance_options error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/", authMiddleware, async (req, res) => {
  const { name, include_in_ot, include_in_late, include_in_early_out, include_in_absent } = req.body;
  const userId = req.user.id;
  try {
    const [result] = await pool.query(
      `INSERT INTO allowance_options 
       (name, include_in_ot, include_in_late, include_in_early_out, include_in_absent, created_by, updated_by, created_at, updated_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        name, 
        include_in_ot ? 1 : 0, 
        include_in_late ? 1 : 0, 
        include_in_early_out ? 1 : 0, 
        include_in_absent ? 1 : 0, 
        userId, 
        userId
      ]
    );
    res.json({ 
      id: result.insertId, 
      name, 
      include_in_ot: include_in_ot ? 1 : 0,
      include_in_late: include_in_late ? 1 : 0,
      include_in_early_out: include_in_early_out ? 1 : 0,
      include_in_absent: include_in_absent ? 1 : 0,
      created_by: userId, 
      updated_by: userId 
    });
  } catch (err) {
    console.error("POST /allowance_options error:", err);
    res.status(500).json({ error: err.message });
  }
});


router.put("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { name, include_in_ot, include_in_late, include_in_early_out, include_in_absent } = req.body;
  const userId = req.user.id;
  try {
    await pool.query(
      `UPDATE allowance_options 
       SET name = ?, 
           include_in_ot = ?, 
           include_in_late = ?, 
           include_in_early_out = ?, 
           include_in_absent = ?, 
           updated_by = ?, 
           updated_at = NOW() 
       WHERE id = ?`,
      [
        name, 
        include_in_ot ? 1 : 0, 
        include_in_late ? 1 : 0, 
        include_in_early_out ? 1 : 0, 
        include_in_absent ? 1 : 0, 
        userId, 
        id
      ]
    );
    res.json({ 
      id, 
      name, 
      include_in_ot: include_in_ot ? 1 : 0,
      include_in_late: include_in_late ? 1 : 0,
      include_in_early_out: include_in_early_out ? 1 : 0,
      include_in_absent: include_in_absent ? 1 : 0,
      updated_by: userId
    });
  } catch (err) {
    console.error("PUT /allowance_options/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query("DELETE FROM allowance_options WHERE id = ?", [id]);
    res.json({ id });
  } catch (err) {
    console.error("DELETE /allowance_options/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;