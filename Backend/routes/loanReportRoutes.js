const express = require("express");
const router = express.Router();
const pool = require("../config/db");

const authMiddleware = require("../middleware/authMiddleware");
const { appendBranchScope } = require("../utils/branchFeatureScope");

router.use(authMiddleware);

router.get("/monthly", async (req, res) => {
  const { month, year, branch_id, department_id, dateFrom, dateTo, search, loan_type_id } = req.query;

  if (!dateFrom || !dateTo) {
    if (
      !month || !year ||
      isNaN(month) || isNaN(year) ||
      month < 1 || month > 12 ||
      year < 2000 || year > 2030
    ) {
      return res.status(400).json({ error: "Invalid month or year" });
    }
  }

  try {
    let whereConditions = "";
    let params = [];

    if (dateFrom && dateTo) {
      whereConditions = "l.applicableFrom BETWEEN ? AND ?";
      params.push(dateFrom, dateTo);
    } else {
      whereConditions = "MONTH(l.applicableFrom) = ? AND YEAR(l.applicableFrom) = ?";
      params.push(month, year);
    }

    if (branch_id) {
      whereConditions += " AND e.branchId = ?";
      params.push(branch_id);
    }

    if (department_id) {
      whereConditions += " AND e.departmentId = ?";
      params.push(department_id);
    }

    if (loan_type_id) {
      whereConditions += " AND l.loanOptionId = ?";
      params.push(loan_type_id);
    }

    if (search) {
      whereConditions += ` AND (
        e.firstName LIKE ? 
        OR e.lastName LIKE ? 
        OR e.nic LIKE ?
        OR e.epfNo LIKE ?
        OR e.employeeId LIKE ?
      )`;

      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }
    ({ where: whereConditions, params } = appendBranchScope(
      req,
      "loan",
      `WHERE ${whereConditions}`,
      params,
      "e.branchId"
    ));

    const sql = `
      SELECT 
        e.id AS employeesId,
        e.firstname AS employeeFirstName,
        e.lastname AS employeeLastName,
        e.branchId,
        e.departmentId,
e.employeeId,
        l.id AS loan_id,
        l.loanID,
        l.installments,
        l.loanAmount,
        l.monthlyPayment,
        l.finalAmount,
        l.approved_by as approvedBy,
        l.approved_at as approvedAt,
        lo.name AS loanOptionName,
        l.purpose,

        (l.finalAmount - l.loanAmount) AS interestAmount,

        IFNULL(SUM(CASE WHEN p.status = 'paid' THEN p.payment_amount ELSE 0 END), 0) AS total_paid,

        (l.finalAmount - IFNULL(SUM(CASE WHEN p.status = 'paid' THEN p.payment_amount ELSE 0 END), 0)) AS remainingBalance,

        COUNT(CASE WHEN p.status = 'paid' THEN 1 END) AS paid_count,
        COUNT(CASE WHEN p.status = 'pending' THEN 1 END) AS pending_count,
        COUNT(CASE WHEN p.status = 'skipped' THEN 1 END) AS skipped_count,

        DATE_FORMAT(l.requestDate, '%Y-%m-%d') AS requestDate,
        DATE_FORMAT(l.applicableFrom, '%Y-%m-%d') AS applicableFrom,
        l.status

      FROM employees e
      JOIN loans l ON e.id = l.employee_id
      JOIN loan_options lo ON l.loanOptionId = lo.id
      LEFT JOIN loan_payments p ON l.id = p.loan_id

      ${whereConditions}

      GROUP BY e.id, l.id
      ORDER BY e.firstname, e.lastname
    `;

    const [rows] = await pool.query(sql, params);

    const loanData = rows.map(emp => ({
      employee_id: emp.employeesId,
      employeeId: emp.employeeId,
      name: `${emp.employeeFirstName} ${emp.employeeLastName}`.trim(),
      branch_id: emp.branchId,
      department_id: emp.departmentId,

      loanID: emp.loanID,
      loanOptionName: emp.loanOptionName,
      installments: emp.installments,

      loanAmount: Number(emp.loanAmount) || 0,
      interestAmount: Number(emp.interestAmount) || 0,
      finalAmount: Number(emp.finalAmount) || 0,
      monthlyPayment: Number(emp.monthlyPayment) || 0,
      totalPaid: Number(emp.total_paid) || 0,
      remainingBalance: Number(emp.remainingBalance) || 0,

      requestDate: emp.requestDate,
      applicableFrom: emp.applicableFrom,
      paid_count: emp.paid_count,
      pending_count: emp.pending_count,
      skipped_count: emp.skipped_count,
      purpose: emp.purpose,
      status: emp.status,
      approvedBy: emp.approvedBy,
      approvedAt: emp.approvedAt,
    }));

    res.json(loanData);

  } catch (err) {
    console.error("Loan monthly error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

// Installments that were actually paid during a selected calendar month.
// This is intentionally separate from /monthly, which is the loan master report
// and filters loans by their applicable-from date.
router.get("/monthly-installment-payments", async (req, res) => {
  const { period, branch_id, department_id, loan_type_id, search } = req.query;

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(period || ""))) {
    return res.status(400).json({ error: "A valid payment month (YYYY-MM) is required" });
  }

  try {
    const [year, month] = period.split("-").map(Number);
    const startDate = `${period}-01`;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const endDate = `${period}-${String(lastDay).padStart(2, "0")}`;
    const conditions = ["p.status = 'paid'", "p.payment_date BETWEEN ? AND ?"];
    const params = [startDate, endDate];

    if (branch_id) {
      conditions.push("e.branchId = ?");
      params.push(branch_id);
    }
    if (department_id) {
      conditions.push("e.departmentId = ?");
      params.push(department_id);
    }
    if (loan_type_id) {
      conditions.push("l.loanOptionId = ?");
      params.push(loan_type_id);
    }
    if (search) {
      const like = `%${search}%`;
      conditions.push("(e.firstname LIKE ? OR e.lastname LIKE ? OR e.employeeId LIKE ? OR l.loanID LIKE ?)");
      params.push(like, like, like, like);
    }

    const scoped = appendBranchScope(
      req,
      "loan",
      `WHERE ${conditions.join(" AND ")}`,
      params,
      "e.branchId"
    );

    const [rows] = await pool.query(
      `SELECT
        p.id AS paymentId,
        DATE_FORMAT(p.payment_date, '%Y-%m-%d') AS paymentDate,
        p.payment_amount AS amount,
        p.reference_no AS referenceNo,
        p.payment_source AS paymentSource,
        p.remarks,
        e.employeeId,
        CONCAT_WS(' ', e.firstname, e.lastname) AS employeeName,
        b.name AS branchName,
        d.name AS departmentName,
        l.loanID,
        lo.name AS loanType
      FROM loan_payments p
      INNER JOIN loans l ON l.id = p.loan_id
      INNER JOIN employees e ON e.id = p.employee_id
      LEFT JOIN branches b ON b.id = e.branchId
      LEFT JOIN departments d ON d.id = e.departmentId
      LEFT JOIN loan_options lo ON lo.id = l.loanOptionId
      ${scoped.where}
      ORDER BY p.payment_date DESC, e.firstname ASC, e.lastname ASC, p.id DESC`,
      scoped.params
    );

    res.json(rows.map((row) => ({ ...row, amount: Number(row.amount) || 0 })));
  } catch (err) {
    console.error("Monthly loan installment payments error:", err);
    res.status(500).json({ error: "Unable to load monthly loan installment payments" });
  }
});

router.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "OK", message: "EPF service is healthy" });
  } catch (err) {
    res.status(500).json({ status: "ERROR", message: err.message });
  }
});

router.get("/employees", async (req, res) => {
  try {
    const scoped = appendBranchScope(
      req,
      "loan",
      "WHERE l.status IN ('approved', 'finished')",
      [],
      "e.branchId"
    );
    const [rows] = await pool.query(`
      SELECT 
        e.id AS employeeId, 
        e.firstname AS employeeFirstName, 
        e.lastname AS employeeLastName
      FROM employees e
      INNER JOIN loans l ON l.employee_id = e.id
      ${scoped.where}
      GROUP BY e.id
      ORDER BY e.firstname ASC`, scoped.params);
    res.json(rows);
  } catch (err) {
    console.error("Error fetching employees:", err);
    res.status(500).json({ error: "Database error" });
  }
});




// router.get("/employee-installments/:employeeId", async (req, res) => {
//   const { employeeId } = req.params;

//   try {
//     const [rows] = await pool.query(
//       `
//       SELECT 
//         e.id AS employeeId,
//         e.firstname AS employeeFirstName,
//         e.lastname AS employeeLastName,
//         l.loanID,
//         lo.name AS loanOptionName,
//         l.loanAmount,
//         l.finalAmount,
//         l.interestRate,
//         l.monthlyPayment,
//         p.id AS paymentId,
//         p.month,
//         p.payment_amount,
//         DATE_FORMAT(p.payment_date, '%Y-%m-%d') AS paymentDate,
//         p.status AS paymentStatus
//       FROM loans l
//       JOIN employees e ON e.id = l.employee_id
//       JOIN loan_options lo ON lo.id = l.loanOptionId
//       LEFT JOIN loan_payments p ON l.id = p.loan_id
//       WHERE e.id = ?
//       ORDER BY l.loanID, p.payment_date;
//       `,
//       [employeeId]
//     );

//     const grouped = rows.reduce((acc, row) => {
//       if (!acc[row.loanID]) {
//         acc[row.loanID] = {
//           loanID: row.loanID,
//           employeeId: row.employeeId,
//           employeeFirstName: row.employeeFirstName,
//           employeeLastName: row.employeeLastName,
//           loanOptionName: row.loanOptionName,
//           loanAmount: row.loanAmount,
//           finalAmount: row.finalAmount,
//           interestRate: row.interestRate,
//           monthlyPayment: row.monthlyPayment,
//           installments: [],
//         };
//       }

//       if (row.paymentId) {
//         acc[row.loanID].installments.push({
//           paymentId: row.paymentId,
//           month: row.month,
//           payment_amount: row.payment_amount,
//           paymentDate: row.paymentDate,
//           paymentStatus: row.paymentStatus,
//         });
//       }

//       return acc;
//     }, {});

//     res.json(Object.values(grouped));
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ error: "Database error" });
//   }
// });
router.get("/employee-installments/:employeeId", async (req, res) => {
  const { employeeId } = req.params;

  try {
    const scoped = appendBranchScope(
      req,
      "loan",
      "WHERE e.id = ?",
      [employeeId],
      "e.branchId"
    );
    const [rows] = await pool.query(
      `
      SELECT 
        e.id AS employeeId,
        e.firstname AS employeeFirstName,
        e.lastname AS employeeLastName,
        e.employeeId AS employeesID,
        l.loanID,
        lo.name AS loanOptionName,
        l.loanAmount,
        l.finalAmount,
        l.interestRate,
        l.monthlyPayment,
        l.remainingBalance,
        p.id AS paymentId,
        p.month,
        p.payment_amount,
        DATE_FORMAT(p.payment_date, '%Y-%m-%d') AS paymentDate,
        p.status AS paymentStatus
      FROM loans l
      JOIN employees e ON e.id = l.employee_id
      JOIN loan_options lo ON lo.id = l.loanOptionId
      LEFT JOIN loan_payments p ON l.id = p.loan_id
      ${scoped.where}
      ORDER BY l.loanID, p.payment_date;
      `,
      scoped.params
    );

    const grouped = rows.reduce((acc, row) => {
      if (!acc[row.loanID]) {
        acc[row.loanID] = {
          loanID: row.loanID,
          employeeId: row.employeeId,
          employeesID: row.employeesID,
          employeeFirstName: row.employeeFirstName,
          employeeLastName: row.employeeLastName,
          loanOptionName: row.loanOptionName,
          loanAmount: row.loanAmount,
          finalAmount: row.finalAmount,
          interestRate: row.interestRate,
          remainingBalance: row.remainingBalance,
          monthlyPayment: row.monthlyPayment,
          totalPaid: 0, // 
          installments: [],
        };
      }

      if (row.paymentId) {
        acc[row.loanID].installments.push({
          paymentId: row.paymentId,
          month: row.month,
          payment_amount: row.payment_amount,
          paymentDate: row.paymentDate,
          paymentStatus: row.paymentStatus,
        });

        // 
        if (row.paymentStatus?.toLowerCase() === 'paid') {
          acc[row.loanID].totalPaid += Number(row.payment_amount);
        }
      }

      acc[row.loanID].balanceAmount = acc[row.loanID].finalAmount - acc[row.loanID].totalPaid;

      return acc;
    }, {});

    res.json(Object.values(grouped));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
});

module.exports = router;
