const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { isMonthLocked } = require("../utils/checkPayrolllock");
const { appendEmployeeBranchScope, canAccessEmployeeBranch } = require("../utils/branchFeatureScope");

router.use(authMiddleware);

function normalizeLoanInterestFields(interestApplicable, interestRateType, interestRate) {
  const isInterestApplicable = String(interestApplicable || "")
    .trim()
    .toLowerCase() === "yes";

  if (!isInterestApplicable) {
    return {
      interestApplicable: "no",
      interestRateType: null,
      interestRate: null,
    };
  }

  const normalizedRateType =
    interestRateType === undefined ||
    interestRateType === null ||
    String(interestRateType).trim() === "" ||
    String(interestRateType).trim().toLowerCase() === "null"
      ? null
      : String(interestRateType).trim();

  if (interestRate === undefined || interestRate === null || String(interestRate).trim() === "") {
    return {
      interestApplicable: "yes",
      interestRateType: normalizedRateType,
      interestRate: null,
    };
  }

  const parsedRate = Number(interestRate);
  return {
    interestApplicable: "yes",
    interestRateType: normalizedRateType,
    interestRate: Number.isFinite(parsedRate) ? parsedRate : null,
  };
}

// ==============================
// GET ALL LOANS
// ==============================
router.get("/", requirePermission("loan", "view"), async (req, res) => {
  try {
    let query = `
      SELECT 
        l.*,
        l.totalPaid AS cachedTotalPaid,
        l.remainingBalance AS cachedRemainingBalance,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeFirstName,
        '' AS employeeLastName,
        e.employeeId,
        lo.name AS loanOptionName,
        IFNULL(lp.totalPaid, 0) AS totalPaid,
        (l.finalAmount - IFNULL(lp.totalPaid, 0)) AS remainingBalance
      FROM loans l
      JOIN employees e ON l.employee_id = e.id
      JOIN loan_options lo ON l.loanOptionId = lo.id
      LEFT JOIN (
        SELECT loan_id, SUM(payment_amount) AS totalPaid
        FROM loan_payments
        WHERE status = 'paid'
        GROUP BY loan_id
      ) lp ON l.id = lp.loan_id
      WHERE (e.status = 'active' OR (e.deactivation_date IS NOT NULL AND e.deactivation_date >= CURDATE()))
    `;
    let params = [];
    ({ query, params } = appendEmployeeBranchScope(req, "loan", query, params));
    query += " ORDER BY l.created_at DESC";
    const [results] = await pool.query(query, params);

    // Reconcile: loans.totalPaid / loans.remainingBalance are cached columns
    // that only get updated by the payment add/skip/delete endpoints. If a
    // loan_payments row is ever deleted/edited directly in the DB (outside
    // the API), these drift out of sync with reality. Loading this page
    // recomputes them live from loan_payments (above) and — whenever they
    // differ from the cached columns — writes the correct value back, so
    // anything downstream that still trusts loans.totalPaid /
    // loans.remainingBalance (e.g. payroll salary generate/approve) also
    // stays correct, not just this page's display.
    const toSync = results.filter((row) => {
      const cachedPaid = Number(row.cachedTotalPaid) || 0;
      const livePaid = Number(row.totalPaid) || 0;
      const cachedBalance = Number(row.cachedRemainingBalance) || 0;
      const liveBalance = Number(row.remainingBalance) || 0;
      return (
        Math.abs(cachedPaid - livePaid) > 0.01 ||
        Math.abs(cachedBalance - liveBalance) > 0.01
      );
    });

    if (toSync.length > 0) {
  await Promise.all(
    toSync.map((row) => {
      // If the balance is back above zero but status is still stuck on
      // 'finished' (e.g. because a payment tied to this loan was edited
      // or deleted directly in the DB after it was marked finished),
      // revert the status back to 'approved' so it's not shown as
      // finished while money is still outstanding.
      const liveBalance = Number(row.remainingBalance) || 0;
      const correctedStatus =
        row.status === "finished" && liveBalance > 0.01 ? "approved" : row.status;

      return pool.query(
        `UPDATE loans SET totalPaid = ?, remainingBalance = ?, status = ? WHERE id = ?`,
        [row.totalPaid, row.remainingBalance, correctedStatus, row.id]
      );
    })
  );
}

    // Strip the helper "cached*" fields before sending to the client —
    // they were only needed for the comparison above.
    const cleaned = results.map(({ cachedTotalPaid, cachedRemainingBalance, ...rest }) => rest);

    res.json(cleaned);
  } catch (err) {
    console.error("GET /loan error:", err);
    res.status(500).json({ message: "Failed to fetch loans" });
  }
});

// ==============================
// GET APPROVED / FINISHED LOANS
// ==============================
router.get("/approved", requirePermission("loan", "view"), async (req, res) => {
  try {
    let query = `
      SELECT 
        l.id,
        l.loanID,
        l.loanAmount,
        l.finalAmount,
        l.monthlyPayment,
        l.installments,
        l.status,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeFirstName,
        '' AS employeeLastName,
        e.employeeId,
        IFNULL(lp.totalPaid, 0) AS totalPaid,
        (l.finalAmount - IFNULL(lp.totalPaid, 0)) AS remainingBalance
      FROM loans l
      JOIN employees e ON l.employee_id = e.id
      LEFT JOIN (
        SELECT loan_id, SUM(payment_amount) AS totalPaid
        FROM loan_payments
        WHERE status = 'paid'
        GROUP BY loan_id
      ) lp ON l.id = lp.loan_id
      WHERE l.status IN ('approved', 'finished')
        AND (e.status = 'active' OR (e.deactivation_date IS NOT NULL AND e.deactivation_date >= CURDATE()))
    `;
    let params = [];
    ({ query, params } = appendEmployeeBranchScope(req, "loan", query, params));
    query += " ORDER BY l.created_at DESC";
    const [results] = await pool.query(query, params);

    res.json(results);
  } catch (err) {
    console.error("GET /loan/approved error:", err);
    res.status(500).json({ message: "Failed to fetch approved loans" });
  }
});

// Loan application employee picker. It has its own feature scope and must not
// use the generic employee endpoint, which may be broader than Loan access.
router.get("/employees", requirePermission("loan", "view"), async (req, res) => {
  try {
    let query = `
      SELECT e.*, d.name AS department, des.name AS position,
             COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.title, ' ', e.firstName, ' ', e.lastName)) AS name
      FROM employees e
      LEFT JOIN departments d ON d.id = e.departmentId
      LEFT JOIN designations des ON des.id = e.designationId
      WHERE e.status = 'active'
    `;
    let params = [];
    ({ query, params } = appendEmployeeBranchScope(req, "loan", query, params));
    query += " ORDER BY e.employeeId ASC";
    const [employees] = await pool.query(query, params);
    res.json(employees);
  } catch (err) {
    console.error("GET /loan/employees error:", err);
    res.status(500).json({ message: "Failed to fetch loan employees" });
  }
});

// ==============================
// CHECK IF EMPLOYEE HAS ACTIVE LOAN (for deactivation warning)
// ==============================
router.get("/check/:employeeId", async (req, res) => {
  const { employeeId } = req.params; // employees.id (primary key)
  try {
    const [rows] = await pool.query(
      `
      SELECT 
        l.id,
        l.loanID,
        l.loanAmount,
        l.finalAmount,
        l.status,
        (l.finalAmount - IFNULL(SUM(CASE WHEN lp.status = 'paid' THEN lp.payment_amount ELSE 0 END), 0)) AS remainingBalance
      FROM loans l
      LEFT JOIN loan_payments lp ON l.id = lp.loan_id
      WHERE l.employee_id = ? AND l.status IN ('approved', 'pending')
      GROUP BY l.id
      `,
      [employeeId]
    );
    res.json(rows);
  } catch (err) {
    console.error("GET /loan/check/:employeeId error:", err);
    res.status(500).json({ error: "Failed to check employee loans" });
  }
});

router.post("/create-loan", requirePermission("loan", "create"), async (req, res) => {
  const {
    employee_id,
    loanOptionId,
    loanID,
    loanAmount,
    installments,
    interestApplicable,
    interestRateType,
    interestRate,
    monthlyPayment,
    finalAmount,
    requestDate,
    applicableFrom,
    purpose,
    status
  } = req.body;

  const normalizedInterest = normalizeLoanInterestFields(
    interestApplicable,
    interestRateType,
    interestRate
  );

  if (!employee_id || !loanOptionId || !loanID || !loanAmount || !installments) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  try {
    if (!await canAccessEmployeeBranch(pool, req, "loan", employee_id)) {
      return res.status(403).json({ message: "The selected employee is outside your Loan branch access" });
    }
    const [result] = await pool.query(
      `INSERT INTO loans (
        employee_id,
        loanOptionId,
        loanID,
        loanAmount,
        installments,
        interestApplicable,
        interestRateType,
        interestRate,
        monthlyPayment,
        finalAmount,
        requestDate,
        applicableFrom,
        purpose,
        status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employee_id,
        loanOptionId,
        loanID,
        loanAmount,
        installments,
        normalizedInterest.interestApplicable,
        normalizedInterest.interestRateType,
        normalizedInterest.interestRate,
        monthlyPayment,
        finalAmount,
        requestDate,
        applicableFrom,
        purpose,
        status
      ]
    );

    res.status(201).json({
      message: "Loan created successfully",
      id: result.insertId
    });
  } catch (error) {
    console.error("Error creating loan:", error);
    res.status(500).json({ message: "Failed to create loan" });
  }
});

router.put("/:id", requirePermission("loan", "edit"), async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;
  try {
    await pool.query(
      "UPDATE loan_options SET name = ?, updated_at = NOW() WHERE id = ?",
      [name, id]
    );
    res.json({ id, name });
  } catch (err) {
    console.error("PUT /loan_options/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", requirePermission("loan", "delete"), async (req, res) => {
  const { id } = req.params;
  const conn = await pool.getConnection();
  try {
    const [[loan]] = await pool.query("SELECT status FROM loans WHERE id = ?", [id]);
    if (!loan) return res.status(404).json({ error: "Loan not found" });

    await conn.beginTransaction();

    // Delete related loan_payments first (both paid and pending)
    await conn.query("DELETE FROM loan_payments WHERE loan_id = ?", [id]);
    // Delete related loan_installments if table exists
    try {
      await conn.query("DELETE FROM loan_installments WHERE loan_id = ?", [id]);
    } catch (ignore) { }

    await conn.query("DELETE FROM loans WHERE id = ?", [id]);
    await conn.commit();
    res.json({ message: "Loan deleted" });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

//Action (approved or reject) — now permission-gated
router.post("/action/:id", requirePermission("loan", "approve"), async (req, res) => {
  const { id } = req.params;
  const { status, note, approvedBy } = req.body;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (status === "approved") {
      await conn.query(
        `UPDATE loans 
         SET status = 'approved',
             note = ?,
             approved_by = ?,
             approved_at = NOW(),
             remainingBalance = finalAmount,
             totalPaid = 0
         WHERE id = ?`,
        [note, approvedBy, id]
      );
    } else if (status === "rejected") {
      await conn.query(
        `UPDATE loans SET status = 'rejected', note = ?, approved_by = ?, approved_at = NOW() WHERE id = ?`,
        [note, approvedBy, id]
      );
    }

    await conn.commit();
    res.json({ message: `Loan ${status} successfully` });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: "Server error" });
  } finally {
    conn.release();
  }
});

//Update Loan
router.put("/update/:id", async (req, res) => {
  const { id } = req.params;
  const {
    employee_id,
    loanOptionId,
    loanID,
    loanAmount,
    installments,
    interestApplicable,
    interestRateType,
    interestRate,
    monthlyPayment,
    requestDate,
    applicableFrom,
    purpose,
  } = req.body;

  const normalizedInterest = normalizeLoanInterestFields(
    interestApplicable,
    interestRateType,
    interestRate
  );

  if (!employee_id || !loanOptionId || !loanID || !loanAmount || !installments) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  try {
    const [result] = await pool.query(
      `UPDATE loans SET
        employee_id = ?,
        loanOptionId = ?,
        loanID = ?,
        loanAmount = ?,
        installments = ?,
        interestApplicable = ?,
        interestRateType = ?,
        interestRate = ?,
        monthlyPayment = ?,
        requestDate = ?,
        applicableFrom = ?,
        purpose = ?
      WHERE id = ?`,
      [
        employee_id,
        loanOptionId,
        loanID,
        loanAmount,
        installments,
        normalizedInterest.interestApplicable,
        normalizedInterest.interestRateType,
        normalizedInterest.interestRate,
        monthlyPayment,
        requestDate,
        applicableFrom,
        purpose,
        id
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Loan not found" });
    }

    res.json({ message: "Loan updated successfully" });
  } catch (error) {
    console.error("Error updating loan:", error);
    res.status(500).json({ message: "Failed to update loan" });
  }
});

router.get("/loanpayment", async (req, res) => {
  try {
    const [results] = await pool.query(`
      SELECT 
        lp.id,
        e.id AS employee_id,
        e.firstname AS employee_firstname,
        e.lastname AS employee_lastname,
        e.employeeId,
        l.id AS loan_id,
        lp.payment_date,
        lp.payment_amount AS amount,
        lp.month,
        lp.reference_no
      FROM loan_payments lp
      JOIN employees e ON lp.employee_id = e.id
      JOIN loans l ON lp.loan_id = l.id
      WHERE (e.status = 'active' OR e.deactivation_date >= CURDATE())
    `);
    res.json(results);
  } catch (err) {
    console.error("GET /loanpayment error:", err);
    res.status(500).json({ error: err.message });
  }
});

function parseMonthYear(monthStr) {
  const [mon, yr] = monthStr.split(" ");
  return new Date(`${mon} 1, ${yr}`);
}

router.post("/payment/add", authMiddleware, async (req, res) => {
  const {
    loan_id,
    employee_id,
    payment_date,
    payment_amount,
    reference_no,
    remarks,
    month,
    status,
  } = req.body;

  const userRole = req.user?.role || "user";

  try {
    const locked = await isMonthLocked(month);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can add payments." });
    }

    await pool.query(
      `INSERT INTO loan_payments
       (loan_id, employee_id, payment_date, payment_amount, reference_no, remarks, month, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        loan_id,
        employee_id,
        payment_date,
        payment_amount,
        reference_no,
        remarks,
        month,
        status,
      ]
    );

    if (status === "paid") {
      await pool.query(
        `UPDATE loan_payments SET status = 'paid' WHERE loan_id = ? AND month = ?`,
        [loan_id, month]
      );

      await pool.query(
        `UPDATE loans 
         SET remainingBalance = remainingBalance - ?, 
             paid_installments = paid_installments + 1 
         WHERE id = ?`,
        [payment_amount, loan_id]
      );
    }

    if (status === "skipped") {
      await pool.query(
        `UPDATE loan_payments SET status = 'skipped' WHERE loan_id = ? AND month = ?`,
        [loan_id, month]
      );

      const [lastInstallment] = await pool.query(
        `SELECT month, payment_amount FROM loan_payments
         WHERE loan_id = ? ORDER BY STR_TO_DATE(month, '%b %Y') DESC LIMIT 1`,
        [loan_id]
      );

      if (lastInstallment.length) {
        const lastMonthDate = new Date(lastInstallment[0].month + " 01");
        lastMonthDate.setMonth(lastMonthDate.getMonth() + 1);

        const nextMonth = `${lastMonthDate.toLocaleString("default", {
          month: "short",
        })} ${lastMonthDate.getFullYear()}`;

        await pool.query(
          `INSERT INTO loan_payments (loan_id, employee_id, month, payment_amount, status)
           VALUES (?, ?, ?, ?, 'pending')`,
          [loan_id, employee_id, nextMonth, lastInstallment[0].payment_amount]
        );
      }
      await pool.query(
        `UPDATE loans SET skipped_installments = skipped_installments + 1 WHERE id = ?`,
        [loan_id]
      );
    }

    res.json({ success: true, paidMonth: month });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.sqlMessage || "Server error" });
  }
});

router.get("/payment/add:loanId", async (req, res) => {
  const { loanId } = req.params;

  try {
    const [rows] = await pool.query(
      `SELECT id, loan_id, month, payment_amount, status FROM loan_payments WHERE loan_id = ? ORDER BY id ASC`,
      [loanId]
    );

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/payment/add/:paymentId/pay", authMiddleware, async (req, res) => {
  const { paymentId } = req.params;
  const { payment_date, reference_no, remarks, payment_amount, payment_source } = req.body;

  const userRole = req.user?.role || "user";

  try {
    const [[paymentRow]] = await pool.query(
      `SELECT loan_id, month FROM loan_payments WHERE id = ?`,
      [paymentId]
    );

    if (!paymentRow) {
      return res.status(404).json({ message: "Payment not found" });
    }

    if (paymentRow.month) {
      const locked = await isMonthLocked(paymentRow.month);
      if (locked && userRole !== "admin") {
        return res.status(403).json({ error: "This month is locked. Only admin can update payments." });
      }
    }

    await pool.query(
      `UPDATE loan_payments 
       SET status = 'paid', 
           payment_date = ?, 
           reference_no = ?, 
           remarks = ?,
           payment_amount = ?,
           payment_source = ?
       WHERE id = ?`,
      [payment_date, reference_no, remarks, payment_amount, payment_source, paymentId]
    );

    const loanId = paymentRow.loan_id;

    const [[loanCheck]] = await pool.query(
      `
      SELECT 
        l.id, l.installments, l.finalAmount,
        SUM(CASE WHEN p.status = 'paid' THEN 1 ELSE 0 END) AS paidPayments,
        (l.finalAmount - IFNULL(SUM(CASE WHEN p.status = 'paid' THEN p.payment_amount ELSE 0 END),0)) AS remainingBalance
      FROM loans l
      LEFT JOIN loan_payments p ON l.id = p.loan_id
      WHERE l.id = ?
      GROUP BY l.id
      `,
      [loanId]
    );

    if (loanCheck) {
      if (loanCheck.remainingBalance <= 0) {
        await pool.query(`UPDATE loans SET status = 'finished' WHERE id = ?`, [loanId]);
      }
    }

    const [updatedLoans] = await pool.query(`
      SELECT 
        l.id,
        l.loanAmount,
        l.finalAmount,
        l.installments,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeFirstName,
        '' AS employeeLastName,
        e.id AS employeeId,
        l.status,
        IFNULL(lp.totalPaid, 0) AS totalPaid,
        (l.finalAmount - IFNULL(lp.totalPaid, 0)) AS remainingBalance
      FROM loans l
      JOIN employees e ON l.employee_id = e.id
      LEFT JOIN (
        SELECT loan_id, SUM(payment_amount) AS totalPaid
        FROM loan_payments
        WHERE status = 'paid'
        GROUP BY loan_id
      ) lp ON l.id = lp.loan_id
      WHERE l.status = 'approved' OR l.status = 'finished'
      ORDER BY l.created_at DESC
    `);

    res.json({ message: "Payment successful", approvedLoans: updatedLoans });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Database error" });
  }
});

router.post("/payment/record", authMiddleware, async (req, res) => {
  const {
    loan_id,
    payment_date,
    payment_amount,
    reference_no,
    remarks = null,
    payment_source = "Cash"
  } = req.body;

  const userRole = req.user?.role || "user";

  if (!loan_id || !payment_amount || payment_amount <= 0) {
    return res.status(400).json({ message: "Invalid payment data" });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let monthStr = req.body.month;
    if (!monthStr && payment_date) {
      const d = new Date(payment_date);
      if (!isNaN(d.getTime())) {
        monthStr = d.toLocaleString('default', { month: 'short', year: 'numeric' });
      }
    }

    if (monthStr) {
      const locked = await isMonthLocked(monthStr);
      if (locked && userRole !== "admin") {
        await conn.rollback();
        return res.status(403).json({ error: "This month is locked. Only admin can record payments." });
      }
    }

    await conn.query(
      `INSERT INTO loan_payments 
       (loan_id, employee_id, payment_date, payment_amount, reference_no, remarks, payment_source, status, month)
       VALUES (
         ?, 
         (SELECT employee_id FROM loans WHERE id = ?),
         ?, ?, ?, ?, ?, 'paid', ?
       )`,
      [loan_id, loan_id, payment_date, payment_amount, reference_no, remarks, payment_source, monthStr]
    );

    // NOTE: loans.totalPaid / loans.remainingBalance are legacy cached columns.
    // They are still updated here for backward compatibility with any code
    // that reads them directly, but nothing in this router trusts them for
    // display anymore — every endpoint that returns a balance to the UI
    // (GET /, GET /approved, GET /:loanId/payments) now computes it live by
    // summing loan_payments with status = 'paid'. That's what keeps the
    // "Record Loan Payment" view and the "Payment History" view in sync,
    // even if a payment row is later edited, skipped, or removed directly
    // in the database.
    await conn.query(
  `UPDATE loans 
   SET totalPaid = ROUND(totalPaid + ?, 2),
       remainingBalance = ROUND(remainingBalance - ?, 2)
   WHERE id = ?`,
  [payment_amount, payment_amount, loan_id]
);

    const [[loan]] = await conn.query(
      `SELECT 
         (l.finalAmount - IFNULL(SUM(CASE WHEN lp.status = 'paid' THEN lp.payment_amount ELSE 0 END), 0)) AS remainingBalance
       FROM loans l
       LEFT JOIN loan_payments lp ON l.id = lp.loan_id
       WHERE l.id = ?
       GROUP BY l.id`,
      [loan_id]
    );

    if (loan && loan.remainingBalance <= 0) {
      await conn.query(
        `UPDATE loans 
         SET status = 'finished', 
             remainingBalance = 0 
         WHERE id = ?`,
        [loan_id]
      );
    }

    await conn.commit();
    res.json({ message: "Payment recorded successfully" });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: "Payment failed" });
  } finally {
    conn.release();
  }
});

router.post("/payment/add/:installmentId/skip", authMiddleware, async (req, res) => {
  const { installmentId } = req.params;
  const { reference_no } = req.body;

  const userRole = req.user?.role || "user";

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [[installmentCheck]] = await conn.query(
      `SELECT loan_id, amount, month FROM loan_installments WHERE id = ?`,
      [installmentId]
    );

    if (installmentCheck) {
      const locked = await isMonthLocked(installmentCheck.month);
      if (locked && userRole !== "admin") {
        await conn.rollback();
        return res.status(403).json({ error: "This month is locked. Only admin can skip installments." });
      }
    }

    const [result] = await conn.query(
      `UPDATE loan_installments 
       SET skipped = 1,
           updated_at = NOW()
       WHERE id = ? AND skipped = 0 AND paid = 0`,
      [installmentId]
    );

    if (result.affectedRows === 0) {
      throw new Error("Installment not found or already processed");
    }

    const [[installment]] = await conn.query(
      `SELECT loan_id, amount FROM loan_installments WHERE id = ?`,
      [installmentId]
    );

    const [[lastInstallment]] = await conn.query(
      `SELECT month, installment 
       FROM loan_installments 
       WHERE loan_id = ? 
       ORDER BY STR_TO_DATE(month, '%b %Y') DESC LIMIT 1`,
      [installment.loan_id]
    );

    let nextMonthStr = "";
    let nextInstallmentNum = (lastInstallment?.installment || 0) + 1;

    if (lastInstallment) {
      const [mon, yr] = lastInstallment.month.split(" ");
      const dt = new Date(`${mon} 1, ${yr}`);
      dt.setMonth(dt.getMonth() + 1);
      const nextMonthName = dt.toLocaleString("default", { month: "short" });
      nextMonthStr = `${nextMonthName} ${dt.getFullYear()}`;
    }
    await conn.query(
      `INSERT INTO loan_installments
         (loan_id, installment, month, amount, paid, skipped, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, 0, NOW(), NOW())`,
      [installment.loan_id, nextInstallmentNum, nextMonthStr, installment.amount]
    );

    try {
      await conn.query(
        `UPDATE loans SET skipped_installments = skipped_installments + 1 WHERE id = ?`,
        [installment.loan_id]
      );
    } catch (ignore) { }

    await conn.commit();

    res.json({
      success: true,
      message: "Installment skipped successfully",
      skippedMonth: lastInstallment?.month,
      newAddedMonth: nextMonthStr
    });

  } catch (err) {
    await conn.rollback();
    console.error("Skip installment error:", err);
    res.status(500).json({ message: err.message || "Server error" });
  } finally {
    conn.release();
  }
});

// ==============================
// SKIP AN INSTALLMENT MONTH (used from the Installment Status grid)
// Prevents that month's payroll auto-deduction; extends the loan by 1 month
// so the skipped amount is still collected later.
// ==============================
router.post("/:loanId/installments/skip", authMiddleware, async (req, res) => {
  const { loanId } = req.params;
  const { month } = req.body;
  const userRole = req.user?.role || "user";

  if (!month) {
    return res.status(400).json({ message: "month is required" });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const locked = await isMonthLocked(month);
    if (locked && userRole !== "admin") {
      await conn.rollback();
      return res.status(403).json({ error: "This month is locked. Only admin can skip installments." });
    }

    const [[loan]] = await conn.query(
      `SELECT employee_id, monthlyPayment, installments, status FROM loans WHERE id = ?`,
      [loanId]
    );
    if (!loan) {
      await conn.rollback();
      return res.status(404).json({ message: "Loan not found" });
    }
    if (loan.status !== "approved") {
      await conn.rollback();
      return res.status(400).json({ message: "Only approved loans can have installments skipped" });
    }

    const [[existing]] = await conn.query(
      `SELECT id FROM loan_payments WHERE loan_id = ? AND month = ? AND status IN ('paid','skipped')`,
      [loanId, month]
    );
    if (existing) {
      await conn.rollback();
      return res.status(400).json({ message: "This month is already paid or skipped" });
    }

    await conn.query(
      `INSERT INTO loan_payments (loan_id, employee_id, payment_amount, status, month)
       VALUES (?, ?, 0, 'skipped', ?)`,
      [loanId, loan.employee_id, month]
    );

    // Push the skipped installment to the end of the loan by extending its term by 1 month
    await conn.query(`UPDATE loans SET installments = installments + 1 WHERE id = ?`, [loanId]);

    await conn.query(
      `UPDATE loans SET skipped_installments = IFNULL(skipped_installments, 0) + 1 WHERE id = ?`,
      [loanId]
    );

    await conn.commit();
    res.json({
      success: true,
      message: `Installment for ${month} skipped — this month will not be auto-deducted from salary. Loan extended by 1 month.`,
    });
  } catch (err) {
    await conn.rollback();
    console.error("Skip installment (by month) error:", err);
    res.status(500).json({ message: "Server error" });
  } finally {
    conn.release();
  }
});

router.get("/:id/installments", async (req, res) => {
  const { id } = req.params;
  try {
    const [[loan]] = await pool.query(
      `SELECT installments, applicableFrom, monthlyPayment, loanAmount, finalAmount
       FROM loans WHERE id = ?`,
      [id]
    );

    if (!loan) {
      return res.status(404).json({ error: "Loan not found" });
    }

    const [payments] = await pool.query(
      `SELECT payment_amount, month, payment_source, status
       FROM loan_payments 
       WHERE loan_id = ? AND status IN ('paid', 'pending', 'skipped')
       ORDER BY STR_TO_DATE(month, '%b %Y') ASC`,
      [id]
    );

    const skippedMonths = new Set(
      payments.filter((p) => p.status === "skipped").map((p) => p.month)
    );
    const paymentsByMonth = payments.reduce((acc, payment) => {
      if (!payment.month) return acc;
      if (!acc[payment.month]) acc[payment.month] = [];
      acc[payment.month].push(payment);
      return acc;
    }, {});

    const schedule = [];
    const startDate = new Date(loan.applicableFrom);
    const monthlyDue = Number(loan.monthlyPayment);
    // සමහර DB වල loanAmount එක පාවිච්චි කරනවා නම්, finalAmount වෙනුවට loanAmount එක ගන්න
    const totalPrincipal = Number(loan.finalAmount || loan.loanAmount); 
    const totalInstallments = Number(loan.installments);

    const getMonthStr = (d) => d.toLocaleString('default', { month: 'short', year: 'numeric' });

    let accumulatedExpected = 0;

for (let i = 0; i < totalInstallments; i++) {
  const d = new Date(startDate);
  d.setDate(1);
  d.setMonth(d.getMonth() + i);

  const monthStr = getMonthStr(d);
  const isLastInstallment = i === totalInstallments - 1;

  let expectedAmount;

  if (isLastInstallment) {
    // Last installment = exact remaining balance
    expectedAmount = Math.round((totalPrincipal - accumulatedExpected) * 100) / 100;
  } else {
    // Keep all previous installments at 2 decimal places
    expectedAmount = Math.round(monthlyDue * 100) / 100;
    accumulatedExpected = Math.round(
      (accumulatedExpected + expectedAmount) * 100
    ) / 100;
  }

      if (skippedMonths.has(monthStr)) {
        schedule.push({
          installmentNumber: i + 1,
          month: monthStr,
          expectedAmount,
          paidAmount: 0,
          status: 'skipped'
        });
        continue;
      }

      const monthPayments = paymentsByMonth[monthStr] || [];
      const paidAmount = monthPayments
        .filter((p) => p.status === "paid")
        .reduce((sum, p) => sum + Number(p.payment_amount || 0), 0);
      const pendingAmount = monthPayments
        .filter((p) => p.status === "pending")
        .reduce((sum, p) => sum + Number(p.payment_amount || 0), 0);

      let allocated = paidAmount;
      let status = 'pending';

      if (paidAmount > 0) {
        if (paidAmount >= expectedAmount - 0.01) {
          status = 'paid';
        } else {
          status = 'partial';
        }
      } else if (pendingAmount > 0) {
        allocated = pendingAmount;
        status = 'deducted';
      }

      schedule.push({
        installmentNumber: i + 1,
        month: monthStr,
        expectedAmount,
        paidAmount: allocated,
        status: status
      });
    }

    res.json(schedule);

  } catch (err) {
    console.error("GET /:id/installments error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==============================
// GET PAYMENT HISTORY FOR A LOAN
// FIX: totalPaid / remainingBalance are now computed live from
// loan_payments (SUM of status='paid' rows) instead of reading the
// loans.totalPaid / loans.remainingBalance cached columns. Those columns
// are incremented manually elsewhere and can drift out of sync with the
// actual payment rows (e.g. a payment edited or removed directly in the
// DB). Computing live here matches exactly what GET /, GET /approved and
// the "Record Loan Payment" summary already do, so both modals now always
// agree.
// ==============================
router.get("/:loanId/payments", async (req, res) => {
  const { loanId } = req.params;
  try {
    const [payments] = await pool.query(`
      SELECT 
        id,
        payment_date,
        payment_amount,
        reference_no,
        remarks,
        payment_source,
        month,
        status
      FROM loan_payments 
      WHERE loan_id = ? AND status IN ('paid', 'pending')
      ORDER BY STR_TO_DATE(month, '%b %Y') DESC, payment_date DESC, id DESC
    `, [loanId]);

    const [[loan]] = await pool.query(`
      SELECT 
        l.loanID,
        l.loanAmount,
        l.finalAmount,
        l.monthlyPayment,
        l.applicableFrom,
        l.status,
        IFNULL(SUM(CASE WHEN lp.status = 'paid' THEN lp.payment_amount ELSE 0 END), 0) AS totalPaid,
        (l.finalAmount - IFNULL(SUM(CASE WHEN lp.status = 'paid' THEN lp.payment_amount ELSE 0 END), 0)) AS remainingBalance
      FROM loans l
      LEFT JOIN loan_payments lp ON l.id = lp.loan_id
      WHERE l.id = ?
      GROUP BY l.id
    `, [loanId]);

    res.json({ payments, loan });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
