const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');
const requirePermission = require('../middleware/requirePermission');
const { allowedBranchIds } = require('../utils/branchFeatureScope');

router.use(authMiddleware);

const promotionScope = (req, feature = 'employee_promotion', alias = 'e') => {
  const branchIds = allowedBranchIds(req, feature);
  if (branchIds === null) return { sql: '', params: [] };
  if (!branchIds.length) return { sql: ' AND 1 = 0', params: [] };
  return { sql: ` AND ${alias}.branchId IN (?)`, params: [branchIds] };
};

// The employee selector must use promotion access, not the broader Employee
// module's branch access.
router.get('/employees', requirePermission('employee_promotion.view'), async (req, res) => {
  try {
    const scope = promotionScope(req);
    const [rows] = await pool.query(
      `SELECT e.* FROM employees e WHERE 1 = 1${scope.sql} ORDER BY e.firstName, e.lastName`,
      scope.params,
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch promotion employees' });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// GET /api/employee-promotions
// Every promotion/history record across all employees,
// each row already carrying its "previous" branch/department/designation/
// salary (found via prev.end_date = this.effective_date) so the table can
// render previous -> new without extra lookups.
//
// Salary is sourced from `basic_salaries` (the authoritative salary
// history, also updated outside of promotions via /salaries/basicsalary)
// rather than employee_promotion.basic_salary, which only ever carries
// forward whatever value was set at the last promotion.
//
// The lookup is deliberately loose and NOT filtered by salary_type — a
// basic_salaries row represents whatever pay figure applies to that
// employee (flat monthly amount, daily rate, hourly rate, etc.), so the
// same resolution works for Monthly, Daily, Hourly, or any other type:
//   1. the latest basic_salaries row at or before the record's date
//   2. if none exists yet (e.g. salary history starts after this record,
//      or the record predates any entry), fall back to the EARLIEST
//      basic_salaries row on file for that employee
//   3. if the employee has no basic_salaries rows at all, fall back to
//      whatever employee_promotion.basic_salary was carrying
//
// `promotion_date` is shown to the user as the date the promotion takes/
// took effect — sourced from ep.effective_date (NOT ep.created_at, which
// is only the timestamp the row was entered into the system and can
// differ from the effective date on backdated/future-dated promotions).
// ─────────────────────────────────────────────────────────────────────────
router.get('/', requirePermission('employee_promotion.view'), async (req, res) => {
  try {
    // The report view intentionally inherits Employee branch access, while
    // the promotion-management page keeps its own employee_promotion scope.
    const scope = promotionScope(req, req.query.report === '1' ? 'employee' : 'employee_promotion');
    const [rows] = await pool.query(
      `SELECT
          ep.id,
          0 AS is_virtual,
          ep.employee_id,
          e.employeeId AS employee_code,
          CONCAT(e.title, ' ', e.firstName, ' ', e.lastName) AS employee_name,
          e.status AS employee_status,
          e.image,
          ep.branchId,        b.name   AS branch_name,
          ep.departmentId,    d.name   AS department_name,
          ep.designationId,   des.name AS designation_name,
          COALESCE(
            (SELECT bs.basic_salary
               FROM basic_salaries bs
              WHERE bs.employee_id = e.employeeId
                AND bs.effective_from <= ep.effective_date
              ORDER BY bs.effective_from DESC
              LIMIT 1),
            (SELECT bs.basic_salary
               FROM basic_salaries bs
              WHERE bs.employee_id = e.employeeId
              ORDER BY bs.effective_from ASC
              LIMIT 1),
            ep.basic_salary
          ) AS basic_salary,
          ep.effective_date,
          ep.end_date,
          ep.effective_date    AS promotion_date,
          ep.change_type,
          ep.reason,
          prev.id                AS previous_id,
          pb.name                 AS previous_branch,
          pd.name                 AS previous_department,
          pdes.name                AS previous_designation,
          COALESCE(
            (SELECT bs.basic_salary
               FROM basic_salaries bs
              WHERE bs.employee_id = e.employeeId
                AND bs.effective_from <= prev.effective_date
              ORDER BY bs.effective_from DESC
              LIMIT 1),
            (SELECT bs.basic_salary
               FROM basic_salaries bs
              WHERE bs.employee_id = e.employeeId
              ORDER BY bs.effective_from ASC
              LIMIT 1),
            prev.basic_salary
          ) AS previous_salary,
          DATEDIFF(COALESCE(ep.end_date, CURDATE()), ep.effective_date) AS durationDays
        FROM employee_promotion ep
        JOIN employees e ON e.id = ep.employee_id
        LEFT JOIN branches b ON ep.branchId = b.id
        LEFT JOIN departments d ON ep.departmentId = d.id
        LEFT JOIN designations des ON ep.designationId = des.id
        LEFT JOIN employee_promotion prev
          ON prev.id = (
            SELECT prev_match.id
              FROM employee_promotion prev_match
             WHERE prev_match.employee_id = ep.employee_id
               AND (
                 prev_match.effective_date < ep.effective_date
                 OR (
                   prev_match.effective_date = ep.effective_date
                   AND prev_match.id < ep.id
                 )
               )
             ORDER BY prev_match.effective_date DESC, prev_match.id DESC
             LIMIT 1
          )
        LEFT JOIN branches pb ON prev.branchId = pb.id
        LEFT JOIN departments pd ON prev.departmentId = pd.id
        LEFT JOIN designations pdes ON prev.designationId = pdes.id
        WHERE 1 = 1${scope.sql}
        UNION ALL
        SELECT
          CONCAT('initial-', e.id) AS id,
          1 AS is_virtual,
          e.id AS employee_id,
          e.employeeId AS employee_code,
          CONCAT(e.title, ' ', e.firstName, ' ', e.lastName) AS employee_name,
          e.status AS employee_status,
          e.image,
          e.branchId,        b.name   AS branch_name,
          e.departmentId,    d.name   AS department_name,
          e.designationId,   des.name AS designation_name,
          COALESCE(
            (SELECT bs.basic_salary
               FROM basic_salaries bs
              WHERE bs.employee_id = e.employeeId
                AND bs.effective_from <= CURDATE()
              ORDER BY bs.effective_from DESC, bs.id DESC
              LIMIT 1),
            (SELECT bs.basic_salary
               FROM basic_salaries bs
              WHERE bs.employee_id = e.employeeId
              ORDER BY bs.effective_from ASC, bs.id ASC
              LIMIT 1)
          ) AS basic_salary,
          COALESCE(e.dateJoined, e.earlier_joined_date, CURDATE()) AS effective_date,
          NULL AS end_date,
          COALESCE(e.dateJoined, e.earlier_joined_date, CURDATE()) AS promotion_date,
          'Initial' AS change_type,
          'Initial employee record from employees table' AS reason,
          NULL AS previous_id,
          NULL AS previous_branch,
          NULL AS previous_department,
          NULL AS previous_designation,
          NULL AS previous_salary,
          DATEDIFF(CURDATE(), COALESCE(e.dateJoined, e.earlier_joined_date, CURDATE())) AS durationDays
        FROM employees e
        LEFT JOIN branches b ON e.branchId = b.id
        LEFT JOIN departments d ON e.departmentId = d.id
        LEFT JOIN designations des ON e.designationId = des.id
        WHERE NOT EXISTS (
          SELECT 1
            FROM employee_promotion ep_existing
           WHERE ep_existing.employee_id = e.id
        )
        ${scope.sql}
        ORDER BY effective_date DESC, id DESC`,
      [...scope.params, ...scope.params]
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching promotions:', err);
    res.status(500).json({ error: 'Failed to fetch promotions' });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// GET /api/employee-promotions/employee/:employeeId
// Full history (including the Initial row) for one employee, oldest first.
// basic_salary here is resolved the same loose way as the list endpoint
// above — not tied to salary_type, and not requiring the basic_salaries
// row's effective_to to still cover the promotion's date.
//
// promotion_date is sourced from ep.effective_date (see note above).
// ─────────────────────────────────────────────────────────────────────────
router.get('/employee/:employeeId', requirePermission('employee_promotion.view'), async (req, res) => {
  const { employeeId } = req.params;
  try {
    const scope = promotionScope(req);
    const [rows] = await pool.query(
      `SELECT
          ep.id, ep.employee_id,
          ep.branchId,      b.name   AS branchName,
          ep.departmentId,  d.name   AS departmentName,
          ep.designationId, des.name AS designationName,
          COALESCE(
            (SELECT bs.basic_salary
               FROM basic_salaries bs
              WHERE bs.employee_id = e.employeeId
                AND bs.effective_from <= ep.effective_date
              ORDER BY bs.effective_from DESC
              LIMIT 1),
            (SELECT bs.basic_salary
               FROM basic_salaries bs
              WHERE bs.employee_id = e.employeeId
              ORDER BY bs.effective_from ASC
              LIMIT 1),
            ep.basic_salary
          ) AS basic_salary,
          ep.effective_date, ep.end_date,
          ep.effective_date AS promotion_date,
          ep.change_type, ep.reason,
          DATEDIFF(COALESCE(ep.end_date, CURDATE()), ep.effective_date) AS durationDays
        FROM employee_promotion ep
        JOIN employees e ON e.id = ep.employee_id
        LEFT JOIN branches b ON ep.branchId = b.id
        LEFT JOIN departments d ON ep.departmentId = d.id
        LEFT JOIN designations des ON ep.designationId = des.id
        WHERE ep.employee_id = ?${scope.sql}
        ORDER BY ep.effective_date ASC, ep.id ASC`,
      [employeeId, ...scope.params]
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching employee promotion history:', err);
    res.status(500).json({ error: 'Failed to fetch promotion history' });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// POST /api/employee-promotions/employee/:employeeId
// Closes the currently open stint and opens a new one.
// ─────────────────────────────────────────────────────────────────────────
router.post('/employee/:employeeId', requirePermission('employee_promotion.create'), async (req, res) => {
  const { employeeId } = req.params;
  const {
    branchId,
    departmentId,
    designationId,
    basic_salary,
    change_type,
    reason,
    effective_date: bodyEffectiveDate,
  } = req.body;

  // Effective Date is collected from the user (the "Promotion Date" field
  // on the form) — it's the day the promotion actually takes effect, which
  // can be backdated. Falls back to today (YYYY-MM-DD, to match the DATE
  // column) if the caller doesn't supply one.
  const effective_date = bodyEffectiveDate || new Date().toISOString().slice(0, 10);

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [empRows] = await connection.query(
      'SELECT id, employeeId, branchId, departmentId, designationId FROM employees WHERE id = ?',
      [employeeId]
    );
    if (!empRows.length) {
      await connection.rollback();
      return res.status(404).json({ error: 'Employee not found' });
    }
    const emp = empRows[0];

    const [openRows] = await connection.query(
      'SELECT * FROM employee_promotion WHERE employee_id = ? AND end_date IS NULL ORDER BY id DESC LIMIT 1',
      [employeeId]
    );
    const previous = openRows[0] || null;

    if (previous && new Date(effective_date) <= new Date(previous.effective_date)) {
      await connection.rollback();
      return res.status(400).json({ error: `effective_date must be after the current stint's start date (${previous.effective_date})` });
    }

    if (previous) {
      await connection.query('UPDATE employee_promotion SET end_date = ? WHERE id = ?', [effective_date, previous.id]);
    }

    const newBranchId = branchId ?? emp.branchId;
    const newDepartmentId = departmentId ?? emp.departmentId;
    const newDesignationId = designationId ?? emp.designationId;
    const newSalary = (basic_salary !== undefined && basic_salary !== null && basic_salary !== '')
      ? Number(basic_salary)
      : (previous ? previous.basic_salary : null);

    const [insertResult] = await connection.query(
      `INSERT INTO employee_promotion
        (employee_id, branchId, departmentId, designationId, basic_salary, effective_date, end_date, change_type, reason, created_by)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      [employeeId, newBranchId, newDepartmentId, newDesignationId, newSalary, effective_date, change_type || 'Promotion', reason || null, req.user?.id || null]
    );

    await connection.query(
      'UPDATE employees SET branchId = ?, departmentId = ?, designationId = ? WHERE id = ?',
      [newBranchId, newDepartmentId, newDesignationId, employeeId]
    );

    if (basic_salary !== undefined && basic_salary !== null && basic_salary !== '' &&
        (!previous || Number(previous.basic_salary) !== Number(basic_salary))) {
      // Close out any currently-open basic_salaries stint for this employee
      // before opening the new one, so the salary history stays contiguous
      // the same way the employee_promotion chain does.
      await connection.query(
        `UPDATE basic_salaries
            SET effective_to = ?
          WHERE employee_id = ? AND effective_to IS NULL`,
        [effective_date, emp.employeeId]
      );

      await connection.query(
        `INSERT INTO basic_salaries (employee_id, basic_salary, effective_from) VALUES (?, ?, ?)`,
        [emp.employeeId, Number(basic_salary), effective_date]
      );
    }

    await connection.commit();
    res.status(201).json({ message: 'Promotion recorded successfully', id: insertResult.insertId });
  } catch (err) {
    await connection.rollback();
    console.error('Error recording promotion:', err);
    res.status(500).json({ error: err.message || 'Failed to record promotion' });
  } finally {
    connection.release();
  }
});

// ─────────────────────────────────────────────────────────────────────────
// PUT /api/employee-promotions/:id
// Edits one record in the chain. If effective_date changes, the neighbour
// before it has its end_date adjusted to match — the record is only allowed
// to move as long as it stays strictly between its neighbours, so the chain
// can never end up with a gap or an overlap.
// ─────────────────────────────────────────────────────────────────────────
router.put('/:id', requirePermission('employee_promotion.edit'), async (req, res) => {
  const { id } = req.params;
  const { branchId, departmentId, designationId, basic_salary, effective_date, change_type, reason } = req.body;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.query('SELECT * FROM employee_promotion WHERE id = ?', [id]);
    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json({ error: 'Promotion record not found' });
    }
    const target = rows[0];

    const [empRows] = await connection.query(
      'SELECT id, employeeId FROM employees WHERE id = ?',
      [target.employee_id]
    );
    const emp = empRows[0];

    const [chain] = await connection.query(
      'SELECT id, effective_date, end_date FROM employee_promotion WHERE employee_id = ? ORDER BY effective_date ASC, id ASC',
      [target.employee_id]
    );
    const idx = chain.findIndex((r) => r.id === target.id);
    const prev = idx > 0 ? chain[idx - 1] : null;
    const next = idx < chain.length - 1 ? chain[idx + 1] : null;

    const newEffectiveDate = effective_date || target.effective_date;

    if (prev && new Date(newEffectiveDate) <= new Date(prev.effective_date)) {
      await connection.rollback();
      return res.status(400).json({ error: `effective_date must be after the previous stint's start date (${prev.effective_date})` });
    }
    if (next && new Date(newEffectiveDate) >= new Date(next.effective_date)) {
      await connection.rollback();
      return res.status(400).json({ error: `effective_date must be before the next stint's start date (${next.effective_date})` });
    }

    const newSalary = basic_salary !== undefined && basic_salary !== '' ? Number(basic_salary) : target.basic_salary;

    await connection.query(
      `UPDATE employee_promotion
         SET branchId = ?, departmentId = ?, designationId = ?, basic_salary = ?,
             effective_date = ?, change_type = ?, reason = ?
       WHERE id = ?`,
      [
        branchId ?? target.branchId,
        departmentId ?? target.departmentId,
        designationId ?? target.designationId,
        newSalary,
        newEffectiveDate,
        change_type || target.change_type,
        reason !== undefined ? reason : target.reason,
        id,
      ]
    );

    // Effective date shifted -> keep the previous stint's end_date in sync
    if (prev && newEffectiveDate !== target.effective_date) {
      await connection.query('UPDATE employee_promotion SET end_date = ? WHERE id = ?', [newEffectiveDate, prev.id]);
    }

    // Salary changed and/or effective_date moved -> keep basic_salaries in
    // sync so the promotion table's salary column (sourced from there)
    // stays correct. Match the existing basic_salaries row for this stint
    // by its effective_from (the old effective_date) and update it in place.
    if (emp && (newSalary !== target.basic_salary || newEffectiveDate !== target.effective_date)) {
      await connection.query(
        `UPDATE basic_salaries
            SET basic_salary = ?, effective_from = ?
          WHERE employee_id = ? AND effective_from = ?`,
        [newSalary, newEffectiveDate, emp.employeeId, target.effective_date]
      );
    }

    // If this is the currently-active stint, mirror it onto `employees`
    if (!next) {
      await connection.query(
        'UPDATE employees SET branchId = ?, departmentId = ?, designationId = ? WHERE id = ?',
        [branchId ?? target.branchId, departmentId ?? target.departmentId, designationId ?? target.designationId, target.employee_id]
      );
    }

    await connection.commit();
    res.json({ message: 'Promotion record updated successfully' });
  } catch (err) {
    await connection.rollback();
    console.error('Error updating promotion record:', err);
    res.status(500).json({ error: err.message || 'Failed to update promotion record' });
  } finally {
    connection.release();
  }
});

// ─────────────────────────────────────────────────────────────────────────
// DELETE /api/employee-promotions/:id
// Removes a record and heals the chain: the stint before it absorbs its
// span (previous.end_date = deleted.end_date). The very first (Initial)
// record can't be deleted — edit it instead — since nothing precedes it
// to absorb its span.
// ─────────────────────────────────────────────────────────────────────────
router.delete('/:id', requirePermission('employee_promotion.delete'), async (req, res) => {
  const { id } = req.params;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.query('SELECT * FROM employee_promotion WHERE id = ?', [id]);
    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json({ error: 'Promotion record not found' });
    }
    const target = rows[0];

    const [chain] = await connection.query(
      'SELECT * FROM employee_promotion WHERE employee_id = ? ORDER BY effective_date ASC, id ASC',
      [target.employee_id]
    );
    const idx = chain.findIndex((r) => r.id === target.id);
    const prev = idx > 0 ? chain[idx - 1] : null;

    if (!prev) {
      await connection.rollback();
      return res.status(400).json({ error: 'Cannot delete the earliest record for this employee — edit it instead.' });
    }

    await connection.query('UPDATE employee_promotion SET end_date = ? WHERE id = ?', [target.end_date, prev.id]);
    await connection.query('DELETE FROM employee_promotion WHERE id = ?', [id]);

    // Deleted record was the active stint -> the previous one becomes active again
    if (target.end_date === null) {
      await connection.query(
        'UPDATE employees SET branchId = ?, departmentId = ?, designationId = ? WHERE id = ?',
        [prev.branchId, prev.departmentId, prev.designationId, target.employee_id]
      );
    }

    await connection.commit();
    res.json({ message: 'Promotion record deleted successfully' });
  } catch (err) {
    await connection.rollback();
    console.error('Error deleting promotion record:', err);
    res.status(500).json({ error: err.message || 'Failed to delete promotion record' });
  } finally {
    connection.release();
  }
});

module.exports = router;
