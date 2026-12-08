import React from "react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator } from "components/ui/DropdownMenu";
import { Button } from "components/ui/Button";
import { Columns } from "lucide-react";

export function ColumnSelector({ columns, visibleKeys, onChange }) {
  const toggleColumn = (key) => {
    if (visibleKeys.includes(key)) {
      if (visibleKeys.length > 1) {
        onChange(visibleKeys.filter((k) => k !== key));
      }
    } else {
      onChange([...visibleKeys, key]);
    }
  };

  const selectAll = () => {
    onChange(columns.map((c) => c.key));
  };

  const resetAll = () => {
    onChange(columns.filter(c => c.defaultVisible !== false).map((c) => c.key));
  };

  const clearAll = () => {
    if (columns.length > 0) {
      onChange([columns[0].key]);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 gap-2 border-slate-300 hover:bg-slate-50 shadow-sm rounded-lg font-bold text-xs tracking-wider uppercase">
          <Columns size={15} />
          <span>COLUMNS</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[30rem] bg-white border border-slate-200 shadow-xl rounded-2xl p-4" align="end">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
          <DropdownMenuLabel className="p-0 text-xs font-bold text-slate-500 uppercase tracking-wider">Toggle Columns</DropdownMenuLabel>
          <div className="flex items-center gap-2">
            <button type="button" onClick={selectAll} className="text-xs text-blue-600 hover:text-blue-700 font-bold transition-colors">Select All</button>
            <span className="text-slate-200">|</span>
            <button type="button" onClick={clearAll} className="text-xs text-blue-600 hover:text-blue-700 font-bold transition-colors">Clear All</button>
            <span className="text-slate-200">|</span>
            <button type="button" onClick={resetAll} className="text-xs text-blue-600 hover:text-blue-700 font-bold transition-colors">Reset</button>
          </div>
        </div>
        
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          {columns.map((col) => (
            <DropdownMenuCheckboxItem
              key={col.key}
              checked={visibleKeys.includes(col.key)}
              onCheckedChange={() => toggleColumn(col.key)}
              onSelect={(e) => e.preventDefault()}
              className="relative flex cursor-pointer select-none items-center rounded-lg py-1.5 pl-8 pr-2 text-xs text-slate-700 outline-none transition-colors hover:bg-slate-50 focus:bg-slate-50 data-[state=checked]:font-bold data-[state=checked]:text-blue-600"
            >
              {col.label}
            </DropdownMenuCheckboxItem>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

