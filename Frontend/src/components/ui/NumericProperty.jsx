import React, { useEffect, useState } from "react";

export function NumericProperty({ value, min, max, onChange }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  const commit = () => {
    if (draft === "" || !Number.isFinite(Number(draft))) { setDraft(String(value)); return; }
    const next = Math.max(min, Math.min(max, Number(draft)));
    onChange(next);
    setDraft(String(next));
  };
  return <input type="number" min={min} max={max} step="any" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20" value={draft} onChange={event => {
    const next = event.target.value;
    setDraft(next);
    if (next !== "" && Number.isFinite(Number(next)) && Number(next) >= min && Number(next) <= max) onChange(Number(next));
  }} onBlur={commit} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />;
}
