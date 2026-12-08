import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "components/ui/Dialog";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Upload, Download } from "lucide-react";
import { toast } from "react-toastify";
import { Alert, AlertDescription } from "components/ui/Alert";
import * as XLSX from "xlsx";
import axios from "api/axios"; // ✅ use your configured axios instance

export const ExcelImportEmployee = ({ onClose, onSuccess }) => {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
  };

  const handleImport = async () => {
    if (!file) {
      toast.error("Please select a CSV file.");
      return;
    }
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("csv", file);

      const res = await axios.post("/employee/import", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      toast.success(res.data.message || "CSV imported successfully!");

      if (onSuccess) onSuccess();
    } catch (err) {
      console.error("Import error:", err);
      const errData = err.response?.data;
      if (err.response?.status === 403) {
        if (errData?.error === "employee_limit_reached") {
          toast.error(
            `⚠️ Employee limit of ${errData.limit} reached (current: ${errData.current}). To increase your limit, please contact Softvision IT Group (Pvt) Ltd - 011 2670833.`,
            { autoClose: 10000 }
          );
        } else if (errData?.error === "employee_limit_exceeded") {
          toast.error(
            `⚠️ Import blocked: Your CSV has ${errData.requested} employees but only ${errData.remaining} slot(s) remain (limit: ${errData.limit}). Contact Softvision IT Group (Pvt) Ltd - 011 2670833.`,
            { autoClose: 10000 }
          );
        } else {
          toast.error(errData?.message || "Import blocked due to employee limit.", { autoClose: 8000 });
        }
      } else {
        toast.error(errData?.error || "Failed to import: " + err.message);
      }
    } finally {
      setLoading(false);
    }
  };


  const downloadTemplate = () => {
    const templateData = [
      {
        title: "Mr.",
        firstName: "John",
        lastName: "Silva",
        nic: "'19900101123V",
        phone: "0712345678",
        gender: "Male",
        dateOfBirth: "1990-01-01",
        email: "john@gmail.com",
        address: "No 23/A,Kandy Road, Colombo",
        emergencyContactName: "John",
        emergencyContactPhone: "0712345678",
        emergencyContactRelationship: "Father",
        epf_active: "1",
        employeeId: "03455",
        epfNo: "234",
        branch: "Colombo",
        department: "HR",
        designation: "HR Manager",
        staffType: "Permanent, Contract",
        salaryType: "Monthly",
        paymentMethod: "Cash",
        dateJoined: "2023-10-15",
        accountHolderName: "J.Silva",
        accountNumber: "14522639666",
        bankName: "BOC",
        bankCode: "012",
        bankLocation: "Colombo",
      },
    ];

    // 1. Convert JSON to Worksheet
    const ws = XLSX.utils.json_to_sheet(templateData);
    
    // 2. Convert Worksheet to CSV string
    const csvContent = XLSX.utils.sheet_to_csv(ws);
    
    // 3. Create a Blob from the CSV content
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    
    // 4. Create a hidden link and trigger download
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "employee_template.csv");
    document.body.appendChild(link);
    link.click();
    
    // 5. Cleanup
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.info("CSV template downloaded");
  };

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Import Employees</DialogTitle>
          <DialogDescription>
            Upload a <strong>.csv</strong> file to import employees.
          </DialogDescription>
        </DialogHeader>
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
        <div className="space-y-4 py-4">
          <Input type="file" accept=".csv" onChange={handleFileChange} />
        </div>

        <DialogFooter className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleImport}
            disabled={loading}
            className="flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            {loading ? "Importing..." : "Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};