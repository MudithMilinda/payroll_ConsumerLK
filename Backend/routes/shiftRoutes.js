const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const authMiddleware = require("../middleware/authMiddleware");

const SHIFT_COLORS = [
    "#2563EB", "#7C3AED", "#DB2777", "#DC2626", "#EA580C", "#CA8A04",
    "#16A34A", "#0891B2", "#4F46E5", "#9333EA", "#C2410C", "#0F766E",
];

router.get('/', authMiddleware, async (req, res) => {
    try {
        const [rows] = await pool.query("SELECT * FROM shifts ORDER BY created_at DESC");
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/', authMiddleware, async (req, res) => {
    const { name, shift_code, start_time, end_time, saturday_start_time, saturday_end_time, sunday_start_time, sunday_end_time, assign_to_all_employees } = req.body;
    const shiftCode = String(shift_code || "").trim().toUpperCase();
    const shiftColor = SHIFT_COLORS[Math.floor(Math.random() * SHIFT_COLORS.length)];
    const assignToAllEmployees = assign_to_all_employees === true || assign_to_all_employees === 1 || assign_to_all_employees === "1";
    let connection;
    try {
        if (!name || !shiftCode || !start_time || !end_time) {
            return res.status(400).json({ error: "Shift code, name, start time and end time are required" });
        }
        if (Boolean(saturday_start_time) !== Boolean(saturday_end_time) || Boolean(sunday_start_time) !== Boolean(sunday_end_time)) {
            return res.status(400).json({ error: "Weekend workdays require both a start and end time" });
        }
        connection = await pool.getConnection();
        await connection.beginTransaction();

        // This bulk option is deliberately limited to the very first shift.
        // The server checks again so it cannot be bypassed from the client.
        const [existingShifts] = await connection.query("SELECT COUNT(*) AS total FROM shifts FOR UPDATE");
        if (assignToAllEmployees && Number(existingShifts[0]?.total || 0) > 0) {
            await connection.rollback();
            return res.status(400).json({ error: "All-employee assignment is available only for the first shift" });
        }

        const [result] = await connection.query(
            "INSERT INTO shifts (name, shift_code, shift_color, start_time, end_time, saturday_start_time, saturday_end_time, sunday_start_time, sunday_end_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [name, shiftCode, shiftColor, start_time, end_time, saturday_start_time || null, saturday_end_time || null, sunday_start_time || null, sunday_end_time || null]
        );

        let assignedEmployees = 0;
        if (assignToAllEmployees) {
            const [assignmentResult] = await connection.query(
                `INSERT INTO employee_schedules (employee_id, shift_id, start_date, end_date, is_active, shift_sequence)
                 SELECT id, ?, dateJoined, NULL, 1, 1
                 FROM employees
                 WHERE status = 'active' AND dateJoined IS NOT NULL`,
                [result.insertId]
            );
            assignedEmployees = assignmentResult.affectedRows || 0;
        }

        await connection.commit();
        res.status(201).json({
            id: result.insertId,
            message: "Shift created successfully",
            assignedEmployees,
        });
    } catch (error) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

router.put('/:id', authMiddleware, async (req, res) => {
    const { id } = req.params;
    const { name, shift_code, start_time, end_time, saturday_start_time, saturday_end_time, sunday_start_time, sunday_end_time } = req.body;
    const shiftCode = String(shift_code || "").trim().toUpperCase();
    try {
        if (!name || !shiftCode || !start_time || !end_time) {
            return res.status(400).json({ error: "Shift code, name, start time and end time are required" });
        }
        if (Boolean(saturday_start_time) !== Boolean(saturday_end_time) || Boolean(sunday_start_time) !== Boolean(sunday_end_time)) {
            return res.status(400).json({ error: "Weekend workdays require both a start and end time" });
        }
        await pool.query(
            "UPDATE shifts SET name = ?, shift_code = ?, start_time = ?, end_time = ?, saturday_start_time = ?, saturday_end_time = ?, sunday_start_time = ?, sunday_end_time = ? WHERE id = ?",
            [name, shiftCode, start_time, end_time, saturday_start_time || null, saturday_end_time || null, sunday_start_time || null, sunday_end_time || null, id]
        );
        res.json({ message: "Shift updated successfully" });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.delete('/:id', authMiddleware, async (req, res) => {
    const { id } = req.params;
    try {
        await pool.query("DELETE FROM shifts WHERE id = ?", [id]);
        res.json({ message: "Shift deleted successfully" });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
