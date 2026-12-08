const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require('../middleware/requirePermission');

// All custom field routes require authentication
router.use(authMiddleware);

// Get all custom fields
router.get('/', requirePermission('custom_fields.view'), async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM custom_fields ORDER BY tab_assignment, id');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching custom fields:', err);
    res.status(500).json({ error: 'Failed to fetch custom fields' });
  }
});

// Create a new custom field
router.post('/', requirePermission('custom_fields.create'), async (req, res) => {
  try {
    const { field_name, field_type, tab_assignment, options, is_required } = req.body;
    
    // Validate required fields
    if (!field_name || !field_type || !tab_assignment) {
      return res.status(400).json({ error: 'field_name, field_type, and tab_assignment are required' });
    }

    const optionsStr = options ? JSON.stringify(options) : null;
    const isRequiredInt = is_required ? 1 : 0;

    const [result] = await pool.query(
      'INSERT INTO custom_fields (field_name, field_type, tab_assignment, options, is_required) VALUES (?, ?, ?, ?, ?)',
      [field_name, field_type, tab_assignment, optionsStr, isRequiredInt]
    );

    res.status(201).json({ id: result.insertId, message: 'Custom field created successfully' });
  } catch (err) {
    console.error('Error creating custom field:', err);
    res.status(500).json({ error: 'Failed to create custom field' });
  }
});

// Update a custom field
router.put('/:id', requirePermission('custom_fields.edit'), async (req, res) => {
  try {
    const { id } = req.params;
    const { field_name, field_type, tab_assignment, options, is_required } = req.body;
    
    const optionsStr = options ? JSON.stringify(options) : null;
    const isRequiredInt = is_required ? 1 : 0;

    const [result] = await pool.query(
      'UPDATE custom_fields SET field_name = ?, field_type = ?, tab_assignment = ?, options = ?, is_required = ? WHERE id = ?',
      [field_name, field_type, tab_assignment, optionsStr, isRequiredInt, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Custom field not found' });
    }

    res.json({ message: 'Custom field updated successfully' });
  } catch (err) {
    console.error('Error updating custom field:', err);
    res.status(500).json({ error: 'Failed to update custom field' });
  }
});

// Delete a custom field
router.delete('/:id', requirePermission('custom_fields.delete'), async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await pool.query('DELETE FROM custom_fields WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Custom field not found' });
    }

    res.json({ message: 'Custom field deleted successfully' });
  } catch (err) {
    console.error('Error deleting custom field:', err);
    res.status(500).json({ error: 'Failed to delete custom field' });
  }
});

module.exports = router;
