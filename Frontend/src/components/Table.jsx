const Table = ({ columns, data }) => (
  <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white">
    <table className="w-full text-[13px] border-collapse">
      <thead className="bg-slate-50/95 border-b border-slate-200/90">
        <tr>
          {columns.map((col) => (
            <th
              key={col.accessor}
              className="h-10 px-4 text-left align-middle text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap"
            >
              {col.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 bg-white">
        {data.map((row, idx) => (
          <tr key={idx} className="transition-colors duration-150 hover:bg-blue-50/40">
            {columns.map((col) => (
              <td key={col.accessor} className="px-4 py-3 align-middle text-slate-700 tabular-nums">
                {col.render ? col.render(row[col.accessor], row) : row[col.accessor]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default Table;
