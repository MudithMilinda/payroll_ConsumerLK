import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Card, CardContent } from "components/ui/Card";
import { Badge } from "components/ui/Badge";
import { Printer, ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import { ColumnSelector } from "components/ui/ColumnSelector";

const PaysheetReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();
  const [orientation, setOrientation] = useState("portrait");
  const [selectedEmployees, setSelectedEmployees] = useState([]);
  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "123 Business St, City, Country" });
  const [paysheetData, setPaysheetData] = useState([]);
  const [error, setError] = useState(null);
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [salaryPeriod, setSalaryPeriod] = useState(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const allColumns = [
    { key: "index", label: "#", defaultVisible: true, wch: 6 },
    { key: "employeeId", label: "Employee ID", defaultVisible: true, wch: 12 },
    { key: "name", label: "Name", defaultVisible: true, wch: 25 },
    { key: "designation", label: "Designation", defaultVisible: true, wch: 20 },
    { key: "department", label: "Department", defaultVisible: true, wch: 20 },
    { key: "basicSalary", label: "Basic Salary", defaultVisible: true, wch: 15 },
    { key: "totalAllowances", label: "Total Allowances", defaultVisible: true, wch: 15 },
    { key: "grossSalary", label: "Gross Salary", defaultVisible: true, wch: 15 },
    { key: "totalDeductions", label: "Total Deductions", defaultVisible: true, wch: 15 },
    { key: "netSalary", label: "Net Salary", defaultVisible: true, wch: 15 },
    { key: "status", label: "Status", defaultVisible: true, wch: 12 }
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_paysheet");
    return saved ? JSON.parse(saved) : allColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_paysheet", JSON.stringify(visibleColumnKeys));
  }, [visibleColumnKeys]);

  // Fetch company settings and paysheet data
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        // Fetch current salary period
        const periodRes = await axios.get("/company/salary-period-current");
        const periodData = periodRes.data.data;
        setSalaryPeriod(periodData);
        if (periodData) {
          setMonth(periodData.month);
          setYear(periodData.year);
          setFromDate(periodData.period_start);
          setToDate(periodData.period_end);
        }

        // Fetch company settings from the company-settings endpoint
        const settingsResponse = await axios.get("/company-settings");
        // The /company-settings route returns { data: company } with a signed logo URL
        setCompanySettings(settingsResponse.data.data || settingsResponse.data);
      } catch (err) {
        console.error("Failed to fetch initial data:", err);
      }
    };
    fetchInitialData();
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Check if current selection matches salary cycle
        const isSalaryCycle = salaryPeriod && month === salaryPeriod.month && year === salaryPeriod.year;

        // Fetch paysheet data — backend requires dateFrom/dateTo
        // When not in salary cycle, fall back to the calendar month range
        const calFrom = `${year}-${String(month).padStart(2, "0")}-01`;
        const calTo = new Date(year, month, 0).toISOString().split("T")[0]; // last day of month
        const paysheetResponse = await axios.get("/paysheet", {
          params: {
            dateFrom: isSalaryCycle ? fromDate : calFrom,
            dateTo: isSalaryCycle ? toDate : calTo,
          }
        });
        // Response shape: { employees: [...], companySettings: {...} }
        const responseData = paysheetResponse.data;
        if (responseData && responseData.employees) {
          setPaysheetData(responseData.employees);
          // Also update companySettings if provided (includes signed logo URL)
          if (responseData.companySettings) {
            setCompanySettings(responseData.companySettings);
          }
        } else {
          setPaysheetData(responseData || []);
        }
      } catch (err) {
        console.error("Failed to fetch paysheet data:", err);
        setError("Failed to load data. Please try again.");
      }
    };
    if (month && year) {
      fetchData();
    }
  }, [month, year, salaryPeriod, fromDate, toDate]);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Paysheet_Report_${year}-${month.toString().padStart(2, "0")}`,
    pageStyle: `
      @page { 
        size: A4 ${orientation}; 
        margin: ${orientation === "portrait" ? "20mm" : "15mm"}; 
      }
      @media print {
        body { 
          -webkit-print-color-adjust: exact; 
          print-color-adjust: exact; 
          font-size: 6pt;
          line-height: 1.2;
          color: #000 !important;
        }
        .no-print { 
          display: none !important; 
        }
        table { 
          page-break-inside: auto; 
          width: 100%;
          border-collapse: collapse;
        }
        th, td { 
          border: 1px solid #000 !important;
          padding: ${orientation === "portrait" ? "6px" : "4px"};
        }
        th {
          background-color: #f5f5f5 !important;
          color: #000 !important;
        }
        tr { 
          page-break-inside: avoid; 
          page-break-after: auto; 
        }
        thead { 
          display: table-header-group; 
        }
        .card-grid {
          page-break-before: ${orientation === "portrait" ? "always" : "auto"};
          margin-top: ${orientation === "portrait" ? "20mm" : "15mm"};
        }
        .footer {
          position: running(footer);
          width: 100%;
          text-align: center;
          font-size: 6pt;
          color: #333 !important;
        }
        .text-red-600 { color: #000 !important; font-weight: bold; }
        .text-green-600 { color: #000 !important; font-weight: bold; }
        @page {
          @bottom-center {
            content: element(footer);
          }
        }
      }
    `,
    onPrintError: () => {
      setError("Failed to initiate printing. Please ensure the content is loaded and try again.");
    },
  });

  const handleExportExcel = () => {
    if (filteredPaysheetData.length === 0) {
      alert("No data to export!");
      return;
    }

    const activeCols = allColumns.filter(c => visibleColumnKeys.includes(c.key));
    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";

    const headerInfo = [
      [{ v: companyName, s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } } }],
      [{ v: "PAYSHEET REPORT", s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }],
      [{ v: `Period: ${currentMonth}`, s: { font: { italic: true }, alignment: { horizontal: "center" } } }],
      [],
    ];

    const excelRows = filteredPaysheetData.map((employee, idx) => {
      const totals = calculateTotals(employee);
      const row = {};
      activeCols.forEach(col => {
        if (col.key === "index") row[col.label] = idx + 1;
        else if (col.key === "employeeId") row[col.label] = employee.employeeCode || "—";
        else if (col.key === "name") row[col.label] = employee.name;
        else if (col.key === "designation") row[col.label] = employee.designation;
        else if (col.key === "department") row[col.label] = employee.department;
        else if (col.key === "basicSalary") row[col.label] = Number(employee.basicSalary);
        else if (col.key === "totalAllowances") row[col.label] = Number(totals.totalAllowances);
        else if (col.key === "grossSalary") row[col.label] = Number(totals.grossSalary);
        else if (col.key === "totalDeductions") row[col.label] = Number(totals.totalDeductions);
        else if (col.key === "netSalary") row[col.label] = Number(totals.netSalary);
        else if (col.key === "status") row[col.label] = employee.status || "Pending";
      });
      return row;
    });

    const grandTotalRow = {};
    activeCols.forEach((col, cIdx) => {
      if (cIdx === 0) {
        grandTotalRow[col.label] = { v: "TOTAL", s: { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key === "employeeId" || col.key === "name" || col.key === "designation" || col.key === "department") {
        grandTotalRow[col.label] = { v: "", s: { fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key === "basicSalary") {
        const sum = filteredPaysheetData.reduce((s, e) => s + e.basicSalary, 0);
        grandTotalRow[col.label] = { v: Number(sum), s: { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key === "totalAllowances") {
        const sum = filteredPaysheetData.reduce((s, e) => s + calculateTotals(e).totalAllowances, 0);
        grandTotalRow[col.label] = { v: Number(sum), s: { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key === "grossSalary") {
        const sum = filteredPaysheetData.reduce((s, e) => s + calculateTotals(e).grossSalary, 0);
        grandTotalRow[col.label] = { v: Number(sum), s: { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key === "totalDeductions") {
        const sum = filteredPaysheetData.reduce((s, e) => s + calculateTotals(e).totalDeductions, 0);
        grandTotalRow[col.label] = { v: Number(sum), s: { font: { bold: true }, fill: { fgColor: { rgb: "FEE2E2" } } } };
      } else if (col.key === "netSalary") {
        const sum = filteredPaysheetData.reduce((s, e) => s + calculateTotals(e).netSalary, 0);
        grandTotalRow[col.label] = { v: Number(sum), s: { font: { bold: true }, fill: { fgColor: { rgb: "DCFCE7" } } } };
      }
    });

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(headerInfo);

    const lastColIndex = activeCols.length - 1;
    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIndex } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIndex } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIndex } },
    ];

    XLSX.utils.sheet_add_json(worksheet, excelRows, { origin: "A5", skipHeader: false });
    worksheet["!cols"] = activeCols.map(c => ({ wch: c.wch }));

    const range = XLSX.utils.decode_range(worksheet["!ref"]);
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const cellRef = XLSX.utils.encode_cell({ r: 4, c: C });
      if (!worksheet[cellRef]) continue;
      worksheet[cellRef].s = {
        font: { bold: true, color: { rgb: "FFFFFF" } },
        fill: { fgColor: { rgb: "334155" } },
        alignment: { horizontal: "center", vertical: "center" },
        border: { bottom: { style: "thin", color: { rgb: "000000" } } }
      };
    }

    XLSX.utils.sheet_add_json(worksheet, [grandTotalRow], { origin: -1, skipHeader: true });

    XLSX.utils.book_append_sheet(workbook, worksheet, "Paysheet");
    XLSX.writeFile(workbook, `Paysheet_Report_${year}_${month}.xlsx`);
  };

  const calculateTotals = (employee) => {
    const totalAllowances = employee.totalAllowances || Object.values(employee.allowances).reduce((sum, v) => sum + v, 0);
    const totalDeductions = employee.totalDeductions || Object.values(employee.deductions).reduce((sum, v) => sum + v, 0);
    const grossSalary = employee.basicSalary + totalAllowances;
    const netSalary = employee.netPay || grossSalary - totalDeductions;
    return { totalAllowances, totalDeductions, grossSalary, netSalary };
  };

  const currentDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const currentMonth = new Date(year, month - 1).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
  });

  const handleSelectEmployee = (employeeId) => {
    setSelectedEmployees((prev) =>
      prev.includes(employeeId)
        ? prev.filter((id) => id !== employeeId)
        : [...prev, employeeId]
    );
  };

  const handleSelectAll = () => {
    if (selectedEmployees.length === paysheetData.length) {
      setSelectedEmployees([]);
    } else {
      setSelectedEmployees(paysheetData.map((emp) => emp.id));
    }
  };

  const filteredPaysheetData = (selectedEmployees.length
    ? paysheetData.filter((emp) => selectedEmployees.includes(emp.id))
    : paysheetData
  ).filter((emp) => {
    if (statusFilter === "all") return true;
    const st = (emp.status || "Pending").toLowerCase();
    if (statusFilter === "Paid") return st === "paid";
    if (statusFilter === "Pending") return st === "pending" || st === "unpaid";
    return true;
  });

  return (
    <div className="min-h-screen bg-background">
      {/* Top Controls - hidden when printing */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between p-6 border-b no-print">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <Button onClick={() => navigate(-1)} variant="outline" size="sm" className="flex items-center gap-2 w-fit">
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </Button>
          <h1 className="text-xl font-bold">Paysheet Report - {currentMonth}</h1>
          {salaryPeriod && month === salaryPeriod.month && year === salaryPeriod.year && (
            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 w-fit">
              Salary Period: {salaryPeriod.period_start} to {salaryPeriod.period_end}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="p-2 text-sm border rounded"
          >
            {[...Array(12)].map((_, i) => (
              <option key={i + 1} value={i + 1}>
                {new Date(0, i).toLocaleString("en", { month: "long" })}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="p-2 text-sm border rounded"
          >
            {[...Array(5)].map((_, i) => {
              const y = new Date().getFullYear() - i;
              return <option key={y} value={y}>{y}</option>;
            })}
          </select>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSelectAll}
            className="flex items-center gap-2"
          >
            <span>{selectedEmployees.length === paysheetData.length ? "Deselect All" : "Select All"}</span>
          </Button>
          <select
            value={orientation}
            onChange={(e) => setOrientation(e.target.value)}
            className="p-2 text-sm border rounded"
          >
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="p-2 text-sm border rounded bg-background"
          >
            <option value="all">All Salaries</option>
            <option value="Paid">Paid Salary</option>
            <option value="Pending">Unpaid Salary</option>
          </select>
          <ColumnSelector columns={allColumns} visibleKeys={visibleColumnKeys} onChange={setVisibleColumnKeys} />
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 flex items-center gap-2"
          >
            <span>Export Excel</span>
          </Button>
          <Button variant="default" size="sm" onClick={handlePrint} className="flex items-center gap-2">
            <Printer className="w-4 h-4" />
            <span>Print {selectedEmployees.length ? `Selected (${selectedEmployees.length})` : "All"}</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-4 text-red-600 no-print">{error}</div>
      )}

      <div ref={printRef} className="p-8 bg-white">

        <div className="mb-8 text-center">
          {companySettings?.logo && (
            <div className="flex justify-center mb-3">
              <img
                src={companySettings.logo}
                alt="Company Logo"
                className="h-16 object-contain"
              />
            </div>
          )}
          <h1 className="text-3xl font-bold">{companySettings?.name}</h1>
          <p className="text-sm text-muted-foreground">{companySettings?.address}</p>
          <p className="text-lg text-muted-foreground">Monthly Paysheet Report</p>
          <p className="text-base text-muted-foreground">Period: {currentMonth}</p>
        </div>

        {/* Paysheet Table */}
        <div className="overflow-x-auto">
          <table className="w-full border border-border">
            <thead>
              <tr className="bg-muted/50">
                <th className="p-2 font-semibold text-left border no-print">
                  <input
                    type="checkbox"
                    checked={selectedEmployees.length === paysheetData.length}
                    onChange={handleSelectAll}
                  />
                </th>
                {visibleColumnKeys.includes("index") && <th className="p-2 font-semibold text-center border">#</th>}
                {visibleColumnKeys.includes("employeeId") && <th className="p-2 font-semibold text-left border">Employee ID</th>}
                {visibleColumnKeys.includes("name") && <th className="p-2 font-semibold text-left border">Name</th>}
                {visibleColumnKeys.includes("designation") && <th className="p-2 font-semibold text-left border">Designation</th>}
                {visibleColumnKeys.includes("department") && <th className="p-2 font-semibold text-left border">Department</th>}
                {visibleColumnKeys.includes("basicSalary") && <th className="p-2 font-semibold text-right border">Basic Salary</th>}
                {visibleColumnKeys.includes("totalAllowances") && <th className="p-2 font-semibold text-right border">Total Allowances</th>}
                {visibleColumnKeys.includes("grossSalary") && <th className="p-2 font-semibold text-right border">Gross Salary</th>}
                {visibleColumnKeys.includes("totalDeductions") && <th className="p-2 font-semibold text-right border">Total Deductions</th>}
                {visibleColumnKeys.includes("netSalary") && <th className="p-2 font-semibold text-right border">Net Salary</th>}
                {visibleColumnKeys.includes("status") && <th className="p-2 font-semibold text-center border">Status</th>}
              </tr>
            </thead>
            <tbody>
              {filteredPaysheetData.map((employee, idx) => {
                const totals = calculateTotals(employee);
                return (
                  <tr key={employee.id} className="hover:bg-muted/30 print:hover:bg-transparent">
                    <td className="p-2 border no-print">
                      <input
                        type="checkbox"
                        checked={selectedEmployees.includes(employee.id)}
                        onChange={() => handleSelectEmployee(employee.id)}
                      />
                    </td>
                    {visibleColumnKeys.includes("index") && <td className="p-2 border text-center font-bold text-slate-400">{idx + 1}</td>}
                    {visibleColumnKeys.includes("employeeId") && <td className="p-2 border">{employee.employeeCode || "—"}</td>}
                    {visibleColumnKeys.includes("name") && <td className="p-2 font-medium border">{employee.name}</td>}
                    {visibleColumnKeys.includes("designation") && <td className="p-2 border">{employee.designation}</td>}
                    {visibleColumnKeys.includes("department") && <td className="p-2 border">{employee.department}</td>}
                    {visibleColumnKeys.includes("basicSalary") && <td className="p-2 text-right border">Rs. {employee.basicSalary.toLocaleString()}</td>}
                    {visibleColumnKeys.includes("totalAllowances") && <td className="p-2 text-right border">Rs. {totals.totalAllowances.toLocaleString()}</td>}
                    {visibleColumnKeys.includes("grossSalary") && <td className="p-2 font-medium text-right border">Rs. {totals.grossSalary.toLocaleString()}</td>}
                    {visibleColumnKeys.includes("totalDeductions") && <td className="p-2 text-right text-red-600 border">Rs. {totals.totalDeductions.toLocaleString()}</td>}
                    {visibleColumnKeys.includes("netSalary") && <td className="p-2 font-bold text-right text-green-600 border">Rs. {totals.netSalary.toLocaleString()}</td>}
                    {visibleColumnKeys.includes("status") && (
                      <td className="p-2 text-center border">
                        <Badge
                          variant={(employee.status || "Pending") === "Paid" ? "default" : "secondary"}
                          className={
                            (employee.status || "Pending") === "Paid"
                              ? "bg-green-100 text-green-800"
                              : "bg-orange-100 text-orange-800"
                          }
                        >
                          {employee.status || "Pending"}
                        </Badge>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="font-bold bg-muted">
                <td className="p-2 border no-print" />
                <td colSpan={(() => {
                  let count = 0;
                  const keysBefore = ["index", "employeeId", "name", "designation", "department"];
                  keysBefore.forEach(k => {
                    if (visibleColumnKeys.includes(k)) count++;
                  });
                  return count;
                })()} className="p-2 text-center border">TOTAL</td>
                {visibleColumnKeys.includes("basicSalary") && (
                  <td className="p-2 text-right border">
                    Rs. {filteredPaysheetData.reduce((sum, emp) => sum + emp.basicSalary, 0).toLocaleString()}
                  </td>
                )}
                {visibleColumnKeys.includes("totalAllowances") && (
                  <td className="p-2 text-right border">
                    Rs. {filteredPaysheetData.reduce((sum, emp) => sum + calculateTotals(emp).totalAllowances, 0).toLocaleString()}
                  </td>
                )}
                {visibleColumnKeys.includes("grossSalary") && (
                  <td className="p-2 text-right border">
                    Rs. {filteredPaysheetData.reduce((sum, emp) => sum + calculateTotals(emp).grossSalary, 0).toLocaleString()}
                  </td>
                )}
                {visibleColumnKeys.includes("totalDeductions") && (
                  <td className="p-2 text-right text-red-600 border">
                    Rs. {filteredPaysheetData.reduce((sum, emp) => sum + calculateTotals(emp).totalDeductions, 0).toLocaleString()}
                  </td>
                )}
                {visibleColumnKeys.includes("netSalary") && (
                  <td className="p-2 text-right text-green-600 border">
                    Rs. {filteredPaysheetData.reduce((sum, emp) => sum + calculateTotals(emp).netSalary, 0).toLocaleString()}
                  </td>
                )}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 mt-8 card-grid md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-sm font-medium text-muted-foreground">Total Employees</p>
            <p className="text-xl font-bold">{filteredPaysheetData.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-sm font-medium text-muted-foreground">Total Basic Salary</p>
            <p className="text-xl font-bold">
              Rs. {filteredPaysheetData.reduce((sum, emp) => sum + emp.basicSalary, 0).toLocaleString()}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-sm font-medium text-muted-foreground">Total Gross Salary</p>
            <p className="text-xl font-bold">
              Rs. {filteredPaysheetData.reduce((sum, emp) => sum + calculateTotals(emp).grossSalary, 0).toLocaleString()}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-sm font-medium text-muted-foreground">Total Net Pay</p>
            <p className="text-xl font-bold text-green-600">
              Rs. {filteredPaysheetData.reduce((sum, emp) => sum + calculateTotals(emp).netSalary, 0).toLocaleString()}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Footer */}
      <div className="mt-8 text-sm text-center footer text-muted-foreground">
        <p>This is a computer-generated report. No signature required.</p>
        <p>Generated by HR Management System on {currentDate}</p>
      </div>

    </div>
  );
};

export default PaysheetReport;
