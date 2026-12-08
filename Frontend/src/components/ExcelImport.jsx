import { useState, useRef, useEffect } from "react";
import {
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle,
  AlertCircle,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "components/ui/Card";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Label } from "components/ui/Label";
import { Alert, AlertDescription } from "components/ui/Alert";
import { Badge } from "components/ui/Badge";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import * as XLSX from "xlsx";
import axios from "api/axios";

export function ExcelImport({ onImport }) {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewData, setPreviewData] = useState([]);
  const [error, setError] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [shifts, setShifts] = useState([]);

  const requiredColumns = [
    "Employee ID",
    "Date",
    "Check In",
    "Check Out",
    "Status",
    "Note",
  ];

  useEffect(() => {
    const fetchData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const [empRes, shiftRes] = await Promise.all([
          axios.get("/employee", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/shifts", {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        setEmployees(
          (empRes.data || []).map((emp) => ({
            ...emp,
            id: String(emp.id),
            employeeId: String(emp.employeeId ?? "").trim(),
          }))
        );

        setShifts(shiftRes.data || []);
      } catch (err) {
        console.error("Failed to fetch reference data:", err);
        toast.error("Failed to fetch necessary reference data");
      }
    };

    fetchData();
  }, []);

  const excelDateToYYYYMMDD = (value) => {
    if (value === null || value === undefined || value === "") return "";

    if (typeof value === "string") {
      const trimmed = value.trim();

      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return trimmed;
      }

      const parsed = new Date(trimmed);
      if (!isNaN(parsed.getTime())) {
        const year = parsed.getFullYear();
        const month = String(parsed.getMonth() + 1).padStart(2, "0");
        const day = String(parsed.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      }

      return trimmed;
    }

    if (typeof value === "number") {
      const excelDate = XLSX.SSF.parse_date_code(value);
      if (!excelDate) return "";

      const year = String(excelDate.y);
      const month = String(excelDate.m).padStart(2, "0");
      const day = String(excelDate.d).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }

    if (value instanceof Date && !isNaN(value.getTime())) {
      const year = value.getFullYear();
      const month = String(value.getMonth() + 1).padStart(2, "0");
      const day = String(value.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }

    return "";
  };

  const excelTimeToHHMM = (value) => {
    if (value === null || value === undefined || value === "") return "";

    if (typeof value === "string") {
      const trimmed = value.trim();

      if (!trimmed) return "";

      if (/^\d{1,2}:\d{2}$/.test(trimmed)) {
        const [h, m] = trimmed.split(":");
        return `${String(h).padStart(2, "0")}:${m}`;
      }

      const parsedDate = new Date(trimmed);
      if (!isNaN(parsedDate.getTime())) {
        const hh = String(parsedDate.getHours()).padStart(2, "0");
        const mm = String(parsedDate.getMinutes()).padStart(2, "0");
        return `${hh}:${mm}`;
      }

      return trimmed;
    }

    if (typeof value === "number") {
      const totalMinutes = Math.round(value * 24 * 60);
      const normalizedMinutes = ((totalMinutes % 1440) + 1440) % 1440;
      const hours = String(Math.floor(normalizedMinutes / 60)).padStart(2, "0");
      const minutes = String(normalizedMinutes % 60).padStart(2, "0");
      return `${hours}:${minutes}`;
    }

    if (value instanceof Date && !isNaN(value.getTime())) {
      const hh = String(value.getHours()).padStart(2, "0");
      const mm = String(value.getMinutes()).padStart(2, "0");
      return `${hh}:${mm}`;
    }

    return "";
  };

  const handleFileSelect = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const validFile =
      file.type.includes("sheet") ||
      file.name.endsWith(".xlsx") ||
      file.name.endsWith(".xls") ||
      file.name.endsWith(".csv");

    if (!validFile) {
      setError("Please select an Excel file (.xlsx, .xls) or CSV file");
      toast.error("Please select an Excel file (.xlsx, .xls) or CSV file");
      return;
    }

    setSelectedFile(file);
    setError(null);
    processFile(file);
  };

  const processFile = (file) => {
    setIsProcessing(true);
    setError(null);

    if (!employees.length) {
      setIsProcessing(false);
      setError(
        "Employee list hasn't loaded yet. Please wait a moment and try again."
      );
      toast.error("Employee list hasn't loaded yet. Please try again.");
      return;
    }

    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);

        const workbook = XLSX.read(data, {
          type: "array",
          raw: true,
        });

        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];

        const jsonData = XLSX.utils.sheet_to_json(worksheet, {
          raw: true,
          defval: "",
        });

        if (!jsonData.length) {
          throw new Error("The selected file is empty");
        }

        const headers = Object.keys(jsonData[0] || {});
        const missingColumns = requiredColumns.filter(
          (col) => !headers.includes(col)
        );

        if (missingColumns.length > 0) {
          throw new Error(
            `Missing required columns: ${missingColumns.join(", ")}`
          );
        }

        const mappedData = jsonData.map((row, index) => {
          const employeeId = String(row["Employee ID"] ?? "").trim();
          const date = excelDateToYYYYMMDD(row["Date"]);
          const checkIn = excelTimeToHHMM(row["Check In"]);
          const checkOut = excelTimeToHHMM(row["Check Out"]);
          const status = String(row["Status"] ?? "").trim();
          const shiftIdRaw = String(row["Shift ID"] ?? "").trim();
          const shiftSequenceRaw = String(row["Shift Sequence"] ?? "").trim();
          const note = String(row["Note"] ?? "").trim();

          if (!employeeId || !date || !status) {
            throw new Error(
              `Invalid data at row ${index + 2}: Employee ID, Date, and Status are required`
            );
          }

          // Case/whitespace-insensitive match against the employee code
          // (Excel's "Employee ID" column), resolved to the DB primary key.
          const matchedEmployee = employees.find(
            (emp) =>
              String(emp.employeeId).trim().toLowerCase() ===
              employeeId.toLowerCase()
          );

          if (!matchedEmployee || !matchedEmployee.id) {
            throw new Error(
              `Invalid Employee ID at row ${index + 2}: ${employeeId} not found in database employee IDs`
            );
          }

          // Resolve display name regardless of which field naming the
          // /employee endpoint actually returns (camelCase, lowercase, or
          // a pre-built "name" field).
          const employeeName =
            matchedEmployee.name ||
            `${matchedEmployee.firstName || matchedEmployee.firstname || ""} ${
              matchedEmployee.lastName || matchedEmployee.lastname || ""
            }`.trim() ||
            matchedEmployee.employeeId;

          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            throw new Error(
              `Invalid date format at row ${index + 2}: Use YYYY-MM-DD`
            );
          }

          const parsedDate = new Date(`${date}T00:00:00`);
          if (isNaN(parsedDate.getTime())) {
            throw new Error(
              `Invalid date at row ${index + 2}: ${date} is not a valid date`
            );
          }

          if (checkIn && !/^\d{2}:\d{2}$/.test(checkIn)) {
            throw new Error(
              `Invalid Check In time format at row ${index + 2}: Use HH:mm`
            );
          }

          if (checkOut && !/^\d{2}:\d{2}$/.test(checkOut)) {
            throw new Error(
              `Invalid Check Out time format at row ${index + 2}: Use HH:mm`
            );
          }

          if (!["Present", "Absent", "Late", "Half Day"].includes(status)) {
            throw new Error(
              `Invalid status at row ${index + 2}: Must be Present, Absent, Late, or Half Day`
            );
          }

          return {
            employee_id_display: employeeId,
            employee_name: employeeName,
            employee_id: matchedEmployee.id,
            date,
            checkIn,
            checkOut,
            status,
            shift_id:
              shiftIdRaw && !isNaN(Number(shiftIdRaw))
                ? parseInt(shiftIdRaw, 10)
                : null,
            shift_sequence:
              shiftSequenceRaw && !isNaN(Number(shiftSequenceRaw))
                ? parseInt(shiftSequenceRaw, 10)
                : null,
            note,
          };
        });

        setPreviewData(mappedData);
        toast.success(`Parsed ${mappedData.length} records successfully`);
      } catch (err) {
        console.error("File process error:", err);
        setPreviewData([]);
        setError(err.message || "Failed to process file");
        toast.error(err.message || "Failed to process file");
      } finally {
        setIsProcessing(false);
      }
    };

    reader.onerror = () => {
      setIsProcessing(false);
      setError("Error reading file");
      toast.error("Error reading file");
    };

    reader.readAsArrayBuffer(file);
  };

  const handleImport = async () => {
    if (previewData.length === 0) {
      toast.error("No data to import");
      return;
    }

    setIsProcessing(true);

    try {
      const token = localStorage.getItem("authToken");

      const payload = previewData.map((record) => ({
        employee_id: record.employee_id,
        date: record.date,
        clock_in:
          record.checkIn && record.status !== "Absent"
            ? `${record.date}T${record.checkIn}:00+05:30`
            : null,
        clock_out:
          record.checkOut && record.status !== "Absent"
            ? `${record.date}T${record.checkOut}:00+05:30`
            : null,
        is_absent: record.status === "Absent",
        shift_id: record.shift_id,
        shift_sequence: record.shift_sequence,
        note: record.note || null,
      }));

      const response = await axios.post("/attendance/bulk", payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const importedData = response.data;

      onImport(importedData);
      setSelectedFile(null);
      setPreviewData([]);
      setError(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      toast.success(
        `${importedData.length} attendance records imported successfully`
      );
    } catch (err) {
      const errorMsg = err.response?.data?.error || "Failed to import records";
      const details = err.response?.data?.details || [];

      setError(
        `${errorMsg}${details.length > 0 ? ": " + details.join(", ") : ""}`
      );

      toast.error(errorMsg);

      if (details.length > 0) {
        details.forEach((d) => toast.error(d));
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadTemplate = () => {
    const sampleEmployeeIds =
      employees.length > 0
        ? employees.slice(0, 2).map((emp) => emp.employeeId)
        : ["EMP001", "EMP002"];

    const templateData = [
      {
        "Employee ID": sampleEmployeeIds[0] || "EMP001",
        Date: "2025-08-01",
        "Check In": "08:00",
        "Check Out": "17:00",
        Status: "Present",
        "Shift ID": "",
        Note: "Regular shift",
      },
      {
        "Employee ID": sampleEmployeeIds[1] || "EMP002",
        Date: "2025-08-01",
        "Check In": "",
        "Check Out": "",
        Status: "Absent",
        "Shift ID": "",
        Note: "On leave",
      },
    ];

    const ws = XLSX.utils.json_to_sheet(templateData);

    const range = XLSX.utils.decode_range(ws["!ref"]);
    for (let row = 1; row <= range.e.r; row++) {
      const checkInCell = XLSX.utils.encode_cell({ r: row, c: 2 });
      const checkOutCell = XLSX.utils.encode_cell({ r: row, c: 3 });

      if (ws[checkInCell] && ws[checkInCell].v) {
        ws[checkInCell].t = "s";
      }

      if (ws[checkOutCell] && ws[checkOutCell].v) {
        ws[checkOutCell].t = "s";
      }
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Attendance Template");
    XLSX.writeFile(wb, "attendance_template.xlsx");

    toast.info("Excel template downloaded");
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <ToastContainer />

      <Card className="shadow-md border-0 bg-gradient-to-br from-card to-blue-50/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Excel Import
          </CardTitle>
          <CardDescription>
            Import attendance data from Excel files or fingerprint machine exports
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <Alert>
            <Download className="h-4 w-4" />
            <AlertDescription>
              Download the Excel template to ensure your data is in the correct
              format.
              <Button
                variant="link"
                onClick={downloadTemplate}
                className="ml-2 p-0 h-auto"
              >
                Download Template
              </Button>
            </AlertDescription>
          </Alert>

          <div className="space-y-4">
            <Label htmlFor="file-upload">Select Excel/CSV File</Label>
            <div className="flex items-center gap-4">
              <Input
                ref={fileInputRef}
                id="file-upload"
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileSelect}
                className="flex-1"
                disabled={isProcessing}
              />
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessing}
              >
                <Upload className="h-4 w-4 mr-2" />
                Browse Files
              </Button>
            </div>
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {selectedFile && (
            <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="h-5 w-5 text-blue-600" />
                  <div>
                    <p className="font-medium text-blue-900">
                      {selectedFile.name}
                    </p>
                    <p className="text-sm text-blue-700">
                      {(selectedFile.size / 1024).toFixed(2)} KB
                    </p>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className="text-blue-700 border-blue-300"
                >
                  {isProcessing ? "Processing..." : "Ready"}
                </Badge>
              </div>
            </div>
          )}

          {isProcessing && (
            <div className="flex items-center justify-center p-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              <span className="ml-3 text-muted-foreground">
                Processing file...
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {previewData.length > 0 && (
        <Card className="shadow-md border-0 bg-gradient-to-br from-card to-green-50/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-success" />
              Preview Data
            </CardTitle>
            <CardDescription>
              Review the data before importing ({previewData.length} records
              found)
            </CardDescription>
          </CardHeader>

          <CardContent>
            <div className="rounded-md border overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="text-left p-3 font-medium">Employee ID</th>
                    <th className="text-left p-3 font-medium">Name</th>
                    <th className="text-left p-3 font-medium">Date</th>
                    <th className="text-left p-3 font-medium">Check In</th>
                    <th className="text-left p-3 font-medium">Check Out</th>
                    <th className="text-left p-3 font-medium">Status</th>
                    <th className="text-left p-3 font-medium">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {previewData.map((record, index) => (
                    <tr key={index} className="border-b hover:bg-muted/30">
                      <td className="p-3 font-mono">
                        {record.employee_id_display}
                      </td>
                      <td className="p-3 font-medium text-blue-900">
                        {record.employee_name}
                      </td>
                      <td className="p-3">{record.date}</td>
                      <td className="p-3 font-mono">{record.checkIn || "-"}</td>
                      <td className="p-3 font-mono">
                        {record.checkOut || "-"}
                      </td>
                      <td className="p-3">
                        <Badge
                          variant={
                            record.status === "Present"
                              ? "default"
                              : record.status === "Absent"
                              ? "destructive"
                              : "secondary"
                          }
                        >
                          {record.status}
                        </Badge>
                      </td>
                      <td className="p-3">{record.note || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end mt-6">
              <Button
                onClick={handleImport}
                variant="gradient"
                disabled={isProcessing}
                className="shadow-[0_0_15px_rgba(59,130,246,0.5)] hover:shadow-[0_0_25px_rgba(59,130,246,0.7)] transition-all duration-300 transform hover:scale-105 font-bold text-base px-8 py-6 ring-2 ring-blue-400 ring-offset-2"
              >
                <Upload className="h-5 w-5 mr-2 animate-bounce" />
                Import {previewData.length} Records
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-0 bg-gradient-to-r from-blue-50/30 to-white">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-blue-600" />
            Import Instructions
          </CardTitle>
        </CardHeader>

        <CardContent>
          <div className="space-y-3 text-sm text-muted-foreground">
            <p>
              • Ensure your Excel/CSV file has the following columns: Employee
              ID, Date, Check In, Check Out, Status, Note
            </p>
            <p>
              • <strong>Multiple Shifts:</strong> Add a <strong>Shift ID</strong> column. To assign multiple shifts to an employee on the same day, create multiple rows for that employee and date, specifying a different Shift ID in each row.
            </p>
            <p>• Date format: YYYY-MM-DD (e.g., 2025-08-01)</p>
            <p>• Time format: HH:mm (24-hour format, e.g., 08:30)</p>
            <p>• Status values: Present, Absent, Late, Half Day</p>

            <p>• Note and Shift ID are optional; leave blank if not needed</p>
            <p>• Employee ID must match an existing employee in the system</p>
            <p>• Maximum file size: 5MB</p>

            {shifts.length > 0 && (
              <div className="mt-4 pt-4 border-t border-blue-200">
                <p className="font-medium text-blue-900 mb-2">
                  Available Shift IDs reference:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {shifts.map((shift) => (
                    <div
                      key={shift.id}
                      className="text-xs bg-white p-2 rounded border shadow-sm"
                    >
                      <span className="font-bold text-blue-700">
                        ID: {shift.id}
                      </span>{" "}
                      - {shift.name}
                      <span className="text-muted-foreground ml-1">
                        ({shift.start_time} to {shift.end_time})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
