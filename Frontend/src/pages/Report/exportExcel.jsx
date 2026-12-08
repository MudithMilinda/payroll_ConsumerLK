import React from "react";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "components/ui/Button";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

export default function ExcelExportButton({
  fileName = "Report",
  sheetName = "Sheet1",
  title,
  period,
  companySettings,
  columns,
  rows,
  generateContent, //  optional custom generator
}) {
  const handleExport = async () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(sheetName);

    // Company Header
    worksheet.addRow([companySettings?.name || "Company Name"]);
    worksheet.mergeCells("A1:E1");
    worksheet.getRow(1).font = { bold: true, size: 16 };
    worksheet.getRow(1).alignment = { horizontal: "center" };

    worksheet.addRow([companySettings?.address || "Address"]);
    worksheet.mergeCells("A2:E2");
    worksheet.getRow(2).alignment = { horizontal: "center" };

    // Title
    worksheet.addRow([title || "Report"]);
    worksheet.mergeCells("A3:E3");
    worksheet.getRow(3).font = { bold: true, size: 14 };
    worksheet.getRow(3).alignment = { horizontal: "center" };

    // Period
    worksheet.addRow([period || ""]);
    worksheet.mergeCells("A4:E4");
    worksheet.getRow(4).alignment = { horizontal: "center" };

    worksheet.addRow([]); // empty row

    if (generateContent) {
      // If custom generator is provided, use it
      generateContent(worksheet);
    } else if (columns && rows) {
      // Default: just simple table
      worksheet.columns = columns;
      rows.forEach((row) => worksheet.addRow(row));
    }

    // Export the file
    const buffer = await workbook.xlsx.writeBuffer();
    saveAs(
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      `${fileName}.xlsx`
    );
  };

  return (
    <Button variant="default" size="sm" onClick={handleExport}>
      <FileSpreadsheet className="h-4 w-4" />
      Export Excel
    </Button>
  );
}
