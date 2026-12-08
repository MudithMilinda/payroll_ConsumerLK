import React from "react";

export default function UpcomingHolidaysSidebar({ holidays }) {
  const upcoming = holidays
    .filter(h => new Date(h.date) >= new Date())
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .slice(0, 5);

  return (
    <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
      <h4 className="font-bold text-gray-800 mb-4 text-sm uppercase tracking-tight">
        Upcoming Holidays
      </h4>
      <div className="space-y-4">
        {upcoming.length === 0 ? (
          <p className="text-xs text-gray-400">No upcoming holidays</p>
        ) : (
          upcoming.map(h => {
            const dateObj = new Date(h.date);
            const month = dateObj.toLocaleString("default", { month: "short" });
            const day = dateObj.getDate();
            return (
              <div
                key={h.id}
                className="flex items-center gap-4 p-2 hover:bg-gray-50 rounded-xl transition-colors"
              >
                <div className="w-12 h-12 bg-red-50 text-red-600 rounded-2xl flex flex-col items-center justify-center font-bold border border-red-100">
                  <span className="text-[9px] uppercase">{month}</span>
                  <span className="text-base">{day}</span>
                </div>
                <div>
                  <p className="text-sm font-bold text-gray-800">{h.name}</p>
                  {h.is_poya && (
                    <p className="text-[10px] text-gray-400 font-medium italic">
                      Poya Day
                    </p>
                  )}
                  {!h.is_poya && h.is_national && (
                    <p className="text-[10px] text-gray-400 font-medium italic">
                      National Holiday
                    </p>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
