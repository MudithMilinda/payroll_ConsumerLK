const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { getSignedUrlForKey } = require("../utils/s3Utils");
const { sendEmail } = require("../services/emailService");
const PDFDocument = require('pdfkit');
const https = require('https');

const cleanEnvVar = (val) => {
  if (!val) return "";
  return String(val).replace(/^['"]|['"]$/g, "").trim();
};

router.post("/send-emails", async (req, res) => {
  const { employeeIds, salaryIds, month, year, senderEmail, senderName } = req.body;
  if ((!employeeIds || employeeIds.length === 0) && (!salaryIds || salaryIds.length === 0)) {
    return res.status(400).json({ error: "No records selected" });
  }

  try {
    const targetMonth = `${year}-${String(month).padStart(2, '0')}`;
    const [rows] = await pool.query(`
      SELECT 
        ms.id,
        ms.employee_id,
        e.employeeId AS employeeCode,
        e.title,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeName,
        e.firstName,
        e.lastName,
        e.email,
        e.epfNo,
        ms.month,
        ms.year,
        ms.basic_salary AS basic_salary,
        ms.net_pay AS net_pay,
        ms.tax_amount AS tax_amount,
        ms.total_deductions AS total_deductions,
        ms.total_allowances AS total_allowances,
        ms.status,
        ms.allowances_details,
        ms.deductions_details,
        ms.worked_days,
        (SELECT COUNT(DISTINCT DATE(a.date))
         FROM attendance a
         WHERE a.employee_id = ms.employee_id
           AND a.is_absent = 0
           AND a.date BETWEEN (
             CASE
               WHEN cs.salary_start_day IS NULL OR cs.salary_end_day IS NULL THEN ms.month_year
               WHEN cs.salary_start_day <= cs.salary_end_day THEN
                 DATE_ADD(ms.month_year, INTERVAL LEAST(cs.salary_start_day, DAY(LAST_DAY(ms.month_year))) - 1 DAY)
               ELSE
                 DATE_ADD(
                   DATE_SUB(ms.month_year, INTERVAL 1 MONTH),
                   INTERVAL LEAST(
                     cs.salary_start_day,
                     DAY(LAST_DAY(DATE_SUB(ms.month_year, INTERVAL 1 MONTH)))
                   ) - 1 DAY
                 )
             END
           ) AND (
             CASE
               WHEN cs.salary_start_day IS NULL OR cs.salary_end_day IS NULL THEN LAST_DAY(ms.month_year)
               ELSE
                 DATE_ADD(ms.month_year, INTERVAL LEAST(cs.salary_end_day, DAY(LAST_DAY(ms.month_year))) - 1 DAY)
             END
           )
        ) AS totalWorkedDays,
        ms.total_days AS totalDaysPeriod,
        ms.shifts_worked AS shiftsWorked,
        d.name AS department,
        e.departmentId,
        des.name AS designation,
        ec.epf_employer AS epf_employer,
        ec.etf_employer AS etf_employer,
        ec.worked_days AS epf_worked_days,
        COALESCE((
          SELECT COALESCE(adts.sunday_shifts, 0) + COALESCE(adts.holiday_shifts, 0)
          FROM attendance_day_type_summary adts
          WHERE adts.employee_id = ms.employee_id
            AND adts.period_start = (
              CASE
                WHEN cs.salary_start_day IS NULL OR cs.salary_end_day IS NULL THEN ms.month_year
                WHEN cs.salary_start_day <= cs.salary_end_day THEN
                  DATE_ADD(ms.month_year, INTERVAL LEAST(cs.salary_start_day, DAY(LAST_DAY(ms.month_year))) - 1 DAY)
                ELSE
                  DATE_ADD(
                    DATE_SUB(ms.month_year, INTERVAL 1 MONTH),
                    INTERVAL LEAST(
                      cs.salary_start_day,
                      DAY(LAST_DAY(DATE_SUB(ms.month_year, INTERVAL 1 MONTH)))
                    ) - 1 DAY
                  )
              END
            )
            AND adts.period_end = (
              CASE
                WHEN cs.salary_start_day IS NULL OR cs.salary_end_day IS NULL THEN LAST_DAY(ms.month_year)
                ELSE
                  DATE_ADD(ms.month_year, INTERVAL LEAST(cs.salary_end_day, DAY(LAST_DAY(ms.month_year))) - 1 DAY)
              END
            )
          LIMIT 1
        ), 0) AS otDays
      FROM monthly_salaries ms
      JOIN employees e ON ms.employee_id = e.id
      LEFT JOIN departments d ON e.departmentId = d.id
      LEFT JOIN designations des ON e.designationId = des.id
      LEFT JOIN epf_etf_contributions ec
        ON ec.employee_id = ms.employee_id
        AND ec.month = ms.month
        AND ec.year = ms.year
      LEFT JOIN (
        SELECT salary_start_day, salary_end_day
        FROM company_settings
        ORDER BY id DESC
        LIMIT 1
      ) cs ON 1 = 1
      WHERE ${salaryIds && salaryIds.length > 0 ? "ms.id IN (?)" : "ms.employee_id IN (?) AND ms.month_year LIKE ?"}
    `, salaryIds && salaryIds.length > 0 ? [salaryIds] : [employeeIds, `${targetMonth}%`]);

    if (rows.length === 0) return res.status(404).json({ error: "No paysheet data found for selected employees" });

    const [company] = await pool.query("SELECT * FROM company_settings LIMIT 1");
    const companySettings = company[0] || {};
    const companyName = companySettings.name || "Our Company";

    // Pre-fetch the company logo buffer once to minimize AWS S3 requests
    const fetchImageBuffer = (url) => {
      return new Promise((resolve, reject) => {
        https.get(url, (res) => {
          if (res.statusCode !== 200) {
            reject(new Error(`Failed to get image, status code: ${res.statusCode}`));
            return;
          }
          const data = [];
          res.on('data', (chunk) => data.push(chunk));
          res.on('end', () => resolve(Buffer.concat(data)));
        }).on('error', (err) => reject(err));
      });
    };

    let logoBuffer = null;
    if (companySettings.logo) {
      try {
        const s3Key = companySettings.logo.replace(`https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`, "");
        const signedUrl = await getSignedUrlForKey(s3Key);
        logoBuffer = await fetchImageBuffer(signedUrl);
      } catch (err) {
        console.error("Failed to pre-fetch company logo buffer for emails:", err);
      }
    }

    const fromAddress = cleanEnvVar(process.env.EMAIL_FROM_ADDRESS);
    const baseSubject = process.env.EMAIL_SUBJECT ;
    const baseBody = process.env.EMAIL_BODY ;

    let successList = [];
    let failedList = [];

    const monthsList = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const monthName = monthsList[Number(month) - 1] || month;

    for (const row of rows) {
      if (!row.email || row.email.trim() === "") {
        failedList.push({
          employeeCode: row.employeeCode,
          name: `${row.firstName} ${row.lastName}`,
          email: "No Email Provided",
          reason: "Email field is empty in database"
        });
        continue;
      }

      try {
        const titlePrefix = row.title ? `${row.title} ` : "";
        const fullNameWithTitle = `${titlePrefix}${row.employeeName}`;

        const subject = baseSubject
          .replace(/{{MONTH}}/g, `${monthName} ${year}`)
          .replace(/{{FIRST_NAME}}/g, row.firstName)
          .replace(/{{FULL_NAME}}/g, fullNameWithTitle)
          .replace(/{{EPF_NO}}/g, row.epfNo || "-")
          .replace(/{{COMPANY_NAME}}/g, companyName);
        const body = baseBody
          .replace(/{{MONTH}}/g, `${monthName} ${year}`)
          .replace(/{{FIRST_NAME}}/g, row.firstName)
          .replace(/{{FULL_NAME}}/g, fullNameWithTitle)
          .replace(/{{EPF_NO}}/g, row.epfNo || "-")
          .replace(/{{COMPANY_NAME}}/g, companyName)
          .replace(/\\n/g, '\n');

        // Parse allowances and deductions
        let allowancesList = [];
        let deductionsList = [];
        try {
          allowancesList = typeof row.allowances_details === 'string' ? JSON.parse(row.allowances_details) : (row.allowances_details || []);
          deductionsList = typeof row.deductions_details === 'string' ? JSON.parse(row.deductions_details) : (row.deductions_details || []);
        } catch (e) {
          console.error("JSON parse error for allowances/deductions:", e);
        }

        // Generate A4 PDF matching handleBulkPrint
        const doc = new PDFDocument({ size: 'A4', margin: 50 });
        let buffers = [];
        doc.on('data', buffers.push.bind(buffers));

        const formatCurrency = (amount) =>
          Number(amount || 0).toLocaleString("en-LK", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          });

        const basicSalary = Number(row.basic_salary) || 0;
        const totalAllowances = Number(row.total_allowances) || 0;
        const totalDeductions = Number(row.total_deductions) || 0;
        const taxAmount = Number(row.tax_amount) || 0;
        const grossAllowance = basicSalary + totalAllowances;
        const netPay = Number(row.net_pay) || 0;

        const totalWorkedDays = row.totalWorkedDays != null ? Number(row.totalWorkedDays) : null;
        const otDays = Number(row.otDays) || 0;
        const normalWorkedDays = totalWorkedDays != null ? Math.max(0, totalWorkedDays - otDays) : null;
        const workedDays = row.epf_worked_days != null ? Number(row.epf_worked_days) : normalWorkedDays;

        // --- PDF DRAWING (1-to-1 handleBulkPrint replication) ---
        
        // Header logo box
        if (logoBuffer) {
          try {
            doc.image(logoBuffer, 50, 50, { fit: [80, 80] });
            doc.rect(50, 50, 80, 80).strokeColor('#cccccc').lineWidth(1).stroke();
          } catch (err) {
            console.error("Error embedding company logo inside PDFKit:", err);
            doc.rect(50, 50, 80, 80).strokeColor('#cccccc').lineWidth(1).stroke();
            doc.fontSize(10).font('Helvetica-Bold').fillColor('#666666').text("LOGO", 50, 85, { width: 80, align: 'center' });
          }
        } else {
          doc.rect(50, 50, 80, 80).strokeColor('#cccccc').lineWidth(1).stroke();
          doc.fontSize(10).font('Helvetica-Bold').fillColor('#666666').text("LOGO", 50, 85, { width: 80, align: 'center' });
        }

        // Company Details
        doc.fontSize(18).font('Helvetica-Bold').fillColor('#000000').text(companyName.toUpperCase(), 150, 50);
        doc.fontSize(11).font('Helvetica').text("Employee Pay Slip", 150, 75);
        doc.text(`For the Month of ${monthName} - ${year}`, 150, 92);

        // Header Section Underline
        doc.moveTo(50, 145).lineTo(545, 145).strokeColor('#000000').lineWidth(1).stroke();

        // Employee Info Section
        let infoY = 160;
        doc.fontSize(10).font('Helvetica').fillColor('#000000');
        
        doc.text("Employee No", 50, infoY);
        doc.text(`: ${row.employeeCode || "000000"}`, 160, infoY);
        infoY += 16;

        doc.text("Employee Name", 50, infoY);
        doc.text(`: ${row.firstName} ${row.lastName}`, 160, infoY);
        infoY += 16;

        doc.text("Designation", 50, infoY);
        doc.text(`: ${row.designation || "-"}`, 160, infoY);

        // Divider
        doc.moveTo(50, 215).lineTo(545, 215).strokeColor('#000000').lineWidth(1).stroke();

        // Description / Rs. Headers
        doc.fontSize(10).font('Helvetica-Bold').text("Description", 50, 222);
        doc.text("Rs.", 450, 222, { width: 95, align: 'right' });

        let currentY = 240;

        // Earnings Section
        doc.fontSize(10).font('Helvetica-Bold').text("Earnings", 50, currentY);
        currentY += 16;

        doc.font('Helvetica').text("Basic Salary", 50, currentY);
        doc.text(formatCurrency(basicSalary), 450, currentY, { width: 95, align: 'right' });
        currentY += 15;

        allowancesList.forEach((a) => {
          doc.text(a.type, 50, currentY);
          doc.text(formatCurrency(a.amount), 450, currentY, { width: 95, align: 'right' });
          currentY += 15;
        });

        doc.text("Total Allowance", 50, currentY);
        doc.text(formatCurrency(totalAllowances), 450, currentY, { width: 95, align: 'right' });
        currentY += 18;

        doc.moveTo(50, currentY).lineTo(545, currentY).strokeColor('#000000').lineWidth(0.5).stroke();
        currentY += 6;

        // Gross Allowance
        doc.font('Helvetica-Bold').text("Gross Allowance", 50, currentY);
        doc.text(formatCurrency(grossAllowance), 450, currentY, { width: 95, align: 'right' });
        currentY += 18;

        doc.moveTo(50, currentY).lineTo(545, currentY).strokeColor('#000000').lineWidth(1).stroke();
        currentY += 16;

        // Deductions Section
        doc.fontSize(10).font('Helvetica-Bold').text("Deductions", 50, currentY);
        currentY += 16;

        doc.font('Helvetica');
        let hasDeductions = false;

        if (taxAmount > 0) {
          doc.text("APIT Tax", 50, currentY);
          doc.text(formatCurrency(taxAmount), 450, currentY, { width: 95, align: 'right' });
          currentY += 15;
          hasDeductions = true;
        }

        deductionsList.forEach((d) => {
          doc.text(d.type, 50, currentY);
          doc.text(formatCurrency(d.amount), 450, currentY, { width: 95, align: 'right' });
          currentY += 15;
          hasDeductions = true;
        });

        if (!hasDeductions) {
          doc.text("-", 50, currentY);
          doc.text("0.00", 450, currentY, { width: 95, align: 'right' });
          currentY += 15;
        }

        doc.text("Total Deduction", 50, currentY);
        doc.text(formatCurrency(totalDeductions), 450, currentY, { width: 95, align: 'right' });
        currentY += 18;

        // Net Salary Box (Double top and bottom borders)
        doc.moveTo(50, currentY).lineTo(545, currentY).strokeColor('#000000').lineWidth(1).stroke();
        doc.moveTo(50, currentY + 2).lineTo(545, currentY + 2).strokeColor('#000000').lineWidth(1).stroke();
        currentY += 8;

        doc.font('Helvetica-Bold').fontSize(11).text("Net Salary", 50, currentY);
        doc.text(formatCurrency(netPay), 450, currentY, { width: 95, align: 'right' });
        currentY += 16;

        doc.moveTo(50, currentY).lineTo(545, currentY).strokeColor('#000000').lineWidth(1).stroke();
        doc.moveTo(50, currentY + 2).lineTo(545, currentY + 2).strokeColor('#000000').lineWidth(1).stroke();
        currentY += 20;

        // Attendance Box
        doc.fontSize(9).font('Helvetica').fillColor('#000000');
        doc.text("No of Normal working Days / Shift Count", 50, currentY);
        doc.text(workedDays != null ? Number(workedDays).toFixed(2) : "-", 450, currentY, { width: 95, align: 'right' });
        currentY += 15;

        doc.moveTo(50, currentY).lineTo(545, currentY).strokeColor('#000000').lineWidth(0.5).stroke();
        currentY += 6;

        doc.text("No of OT working Days / Shift Count", 50, currentY);
        doc.text(otDays != null ? Number(otDays).toFixed(2) : "-", 450, currentY, { width: 95, align: 'right' });
        currentY += 18;

        doc.moveTo(50, currentY).lineTo(545, currentY).strokeColor('#000000').lineWidth(1.5).stroke();
        currentY += 15;

        // Company Contribution Section
        doc.fontSize(10).font('Helvetica-Bold').text("Company Contribution", 50, currentY);
        doc.moveTo(50, currentY + 12).lineTo(150, currentY + 12).strokeColor('#000000').lineWidth(1).stroke();
        currentY += 18;

        const startContY = currentY;

        doc.font('Helvetica').fontSize(9);
        doc.text("EPF 12%", 50, currentY);
        doc.text(`: ${formatCurrency(row.epf_employer || basicSalary * 0.12)}`, 425, currentY);
        currentY += 15;

        doc.text("ETF 3%", 50, currentY);
        doc.text(`: ${formatCurrency(row.etf_employer || basicSalary * 0.03)}`, 425, currentY);
        currentY += 15;

        const endContY = currentY;

        // Draw vertical split line for Company Contribution (border-left style)
        doc.moveTo(395, startContY - 2).lineTo(395, endContY - 2).strokeColor('#000000').lineWidth(1).stroke();

        // 50px distance before Signatures
        currentY += 50;

        // Signatures
        doc.moveTo(50, currentY).lineTo(250, currentY).strokeColor('#000000').lineWidth(1).stroke();
        doc.fontSize(9).text("Employee Signature", 50, currentY + 5, { width: 200, align: 'center' });

        doc.moveTo(345, currentY).lineTo(545, currentY).strokeColor('#000000').lineWidth(1).stroke();
        doc.text("Authorized Signatory", 345, currentY + 5, { width: 200, align: 'center' });

        doc.end();

        const pdfBuffer = await new Promise((resolve) => {
          doc.on('end', () => {
            resolve(Buffer.concat(buffers));
          });
        });

        // Construct custom From field to show the custom name cleanly
        let customFrom = fromAddress;
        if (senderName && senderName.trim() !== "") {
          customFrom = `${senderName} <${fromAddress}>`;
        } else if (companyName && companyName.trim() !== "") {
          customFrom = `${companyName} <${fromAddress}>`;
        }

        // Send Email using abstracted email service
        try {
          await sendEmail({
            from: customFrom,
            to: row.email,
            subject: subject,
            text: body,
            replyTo: (senderEmail && senderEmail.trim() !== "") ? senderEmail : undefined,
            attachments: [
              {
                filename: `Payslip_${row.employeeCode}_${targetMonth}.pdf`,
                content: pdfBuffer // Raw buffer passed, service handles conversion if needed
              }
            ]
          });

          successList.push({
            employeeCode: row.employeeCode,
            name: `${row.firstName} ${row.lastName}`,
            email: row.email
          });
        } catch (mailError) {
          console.error("Email delivery failed for", row.email, mailError);
          failedList.push({
            employeeCode: row.employeeCode,
            name: `${row.firstName} ${row.lastName}`,
            email: row.email,
            reason: mailError.message || "Email Delivery Error"
          });
        }

        await new Promise(resolve => setTimeout(resolve, 200));

      } catch (innerError) {
        console.error(`Crash error for ${row.email}:`, innerError);
        failedList.push({
          employeeCode: row.employeeCode,
          name: `${row.firstName} ${row.lastName}`,
          email: row.email,
          reason: "Internal server processing error"
        });
      }
    }

    res.json({
      message: "Process completed",
      summary: {
        totalSelected: rows.length,
        successCount: successList.length,
        failedCount: failedList.length
      },
      successList: successList,
      failedList: failedList
    });

  } catch (error) {
    console.error("Email send error:", error);
    res.status(500).json({ error: "Failed to send emails due to server error" });
  }
});

module.exports = router;
