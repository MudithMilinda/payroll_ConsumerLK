const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { isMonthLocked } = require("../utils/checkPayrolllock");
const authMiddleware = require("../middleware/authMiddleware");

router.use(authMiddleware);

router.get("/loan", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT l.loanID, e.firstname, e.lastname, l.loanAmount, l.monthlyPayment, l.status
      FROM loans l
      JOIN employees e ON l.employeeId = e.id
    `);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Loan Report");

    worksheet.columns = [
      { header: "Loan ID", key: "loanID", width: 15 },
      { header: "Employee", key: "employee", width: 25 },
      { header: "Loan Amount", key: "loanAmount", width: 15 },
      { header: "Monthly Payment", key: "monthlyPayment", width: 18 },
      { header: "Status", key: "status", width: 15 },
    ];

    rows.forEach(row => {
      worksheet.addRow({
        loanID: row.loanID,
        employee: `${row.firstname} ${row.lastname}`,
        loanAmount: row.loanAmount,
        monthlyPayment: row.monthlyPayment,
        status: row.status,
      });
    });

    res.setHeader(
      "Content-Disposition",
      "attachment; filename=loan_report.xlsx"
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error("Loan Report Error:", error);
    res.status(500).send("Error generating loan report");
  }
});

router.get("/paysheet", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT e.firstname, e.lastname, p.month, p.year, p.net_salary
      FROM payslips p
      JOIN employees e ON e.id = p.employee_id
    `);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Paysheet Report");

    worksheet.columns = [
      { header: "Employee", key: "employee", width: 25 },
      { header: "Month", key: "month", width: 15 },
      { header: "Year", key: "year", width: 10 },
      { header: "Net Salary", key: "net_salary", width: 15 },
    ];

    rows.forEach(row => {
      worksheet.addRow({
        employee: `${row.firstname} ${row.lastname}`,
        month: row.month,
        year: row.year,
        net_salary: row.net_salary,
      });
    });

    res.setHeader(
      "Content-Disposition",
      "attachment; filename=paysheet_report.xlsx"
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error("Paysheet Report Error:", error);
    res.status(500).send("Error generating paysheet report");
  }
});
module.exports = router;
