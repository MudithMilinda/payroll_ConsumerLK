import React from "react";
import { X } from "lucide-react";

const BranchMultiSelect = ({ branches = [], value = [], onChange }) => {
  const selectedIds = value.map(Number);
  const addBranch = (event) => {
    if (event.target.value === "all") {
      onChange(branches.map((branch) => Number(branch.id)));
      event.target.value = "";
      return;
    }
    const branchId = Number(event.target.value);
    if (branchId && !selectedIds.includes(branchId)) onChange([...selectedIds, branchId]);
    event.target.value = "";
  };
  const removeBranch = (branchId) => onChange(selectedIds.filter((id) => id !== Number(branchId)));

  return <div className="space-y-2">
    <select value="" onChange={addBranch} className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500">
      <option value="">Select a branch to add</option>
      {branches.length > 0 && selectedIds.length !== branches.length && <option value="all">All Branches</option>}
      {branches.filter((branch) => !selectedIds.includes(Number(branch.id))).map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
    </select>
    {selectedIds.length > 0 ? <div className="flex flex-wrap gap-2 rounded-md border border-slate-200 bg-slate-50 p-2">
      {selectedIds.map((id) => {
        const branch = branches.find((item) => Number(item.id) === id);
        return <span key={id} className="flex items-center gap-1 rounded-full bg-blue-100 py-1 pl-2.5 pr-1 text-xs font-semibold text-blue-800">{branch?.name || `Branch ${id}`}<button type="button" onClick={() => removeBranch(id)} className="rounded-full p-0.5 text-blue-700 hover:bg-blue-200" aria-label={`Remove ${branch?.name || "branch"}`}><X size={13} /></button></span>;
      })}
    </div> : <p className="text-xs text-gray-500">No branch selected — the user will have unrestricted branch access.</p>}
  </div>;
};

export default BranchMultiSelect;
