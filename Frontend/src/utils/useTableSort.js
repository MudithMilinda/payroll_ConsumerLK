import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

export const useTableSort = (
  data,
  defaultKey,
  defaultDirection = "asc",
  valueGetters = {},
) => {
  const [sortConfig, setSortConfig] = useState({
    key: defaultKey,
    direction: defaultDirection,
  });

  const sortedData = useMemo(() => {
    const getValue =
      valueGetters[sortConfig.key] || ((row) => row[sortConfig.key]);

    return [...data].sort((left, right) => {
      const leftValue = getValue(left);
      const rightValue = getValue(right);

      if (leftValue == null && rightValue == null) return 0;
      if (leftValue == null) return 1;
      if (rightValue == null) return -1;

      const leftComparable =
        typeof leftValue === "string" ? leftValue.toLowerCase() : leftValue;
      const rightComparable =
        typeof rightValue === "string" ? rightValue.toLowerCase() : rightValue;

      if (leftComparable < rightComparable)
        return sortConfig.direction === "asc" ? -1 : 1;
      if (leftComparable > rightComparable)
        return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [data, sortConfig, valueGetters]);

  const handleSort = (key) => {
    setSortConfig((current) => ({
      key,
      direction:
        current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  };

  return { sortedData, sortConfig, handleSort };
};

export const SortableTh = ({
  sortKey,
  currentSortKey,
  currentDirection,
  onSort,
  align = "left",
  rowSpan,
  colSpan,
  className = "",
  children,
}) => (
  <th rowSpan={rowSpan} colSpan={colSpan} className={className}>
    <button
      type="button"
      className={`flex w-full items-center gap-1 text-${align}`}
      onClick={() => onSort(sortKey)}
      title={`Sort ${currentSortKey === sortKey && currentDirection === "desc" ? "ascending" : "descending"}`}
    >
      {children}
      {currentSortKey !== sortKey && (
        <ChevronsUpDown className="h-3 w-3 text-slate-400" aria-hidden="true" />
      )}
      {currentSortKey === sortKey && currentDirection === "asc" && (
        <ArrowUp className="h-3 w-3 text-blue-600" aria-hidden="true" />
      )}
      {currentSortKey === sortKey && currentDirection === "desc" && (
        <ArrowDown className="h-3 w-3 text-blue-600" aria-hidden="true" />
      )}
    </button>
  </th>
);
