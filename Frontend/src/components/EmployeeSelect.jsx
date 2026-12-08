import React, { useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "components/ui/Popover";
import { Button } from "components/ui/Button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from "components/ui/Command";

// Helper to build the "Name - ID" label consistently.
// Falls back gracefully if employeeId is missing.
const getEmployeeLabel = (emp) => {
  const name = emp?.nickname?.trim() || emp?.name || `${emp?.firstName || emp?.firstname || ""} ${emp?.lastName || emp?.lastname || ""}`.trim();
  const code = emp?.employeeId ?? "";
  return code ? `${name} - ${code}` : name;
};

const EmployeeSelect = ({ employees = [], value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const filteredEmployees = employees.filter((emp) => {
    if (emp?.id == null) return false;
    const searchableValues = [
      emp.name,
      emp.employeeId,
    ]
      .filter((v) => v !== null && v !== undefined)
      .map((v) => String(v).toLowerCase());

    const kw = search.toLowerCase();
    return searchableValues.some((v) => v.includes(kw));
  });

  const selectedEmployee = employees.find(
    (e) =>
      e?.id != null &&
      value != null &&
      e.id.toString() === value.toString()
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="justify-between w-full font-normal"
        >
          {selectedEmployee
            ? getEmployeeLabel(selectedEmployee)
            : "Search employee by name or ID..."}
          <span className="pl-2 ml-auto">▼</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent 
        className="w-[--radix-popover-trigger-width] p-0 overflow-hidden rounded-md" 
        align="start"
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search employee by name or ID..."
            value={search}
            onValueChange={setSearch}
          />
          <CommandEmpty>No employee found.</CommandEmpty>

          <div
            className="h-64 overflow-y-scroll overscroll-contain pr-1 [scrollbar-gutter:stable]"
            onWheel={(event) => event.stopPropagation()}
          >
            <CommandGroup>
              {filteredEmployees.map((employee) => (
                <CommandItem
                  key={employee.id} // safe because we filtered null IDs
                  value={String(employee.id)}
                  onSelect={(currentValue) => {
                    onChange(
                      currentValue === String(value ?? "")
                        ? ""
                        : currentValue
                    );
                    setOpen(false);
                    setSearch("");
                  }}
                >
                  <span className="font-medium">{getEmployeeLabel(employee)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </div>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export default EmployeeSelect;
