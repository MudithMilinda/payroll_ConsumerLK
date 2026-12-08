import { Search } from "lucide-react";

const SearchAndPagination = ({ entriesPerPage, setEntriesPerPage, search, setSearch }) => (
  <div className="flex flex-wrap gap-4 justify-between items-center mb-6 bg-white p-3 rounded-lg shadow-sm border border-slate-100">
    <div className="flex items-center gap-2">
      <span className="text-sm font-medium text-slate-500">Show</span>
      <select 
        value={entriesPerPage} 
        onChange={e => setEntriesPerPage(e.target.value)}
        className="border-slate-200 rounded text-slate-700 bg-slate-50 focus:ring-blue-500"
      >
        {[10, 25, 50].map(num => <option key={num} value={num}>{num}</option>)}
      </select>
      <span className="text-sm font-medium text-slate-500">entries</span>
    </div>
    <div className="relative w-full sm:w-72">
      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
        <Search className="h-4 w-4 text-blue-500" />
      </div>
      <input
        type="search"
        placeholder="Search..."
        className="block w-full pl-10 pr-4 py-2 bg-blue-50 border border-blue-200 rounded-full text-blue-900 placeholder-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white focus:border-transparent transition-all shadow-[0_2px_10px_-3px_rgba(59,130,246,0.3)]"
        value={search}
        onChange={e => setSearch(e.target.value)}
      />
    </div>
  </div>
);

export default SearchAndPagination;
