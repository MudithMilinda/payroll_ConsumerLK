const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { format } = require("date-fns");
const { fetchSriLankaHolidays } = require("../services/sriLankaHolidays");

router.get("/sri-lanka/:year", async (req, res) => {
  const year = Number(req.params.year);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return res.status(400).json({ error: "Invalid year" });
  try { res.json(await fetchSriLankaHolidays(year)); }
  catch (error) { res.status(502).json({ error: "Sri Lanka holiday data is unavailable for this year." }); }
});

// GET all holiday types
router.get("/holiday-types", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, name FROM holiday_types ORDER BY name ASC"
    );
    res.json(rows);
  } catch (err) {
    console.error("GET holiday types error:", err);
    res.status(500).json({ error: "Failed to fetch holiday types" });
  }
});

// GET all public holidays
router.get("/", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT 
        ph.id,
        ph.name,
        ph.date,
        ph.holiday_type_id,
        ht.name AS holiday_type_name,
        ph.created_at,
        ph.updated_at
      FROM public_holidays ph
      LEFT JOIN holiday_types ht ON ph.holiday_type_id = ht.id
      ORDER BY ph.date ASC, ph.id DESC
    `);

    const formatted = rows.map((h) => ({
      ...h,
      date: format(new Date(h.date), "yyyy-MM-dd"),
    }));

    res.json(formatted);
  } catch (err) {
    console.error("GET holidays error:", err);
    res.status(500).json({ error: "Failed to fetch holidays" });
  }
});

// POST add holiday
router.post("/", async (req, res) => {
  const { date, name, holiday_type_id } = req.body;

  if (!date || !name || !holiday_type_id) {
    return res.status(400).json({
      error: "Date, name, and holiday type are required",
    });
  }

  try {
    const [[holidayType]] = await pool.query(
      "SELECT id, name FROM holiday_types WHERE id = ?",
      [holiday_type_id]
    );

    if (!holidayType) {
      return res.status(400).json({ error: "Invalid holiday type selected" });
    }

    const [result] = await pool.query(
      `
      INSERT INTO public_holidays (date, name, holiday_type_id)
      VALUES (?, ?, ?)
      `,
      [date, name, holiday_type_id]
    );

    const [[newHoliday]] = await pool.query(
      `
      SELECT 
        ph.id,
        ph.name,
        ph.date,
        ph.holiday_type_id,
        ht.name AS holiday_type_name,
        ph.created_at,
        ph.updated_at
      FROM public_holidays ph
      LEFT JOIN holiday_types ht ON ph.holiday_type_id = ht.id
      WHERE ph.id = ?
      `,
      [result.insertId]
    );

    res.status(201).json({
      message: "Holiday added successfully",
      holiday: {
        ...newHoliday,
        date: format(new Date(newHoliday.date), "yyyy-MM-dd"),
      },
    });
  } catch (err) {
    console.error("POST holiday error:", err);
    res.status(500).json({ error: "Failed to add holiday" });
  }
});

// PUT update holiday
router.put("/:id", async (req, res) => {
  const { name, date, holiday_type_id } = req.body;
  const holidayId = req.params.id;

  if (!date || !name || !holiday_type_id) {
    return res.status(400).json({
      error: "Date, name, and holiday type are required",
    });
  }

  try {
    const [[holidayType]] = await pool.query(
      "SELECT id, name FROM holiday_types WHERE id = ?",
      [holiday_type_id]
    );

    if (!holidayType) {
      return res.status(400).json({ error: "Invalid holiday type selected" });
    }

    const [result] = await pool.query(
      `
      UPDATE public_holidays
      SET name = ?, date = ?, holiday_type_id = ?
      WHERE id = ?
      `,
      [name, date, holiday_type_id, holidayId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Holiday not found" });
    }

    const [[updatedHoliday]] = await pool.query(
      `
      SELECT 
        ph.id,
        ph.name,
        ph.date,
        ph.holiday_type_id,
        ht.name AS holiday_type_name,
        ph.created_at,
        ph.updated_at
      FROM public_holidays ph
      LEFT JOIN holiday_types ht ON ph.holiday_type_id = ht.id
      WHERE ph.id = ?
      `,
      [holidayId]
    );

    res.json({
      message: "Holiday updated successfully",
      holiday: {
        ...updatedHoliday,
        date: format(new Date(updatedHoliday.date), "yyyy-MM-dd"),
      },
    });
  } catch (err) {
    console.error("PUT holiday error:", err);
    res.status(500).json({ error: "Failed to update holiday" });
  }
});

// DELETE holiday
router.delete("/:id", async (req, res) => {
  try {
    const [result] = await pool.query(
      "DELETE FROM public_holidays WHERE id = ?",
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Holiday not found" });
    }

    res.json({ message: "Holiday deleted successfully" });
  } catch (err) {
    console.error("DELETE holiday error:", err);
    res.status(500).json({ error: "Failed to delete holiday" });
  }
});

module.exports = router;
