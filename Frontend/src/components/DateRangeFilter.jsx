import React from "react";

const DateRangeFilter = ({ startDate, endDate, onStartChange, onEndChange }) => {
  return (
    <div className="flex items-center gap-2">
      <label className="text-sm">From:</label>
      <input
        type="date"
        value={startDate}
        onChange={e => onStartChange(e.target.value)}
        className="p-2 border rounded text-sm"
      />

      <label className="text-sm">To:</label>
      <input
        type="date"
        value={endDate}
        onChange={e => onEndChange(e.target.value)}
        className="p-2 border rounded text-sm"
      />
    </div>
  );
};

export default DateRangeFilter;
