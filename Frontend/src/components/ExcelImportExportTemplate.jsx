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
import { Upload, Download, AlertCircle } from "lucide-react";
import { toast } from "react-toastify";
import { Alert, AlertDescription, AlertTitle } from "components/ui/Alert";
import * as XLSX from "xlsx";
import axios from "api/axios";

export const ExcelImportExportTemplate = ({
  onClose,
  onSuccess,
  title = "Data",
  uploadEndpoint,
  templateData,
  fileName = "template",
}) => {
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
      formData.append("file", file);

      const res = await axios.post(uploadEndpoint, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      toast.success(res.data.message || "Imported successfully!");
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to import: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const downloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet(templateData);
    const csvContent = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${fileName}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.info("CSV template downloaded");
  };

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Import {title}</DialogTitle>
          <DialogDescription>
            Upload a <strong>.csv</strong> file to bulk import records.
          </DialogDescription>
        </DialogHeader>

        {/* --- IMPORTANT NOTICE SECTION --- */}
        <Alert variant="destructive" className="bg-amber-50 border-amber-200 text-amber-900">
          <AlertCircle className="h-4 w-4 stroke-amber-600" />
          <AlertTitle className="text-amber-800 font-bold">Important Notice</AlertTitle>
          <AlertDescription className="text-amber-700 text-sm">
            <ul className="list-disc ml-4 mt-2 space-y-1">
              <li><strong>Employee ID:</strong> Must be a valid existing ID.</li>
              <li><strong>Type Name:</strong> Must match the exact type names you created in the Payroll System Setup (e.g., "Meal Deduction").</li>
              <li><strong>Date Format:</strong> Use <strong>YYYY-MM-DD</strong> (e.g., 2026-04-01).</li>
              <li>Incorrect data will prevent the record from being added.</li>
            </ul>
          </AlertDescription>
        </Alert>

        <div className="bg-slate-50 p-4 rounded-lg border border-dashed border-slate-300">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-medium text-slate-600">Step 1: Download Format</span>
            <Button variant="outline" size="sm" onClick={downloadTemplate} className="gap-2">
              <Download className="h-3 w-3" /> Template
            </Button>
          </div>
          <div className="space-y-2">
            <span className="text-sm font-medium text-slate-600">Step 2: Upload File</span>
            <Input type="file" accept=".csv" onChange={handleFileChange} className="bg-white" />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleImport} disabled={loading || !file}>
            {loading ? "Importing..." : "Upload & Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};