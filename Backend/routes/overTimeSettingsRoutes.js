const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");

async function findConflictingSetting(departmentId, overtimeType, dayType, holidayTypeId = null, excludeId = null) {
  const params = [departmentId, overtimeType, dayType];
  let query = `
    SELECT id
    FROM overtime_settings
    WHERE department_id = ?
      AND overtime_type = ?
      AND day_type = ?
  `;

  if (dayType === "holiday") {
    query += " AND holiday_type_id <=> ?";
    params.push(holidayTypeId || null);
  }

  if (excludeId) {
    query += " AND id <> ?";
    params.push(excludeId);
  }

  query += " LIMIT 1";

  const [rows] = await pool.query(query, params);
  return rows[0] || null;
}
router.get("/", authMiddleware, requirePermission("overtime_setting", "view"), async (req, res) => {
  try {
    const [results] = await pool.query(`
      SELECT os.id, os.department_id AS departmentId, d.name AS departmentName, 
             os.overtime_type AS overtimeType, os.day_type as dayType, 
             os.holiday_type_id AS holidayTypeId, ht.name AS holidayTypeName,
             os.amount_per_hour AS amountPerHour,
             os.calculation_type AS calculationType, os.rate,
             os.created_by, cu.name AS created_by_name,
             os.updated_by, uu.name AS updated_by_name,
             os.created_at, os.updated_at
      FROM overtime_settings os
      LEFT JOIN departments d ON os.department_id = d.id
      LEFT JOIN holiday_types ht ON os.holiday_type_id = ht.id
      LEFT JOIN users cu ON os.created_by = cu.id
      LEFT JOIN users uu ON os.updated_by = uu.id
      ORDER BY os.created_at DESC
    `);
    res.json(results);
  } catch (err) {
    console.error("GET /overtime-settings error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/", authMiddleware, requirePermission("overtime_setting", "create"), async (req, res) => {
  const { departmentId, overtimeType, dayType, holidayTypeId, amountPerHour, calculationType, rate } = req.body;
  const userId = req.user.id;

  try {
    if (!departmentId || !overtimeType || (calculationType === 'fixed' && !amountPerHour) || (calculationType === 'rate' && !rate)) {
      return res.status(400).json({ error: "Department, overtime type, and (amount or rate) are required" });
    }
    
    if (dayType === 'holiday' && !holidayTypeId) {
      return res.status(400).json({ error: "Holiday type is required when Day Type is holiday" });
    }

    const setDayType = dayType || 'normal';
    const setHolidayTypeId = setDayType === 'holiday' ? holidayTypeId : null;

    const existingSetting = await findConflictingSetting(
      departmentId,
      overtimeType,
      setDayType,
      setHolidayTypeId
    );
    if (existingSetting) {
      return res.status(409).json({
        error: "An overtime setting already exists for this department, overtime type, and day type",
      });
    }

    const [result] = await pool.query(
      `INSERT INTO overtime_settings (department_id, overtime_type, day_type, holiday_type_id, amount_per_hour, calculation_type, rate, created_by, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [departmentId, overtimeType, setDayType, setHolidayTypeId, amountPerHour || 0, calculationType || 'fixed', rate || 0, userId, userId]
    );

    res.json({
      id: result.insertId,
      departmentId,
      overtimeType,
      dayType: setDayType,
      holidayTypeId: setHolidayTypeId,
      amountPerHour: amountPerHour || 0,
      calculationType: calculationType || 'fixed',
      rate: rate || 0,
      created_by: userId,
      updated_by: userId,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        error: "An overtime setting already exists for this department, overtime type, and day type",
      });
    }
    console.error("POST /overtime-settings error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", authMiddleware, requirePermission("overtime_setting", "edit"), async (req, res) => {
  const { id } = req.params;
  const { departmentId, overtimeType, dayType, holidayTypeId, amountPerHour, calculationType, rate } = req.body;
  const userId = req.user.id;

  try {
    if (!departmentId || !overtimeType || (calculationType === 'fixed' && !amountPerHour) || (calculationType === 'rate' && !rate)) {
      return res.status(400).json({ error: "Department, overtime type, and (amount or rate) are required" });
    }
    
    if (dayType === 'holiday' && !holidayTypeId) {
      return res.status(400).json({ error: "Holiday type is required when Day Type is holiday" });
    }

    const setDayType = dayType || 'normal';
    const setHolidayTypeId = setDayType === 'holiday' ? holidayTypeId : null;

    const existingSetting = await findConflictingSetting(
      departmentId,
      overtimeType,
      setDayType,
      setHolidayTypeId,
      id
    );
    if (existingSetting) {
      return res.status(409).json({
        error: "An overtime setting already exists for this department, overtime type, and day type",
      });
    }

    const [result] = await pool.query(
      `UPDATE overtime_settings
       SET department_id = ?, overtime_type = ?, day_type = ?, holiday_type_id = ?, amount_per_hour = ?, calculation_type = ?, rate = ?, updated_by = ?, updated_at = NOW()
       WHERE id = ?`,
      [departmentId, overtimeType, setDayType, setHolidayTypeId, amountPerHour || 0, calculationType || 'fixed', rate || 0, userId, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Overtime setting not found" });
    }

    res.json({
      id,
      departmentId,
      overtimeType,
      dayType: setDayType,
      holidayTypeId: setHolidayTypeId,
      amountPerHour: amountPerHour || 0,
      calculationType: calculationType || 'fixed',
      rate: rate || 0,
      updated_by: userId,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        error: "An overtime setting already exists for this department, overtime type, and day type",
      });
    }
    console.error("PUT /overtime-settings/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", authMiddleware, requirePermission("overtime_setting", "delete"), async (req, res) => {
  const { id } = req.params;
  try {
    const [result] = await pool.query("DELETE FROM overtime_settings WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Overtime setting not found" });
    }
    res.json({ id });
  } catch (err) {
    console.error("DELETE /overtime-settings/:id error:", err);
    if (err.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(400).json({
        error: "Cannot delete overtime setting: It is linked to existing records",
      });
    }
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
