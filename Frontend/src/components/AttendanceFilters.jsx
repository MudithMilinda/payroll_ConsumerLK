import { useState, useEffect } from "react";
import { CalendarIcon, Filter } from "lucide-react";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "components/ui/Select";
import { Combobox } from "components/ui/combobox";
import { Card, CardContent } from "components/ui/Card";
import { Calendar } from "components/ui/Calendar";
import { Popover, PopoverContent, PopoverTrigger } from "components/ui/Popover";
import { format, parseISO } from "date-fns";
import { cn } from "lib/utils";

export function AttendanceFilters({ employees, onFilterChange, salaryPeriodStart, salaryPeriodEnd, salaryPeriodDisplay }) {
  const [selectedEmployee, setSelectedEmployee] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState();
  const [dateTo, setDateTo] = useState();
  const [filterType, setFilterType] = useState("daily");

  // Initialize dates with salary period when component mounts or props change
  useEffect(() => {
    if (salaryPeriodStart && salaryPeriodEnd) {
      try {
        const startDate = parseISO(salaryPeriodStart);
        const endDate = parseISO(salaryPeriodEnd);
        setDateFrom(startDate);
        setDateTo(endDate);
      } catch (error) {
        console.error("Error parsing salary period dates:", error);
      }
    }
  }, [salaryPeriodStart, salaryPeriodEnd]);

  const handleApplyFilters = () => {
    onFilterChange({
      employee: selectedEmployee,
      status: selectedStatus,
      dateRange: { from: dateFrom, to: dateTo },
      filterType,
    });
  };

  const handleReset = () => {
    setSelectedEmployee("all");
    setSelectedStatus("all");
    if (salaryPeriodStart && salaryPeriodEnd) {
      try {
        const startDate = parseISO(salaryPeriodStart);
        const endDate = parseISO(salaryPeriodEnd);
        setDateFrom(startDate);
        setDateTo(endDate);
      } catch (error) {
        console.error("Error parsing salary period dates:", error);
      }
    } else {
      setDateFrom(undefined);
      setDateTo(undefined);
    }
    setFilterType("daily");
    onFilterChange({});
  };

  return (
    <Card className="border-slate-200/80 shadow-none bg-slate-50/50">
      <CardContent className="p-6">
        {/* Salary Period Display */}
        {salaryPeriodDisplay && (
          <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm font-medium text-blue-900">📅 {salaryPeriodDisplay}</p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
          {/* Filter Type */}
          <div className="space-y-2">
            <Label>Filter Type</Label>
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger>
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Employee */}
          <div className="space-y-2">
            <Label>Employee</Label>
            <Combobox
              value={selectedEmployee}
              onChange={setSelectedEmployee}
              placeholder="All employees"
              options={[
                { value: "all", label: "All Employees" },
                ...employees.filter(emp => {
                  if (emp.status === "active") return true;
                  if (!emp.deactivation_date) return false;

                  const deactivationDate = new Date(emp.deactivation_date);
                  const dDate = new Date(deactivationDate.getFullYear(), deactivationDate.getMonth(), deactivationDate.getDate());

                  if (dateFrom) {
                    const fDate = new Date(dateFrom.getFullYear(), dateFrom.getMonth(), dateFrom.getDate());
                    return dDate >= fDate;
                  }

                  // Default to showing only those active as of "now" if no filter is set
                  const now = new Date();
                  const nDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                  return dDate >= nDate;
                }).map((emp) => ({
                  value: String(emp.id),
                  label: `${emp.name} (${emp.employeeId})`
                }))
              ]}
            />
          </div>

          {/* Status */}
          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger>
                <SelectValue placeholder="All status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="Present">Present</SelectItem>
                <SelectItem value="Absent">Absent</SelectItem>
                <SelectItem value="Late">Late</SelectItem>
                <SelectItem value="Half Day">Half Day</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Date From */}
          <div className="space-y-2">
            <Label>From Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !dateFrom && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {dateFrom ? format(dateFrom, "PPP") : "Pick a date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={dateFrom}
                  onSelect={setDateFrom}
                  initialFocus
                  className="pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Date To */}
          <div className="space-y-2">
            <Label>To Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !dateTo && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {dateTo ? format(dateTo, "PPP") : "Pick a date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={dateTo}
                  onSelect={setDateTo}
                  initialFocus
                  className="pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Actions */}
          <div className="space-y-2">
            <Label className="invisible">Actions</Label>
            <div className="flex gap-2">
              <Button onClick={handleApplyFilters} variant="gradient" className="flex-1">
                <Filter className="h-4 w-4" />
                Apply
              </Button>
              <Button onClick={handleReset} variant="outline" size="icon">
                ×
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}