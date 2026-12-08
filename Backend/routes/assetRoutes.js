const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { allowedBranchIds, canAccessEmployeeBranch } = require("../utils/branchFeatureScope");

router.use(authMiddleware);

const assignmentScope = (req, alias = "e") => {
  const branchIds = allowedBranchIds(req, "inventory_assignments");
  if (branchIds === null) return { sql: "", params: [] };
  if (!branchIds.length) return { sql: " AND 1 = 0", params: [] };
  return { sql: ` AND ${alias}.branchId IN (?)`, params: [branchIds] };
};

// Employee choices for assignments are scoped to the Assign Employees
// feature, independently from the broader Employee Management permission.
router.get("/assignment-employees", requirePermission("inventory_assignments", "view"), async (req, res) => {
  try {
    const scope = assignmentScope(req);
    const [rows] = await pool.query(
      `SELECT e.* FROM employees e WHERE e.status = 'active'${scope.sql} ORDER BY e.firstName, e.lastName`,
      scope.params,
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// The return and replacement flows share one endpoint. The client records a
// replacement using the [REPLACE] audit marker, so enforce its own permission
// instead of treating it as a normal return.
const requireReturnOrReplacePermission = (req, res, next) => {
  // Look at 'note' instead of 'notes' because the frontend sends 'note'
  const noteText = String(req.body?.note || req.body?.notes || "").trim();
  const isReplacement = /^\[REPLACE\]/i.test(noteText);
  return requirePermission(
    isReplacement ? "inventory_replace" : "inventory_return",
    "create",
  )(req, res, next);
};

// --- CATEGORIES ---

// Get all categories
router.get(
  "/categories",
  requirePermission("inventory_categories", "view"),
  async (req, res) => {
    try {
      const [rows] = await pool.query("SELECT * FROM asset_categories");
      res.json(rows);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  },
);

// Create category
router.post(
  "/categories",
  requirePermission("inventory_categories", "create"),
  async (req, res) => {
    try {
      const { category_name, description, requires_serial_number } = req.body;

      if (!category_name) {
        return res.status(400).json({ error: "category_name is required" });
      }

      const [result] = await pool.query(
        "INSERT INTO asset_categories (category_name, description, requires_serial_number) VALUES (?, ?, ?)",
        [category_name, description, requires_serial_number],
      );
      res.status(201).json({ id: result.insertId, category_name, description });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  },
);

// Update category
router.put(
  "/categories/:id",
  requirePermission("inventory_categories", "edit"),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { category_name, description } = req.body;
      await pool.query(
        "UPDATE asset_categories SET category_name = ?, description = ? WHERE id = ?",
        [category_name, description, id],
      );
      res.json({ message: "Category updated successfully" });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  },
);

// Delete category
// FIX: block delete if assets are still linked to this category (avoids orphaned category_id references)
router.delete(
  "/categories/:id",
  requirePermission("inventory_categories", "delete"),
  async (req, res) => {
    try {
      const { id } = req.params;

      const [linkedAssets] = await pool.query(
        "SELECT COUNT(*) as count FROM assets WHERE category_id = ?",
        [id],
      );

      if (linkedAssets[0].count > 0) {
        return res.status(400).json({
          error: `Cannot delete this category — ${linkedAssets[0].count} asset(s) are linked to it`,
        });
      }

      await pool.query("DELETE FROM asset_categories WHERE id = ?", [id]);
      res.json({ message: "Category deleted successfully" });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  },
);

// --- ASSETS ---

// Get all assets with category and current holder info
router.get("/", requirePermission("inventory", "view"), async (req, res) => {
  try {
    const [rows] = await pool.query(`
            SELECT 
                a.*, a.qty as total_qty,
                ac.category_name,
                e.firstName, e.lastName, e.employeeId as DisplayEmployeeId,
                aa.issue_date, aa.id as assignment_id,
                aa.note, aa.qty as assigned_qty
            FROM assets a
            LEFT JOIN asset_categories ac ON a.category_id = ac.id
            LEFT JOIN asset_assignments aa ON a.id = aa.asset_id AND aa.actual_return_date IS NULL
            LEFT JOIN employees e ON aa.employee_id = e.id
        `);

    const formattedAssets = rows.map((asset) => {
      const formatLocalDate = (date) => {
        if (!date) return null;
        const d = new Date(date);
        const offset = d.getTimezoneOffset();
        const local = new Date(d.getTime() - offset * 60 * 1000);
        return local.toISOString().split("T")[0];
      };

      return {
        id: asset.id,
        asset_code: asset.asset_code,
        item_name: asset.item_name,
        category_id: asset.category_id,
        category_name: asset.category_name,
        description: asset.description,
        status: asset.current_status,
        employee_name: asset.firstName
          ? `${asset.firstName} ${asset.lastName}`
          : null,
        issue_date: formatLocalDate(asset.issue_date),
        assignment_id: asset.assignment_id,
        note: asset.note,
        qty: asset.total_qty,
        assigned_qty: asset.assigned_qty,
      };
    });

    res.json(formattedAssets);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

// Get only available assets
router.get(
  "/available",
  requirePermission("inventory", "view"),
  async (req, res) => {
    try {
      const [rows] = await pool.query(`
            SELECT a.*, ac.category_name 
            FROM assets a 
            LEFT JOIN asset_categories ac ON a.category_id = ac.id
            WHERE a.current_status = 'Available'
        `);
      res.json(
        rows.map((a) => ({
          id: a.id,
          item_name: a.item_name,
          asset_code: a.asset_code,
          category_name: a.category_name,
        })),
      );
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  },
);

// Create new asset
router.post("/", requirePermission("inventory", "create"), async (req, res) => {
  try {
    const { asset_code, item_name, category_id, description, qty } = req.body;

    if (!item_name) {
      return res.status(400).json({ error: "item_name is required" });
    }

    const [result] = await pool.query(
      'INSERT INTO assets (asset_code, item_name, category_id, description, current_status, qty) VALUES (?, ?, ?, ?, "Available", ?)',
      [asset_code, item_name, category_id, description, qty || 1],
    );
    res.status(201).json({ id: result.insertId, asset_code, item_name, qty });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

// Update existing asset
router.put("/:id", requirePermission("inventory", "edit"), async (req, res) => {
  try {
    const { id } = req.params;
    const { asset_code, item_name, category_id, description, current_status } =
      req.body;
    await pool.query(
      "UPDATE assets SET asset_code = ?, item_name = ?, category_id = ?, description = ?, current_status = ? WHERE id = ?",
      [asset_code, item_name, category_id, description, current_status, id],
    );
    res.json({ message: "Asset updated successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

// Delete asset
// FIX: block delete if this asset has assignment history (protects asset_assignments from orphaning)
router.delete(
  "/:id",
  requirePermission("inventory", "delete"),
  async (req, res) => {
    try {
      const { id } = req.params;

      const [linkedAssignments] = await pool.query(
        "SELECT COUNT(*) as count FROM asset_assignments WHERE asset_id = ?",
        [id],
      );

      if (linkedAssignments[0].count > 0) {
        return res.status(400).json({
          error: `Cannot delete this asset — it has ${linkedAssignments[0].count} assignment record(s) in history`,
        });
      }

      await pool.query("DELETE FROM assets WHERE id = ?", [id]);
      res.json({ message: "Asset deleted successfully" });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  },
);

// --- ASSIGNMENTS ---

// Bulk Assign assets to employee
// FIX: getConnection() moved inside try (no unhandled rejection on pool failure)
// FIX: input validation added
// FIX: row locked with FOR UPDATE + status/qty checked before assigning (prevents over-assigning or assigning a Damaged/Repair/Lost asset)
router.post(
  "/assign",
  requirePermission("inventory_assignments", "create"),
  async (req, res) => {
    const { employee_id, issue_date, assets, notes } = req.body;

    if (
      !employee_id ||
      !issue_date ||
      !Array.isArray(assets) ||
      assets.length === 0
    ) {
      return res
        .status(400)
        .json({
          error:
            "employee_id, issue_date, and a non-empty assets array are required",
        });
    }

    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();

      if (!await canAccessEmployeeBranch(connection, req, "inventory_assignments", employee_id)) {
        await connection.rollback();
        return res.status(403).json({ error: "This employee is outside your permitted branches" });
      }

      for (const asset of assets) {
        const assignQty = asset.quantity || 1;

        const [assetRows] = await connection.query(
          "SELECT qty, current_status FROM assets WHERE id = ? FOR UPDATE",
          [asset.id],
        );

        if (assetRows.length === 0) {
          throw new Error(`Asset id ${asset.id} not found`);
        }

        const currentAsset = assetRows[0];

        if (
          ["Damaged", "Repair", "Lost"].includes(currentAsset.current_status)
        ) {
          throw new Error(
            `Asset id ${asset.id} is currently ${currentAsset.current_status} and cannot be assigned`,
          );
        }

        if (assignQty > currentAsset.qty) {
          throw new Error(
            `Not enough quantity available for asset id ${asset.id} (requested ${assignQty}, available ${currentAsset.qty})`,
          );
        }

        await connection.query(
          "INSERT INTO asset_assignments (employee_id, asset_id, issue_date, condition_on_issue, expected_return_date, note, qty) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [
            employee_id,
            asset.id,
            issue_date,
            asset.condition,
            asset.expected_return_date || null,
            notes || null,
            assignQty,
          ],
        );

        const newQty = currentAsset.qty - assignQty;
        await connection.query(
          "UPDATE assets SET qty = ?, current_status = ? WHERE id = ?",
          [newQty, newQty <= 0 ? "Assigned" : "Available", asset.id],
        );
      }

      await connection.commit();
      res.json({ message: `${assets.length} assets assigned successfully` });
    } catch (error) {
      if (connection) await connection.rollback();
      console.error(error);
      res.status(500).json({ error: error.message });
    } finally {
      if (connection) connection.release();
    }
  },
);

// Return/Replace asset
// FIX: validation moved before connection/transaction start
// FIX: getConnection() moved inside try
// FIX: rollback called before the early 404 return (transaction no longer left open on release)
// FIX: assignment row locked with FOR UPDATE
router.post("/return", requireReturnOrReplacePermission, async (req, res) => {
  const {
    assignment_id,
    asset_id,
    return_date,
    condition_on_return,
    deduction_amount,
    notes,
    return_qty,
  } = req.body;

  if (!assignment_id || !asset_id) {
    return res
      .status(400)
      .json({ error: "assignment_id and asset_id are required" });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [assignRows] = await connection.query(
      "SELECT * FROM asset_assignments WHERE id = ? FOR UPDATE",
      [assignment_id],
    );

    if (assignRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "Assignment not found" });
    }

    const assignment = assignRows[0];
    const processQty = return_qty ? parseInt(return_qty) : assignment.qty;

    if (processQty < assignment.qty) {
      // Split assignment for partial return
      await connection.query(
        "UPDATE asset_assignments SET qty = qty - ? WHERE id = ?",
        [processQty, assignment_id],
      );
      await connection.query(
        "INSERT INTO asset_assignments (employee_id, asset_id, issue_date, actual_return_date, condition_on_issue, condition_on_return, deduction_amount, note, qty) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          assignment.employee_id,
          asset_id,
          assignment.issue_date,
          return_date,
          assignment.condition_on_issue,
          condition_on_return,
          deduction_amount || 0,
          notes || null,
          processQty,
        ],
      );
    } else {
      // Full return
      await connection.query(
        "UPDATE asset_assignments SET actual_return_date = ?, condition_on_return = ?, deduction_amount = ?, note = ? WHERE id = ?",
        [
          return_date,
          condition_on_return,
          deduction_amount || 0,
          notes || null,
          assignment_id,
        ],
      );
    }

    let status = "Available";
    if (condition_on_return === "Lost") {
      status = "Lost";
    } else if (condition_on_return === "Damaged") {
      status = "Damaged";
    } else {
      status = "Available";
    }

    await connection.query(
      "UPDATE assets SET qty = qty + ?, current_status = ? WHERE id = ?",
      [processQty, status, asset_id],
    );

    await connection.commit();
    res.json({ message: "Asset returned successfully" });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Return route error:", error);
    res.status(500).json({ error: error.message });
  } finally {
    if (connection) connection.release();
  }
});

// Get historical assignments log
router.get(
  "/history",
  requirePermission("inventory_assignments", "view"),
  async (req, res) => {
    try {
      const scope = assignmentScope(req);
      const [rows] = await pool.query(`
            SELECT 
                aa.id as assignment_id, aa.asset_id, aa.issue_date, aa.actual_return_date, aa.condition_on_return, aa.deduction_amount, aa.note, aa.qty,
                a.item_name, a.asset_code, a.category_id,
                ac.category_name,
                e.firstName, e.lastName, e.employeeId as DisplayEmployeeId, e.branchId as branch_id, e.departmentId as department_id,
                b.name as branch_name,
                d.name as department
            FROM asset_assignments aa
            JOIN assets a ON aa.asset_id = a.id
            LEFT JOIN asset_categories ac ON a.category_id = ac.id
            JOIN employees e ON aa.employee_id = e.id
            LEFT JOIN branches b ON e.branchId = b.id
            LEFT JOIN departments d ON e.departmentId = d.id
            WHERE 1 = 1${scope.sql}
            ORDER BY aa.issue_date DESC
        `, scope.params);
      res.json(
        rows.map((row) => {
          const formatLocalDate = (date) => {
            if (!date) return null;
            const d = new Date(date);
            const offset = d.getTimezoneOffset();
            const local = new Date(d.getTime() - offset * 60 * 1000);
            return local.toISOString().split("T")[0];
          };

          return {
            id: row.assignment_id,
            asset_id: row.asset_id,
            item_name: row.item_name,
            asset_code: row.asset_code,
            category_id: row.category_id,
            category_name: row.category_name || "-",
            employee_name: `${row.firstName} ${row.lastName}`,
            display_employee_id: row.DisplayEmployeeId,
            branch_id: row.branch_id,
            branch_name: row.branch_name || "-",
            department_id: row.department_id,
            issue_date: formatLocalDate(row.issue_date),
            return_date: formatLocalDate(row.actual_return_date),
            condition_on_return: row.condition_on_return,
            deduction_amount: row.deduction_amount,
            note: row.note,
            qty: row.qty,
            department: row.department || "N/A",
          };
        }),
      );
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  },
);

// Update historical assignment record
router.put(
  "/history/:id",
  requirePermission("inventory_assignments", "edit"),
  async (req, res) => {
    try {
      const { id } = req.params;
      const {
        issue_date,
        return_date,
        condition_on_return,
        notes,
        deduction_amount,
      } = req.body;
      await pool.query(
        "UPDATE asset_assignments SET issue_date = ?, actual_return_date = ?, condition_on_return = ?, note = ?, deduction_amount = ? WHERE id = ?",
        [
          issue_date,
          return_date || null,
          condition_on_return || null,
          notes || null,
          deduction_amount || 0,
          id,
        ],
      );
      res.json({ message: "Assignment record updated successfully" });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  },
);

// Delete historical assignment record
router.delete(
  "/history/:id",
  requirePermission("inventory_assignments", "delete"),
  async (req, res) => {
    try {
      const { id } = req.params;
      await pool.query("DELETE FROM asset_assignments WHERE id = ?", [id]);
      res.json({ message: "Assignment record deleted successfully" });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  },
);

// Check if employee has any currently assigned (not returned) assets — for deactivation warning
router.get(
  "/check/:employeeId",
  requirePermission("inventory_assignments", "view"),
  async (req, res) => {
    try {
      const { employeeId } = req.params;
      const [rows] = await pool.query(
        `
            SELECT 
                aa.id as assignment_id,
                aa.qty,
                aa.issue_date,
                a.item_name,
                a.asset_code,
                ac.category_name
            FROM asset_assignments aa
            JOIN assets a ON aa.asset_id = a.id
            LEFT JOIN asset_categories ac ON a.category_id = ac.id
            WHERE aa.employee_id = ? AND aa.actual_return_date IS NULL
        `,
        [employeeId],
      );

      res.json(rows);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  },
);

// Get assets for a specific employee
router.get(
  "/employee/:employeeId",
  requirePermission("inventory_assignments", "view"),
  async (req, res) => {
    try {
      const { employeeId } = req.params;
      const [rows] = await pool.query(
        `
            SELECT 
                aa.*, 
                aa.id as assignment_id,
                a.item_name, a.asset_code, a.current_status as status,
                ac.category_name
            FROM asset_assignments aa
            JOIN assets a ON aa.asset_id = a.id
            LEFT JOIN asset_categories ac ON a.category_id = ac.id
            WHERE aa.employee_id = ? AND aa.actual_return_date IS NULL
        `,
        [employeeId],
      );

      const formattedRows = rows.map((row) => {
        const formatLocalDate = (date) => {
          if (!date) return null;
          const d = new Date(date);
          const offset = d.getTimezoneOffset();
          const local = new Date(d.getTime() - offset * 60 * 1000);
          return local.toISOString().split("T")[0];
        };

        return {
          ...row,
          issue_date: formatLocalDate(row.issue_date),
        };
      });

      res.json(formattedRows);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  },
);

module.exports = router;
