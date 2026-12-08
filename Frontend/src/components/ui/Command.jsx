// Command.jsx
import React from "react";
import { Search } from "lucide-react";

// Wrapper for the entire command component
export function Command({ children }) {
  return (
    <div className="bg-white border rounded-md shadow-md">
      {children}
    </div>
  );
}

// Input field for searching/filtering
export function CommandInput({ value, onValueChange, placeholder }) {
  return (
    <div className="flex items-center px-3 border-b border-blue-100 bg-blue-50">
      <Search className="w-4 h-4 mr-2 text-blue-500 opacity-70 shrink-0" />
      <input
        type="search"
        className="flex w-full py-2.5 text-sm bg-transparent outline-none placeholder-blue-400 text-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
      />
    </div>
  );
}

// Empty state when no items match
export function CommandEmpty({ children }) {
  return (
    <div className="px-3 py-2 text-sm text-muted-foreground">{children}</div>
  );
}

// Grouping items (optional)
export function CommandGroup({ children, className = "" }) {
  return <div className={`divide-y ${className}`}>{children}</div>;
}

// Single selectable item
export function CommandItem({ children, value, onSelect }) {
  return (
    <div
      className="px-3 py-2 cursor-pointer hover:bg-primary/10"
      onClick={() => onSelect(value)}
    >
      {children}
    </div>
  );
}

// Wrapper for the list of items
export function CommandList({ children }) {
  return (
    <div className="overflow-y-auto overflow-x-hidden">
      {children}
    </div>
  );
}
