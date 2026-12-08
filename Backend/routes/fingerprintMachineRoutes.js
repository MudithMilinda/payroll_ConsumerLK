const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const authMiddleware = require("../middleware/authMiddleware");

// GET all machines
router.get('/', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM fingerprint_machines ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch machines' });
  }
});

// POST new machine
router.post('/', authMiddleware, async (req, res) => {
  const { ip_address, username, password, status } = req.body;
  if (!ip_address || !username || !password) {
    return res.status(400).json({ error: 'IP address, username, and password are required' });
  }
  try {
    const [result] = await pool.query(
      'INSERT INTO fingerprint_machines (ip_address, username, password, status) VALUES (?, ?, ?, ?)',
      [ip_address, username, password, status || 'active']
    );
    res.status(201).json({ id: result.insertId, ip_address, username, status });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create machine' });
  }
});

// PUT update machine
router.put('/:id', authMiddleware, async (req, res) => {
  const { ip_address, username, password, status } = req.body;
  const { id } = req.params;
  try {
    await pool.query(
      'UPDATE fingerprint_machines SET ip_address = ?, username = ?, password = ?, status = ? WHERE id = ?',
      [ip_address, username, password, status, id]
    );
    res.json({ message: 'Machine updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update machine' });
  }
});

// DELETE machine
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    await pool.query('DELETE FROM fingerprint_machines WHERE id = ?', [req.params.id]);
    res.json({ message: 'Machine deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete machine' });
  }
});

module.exports = router;
