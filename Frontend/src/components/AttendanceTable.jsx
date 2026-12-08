import React, { useState } from "react";
import {
  Trash2,
  MoreHorizontal,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  Search,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "components/ui/Card";
import { Input } from "components/ui/Input";
import { Button } from "components/ui/Button";
import { Badge } from "components/ui/Badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "components/ui/DropdownMenu";

export function AttendanceTable({ data, showAllFeatures = false, onDelete, canDelete = true }) {
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const itemsPerPage = 10;

  const filteredData = data.filter((record) => {
    if (!searchQuery) return true;
    const lowerQuery = searchQuery.toLowerCase();
    return (
      record.displayEmployeeId?.toLowerCase().includes(lowerQuery) ||
      record.name?.toLowerCase().includes(lowerQuery) ||
      record.department?.toLowerCase().includes(lowerQuery) ||
      record.date?.toLowerCase().includes(lowerQuery) ||
      record.status?.toLowerCase().includes(lowerQuery)
    );
  });

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedData = filteredData.slice(startIndex, startIndex + itemsPerPage);

  const handleSearch = (e) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  const handleDelete = (recordId) => {
    if (window.confirm("Are you sure you want to delete this attendance record?")) {
      if (onDelete) {
        onDelete(recordId);
      }
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case "Present":
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case "Absent":
        return <XCircle className="h-4 w-4 text-red-600" />;
      case "Late":
        return <Clock className="h-4 w-4 text-yellow-600" />;
      case "Early Out":
        return <Clock className="h-4 w-4 text-purple-600" />;
      case "Both":
        return <AlertTriangle className="h-4 w-4 text-amber-600" />;
      case "Half Day":
        return <AlertTriangle className="h-4 w-4 text-yellow-600" />;
      default:
        return null;
    }
  };

  const getStatusBadge = (status) => {
    const getVariant = (status) => {
      switch (status) {
        case "Present":
          return "default";
        case "Absent":
          return "destructive";
        case "Late":
        case "Early Out":
        case "Both":
        case "Half Day":
          return "secondary";
        default:
          return "secondary";
      }
    };

    const getStyles = (status) => {
      switch (status) {
        case "Present":
          return "bg-green-600 text-white";
        case "Late":
        case "Half Day":
          return "bg-yellow-500 text-white";
        case "Early Out":
          return "bg-purple-600 text-white";
        case "Both":
          return "bg-amber-500 text-white";
        case "Absent":
          return "bg-red-600 text-white";
        default:
          return "";
      }
    };

    return (
      <Badge
        variant={getVariant(status)}
        className={`flex items-center gap-1 ${getStyles(status)}`}
      >
        {getStatusIcon(status)}
        {status}
      </Badge>
    );
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <span>Attendance Records</span>
              <Badge variant="outline">{filteredData.length} records</Badge>
            </CardTitle>
            <CardDescription>
              View and manage employee attendance records
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-72">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-4 w-4 text-blue-500" />
            </div>
            <input
              type="search"
              placeholder="Search records..."
              className="block w-full pl-10 pr-4 py-2 bg-blue-50 border border-blue-200 rounded-full text-blue-900 placeholder-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white focus:border-transparent transition-all shadow-[0_2px_10px_-3px_rgba(59,130,246,0.3)]"
              value={searchQuery}
              onChange={handleSearch}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Employee ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Check In</TableHead>
                <TableHead>Check Out</TableHead>
                <TableHead>Shift</TableHead>
                <TableHead>Total Hours</TableHead>
                <TableHead>Status</TableHead>
                {showAllFeatures && canDelete && <TableHead>Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedData.map((record) => (
                <TableRow
                  key={record.id}
                  className="hover:bg-muted/30 transition-colors"
                >
                  <TableCell className="font-medium">
                    {record.displayEmployeeId || "—"}
                  </TableCell>
                  <TableCell>{record.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{record.department}</Badge>
                  </TableCell>
                  <TableCell>{record.date}</TableCell>
                  <TableCell className="font-mono text-sm">
                    {record.checkIn || "-"}
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {record.checkOut || "-"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="bg-blue-100/50 text-blue-700 border-blue-200">
                      {record.shift_name || "Regular"}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {record.totalHours}h
                  </TableCell>
                  <TableCell>{getStatusBadge(record.status)}</TableCell>
                  {showAllFeatures && canDelete && (
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem 
                            className="text-destructive cursor-pointer"
                            onClick={() => handleDelete(record.id)}
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm text-muted-foreground">
              Showing {startIndex + 1} to{" "}
              {Math.min(startIndex + itemsPerPage, filteredData.length)} of{" "}
              {filteredData.length} records
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
              >
                Previous
              </Button>
              <span className="flex items-center px-3 text-sm">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setCurrentPage((prev) => Math.min(prev + 1, totalPages))
                }
                disabled={currentPage === totalPages}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card >
  );
}
