import React, { useState } from 'react';
import { Save, Plus, Trash2, Clock, Calendar, settings } from 'lucide-react'; 

const OtherAllowance = () => {
  // Config options: මේක සමාගම අනුව වෙනස් කරන්න පුළුවන් (Settings වලින්)
  const [useShiftSystem, setUseShiftSystem] = useState(true);

  const [allowanceRules, setAllowanceRules] = useState([
    { id: 1, daySelection: 'Monday', shiftType: 'Day', rate: 500, minHours: 8 },
    { id: 2, daySelection: 'Weekend', shiftType: 'Night', rate: 1000, minHours: 5 },
  ]);

  const addRule = () => {
    const newRule = {
      id: Date.now(),
      daySelection: 'Weekday',
      shiftType: 'Day',
      rate: 0,
      minHours: 8,
    };
    setAllowanceRules([...allowanceRules, newRule]);
  };

  const handleUpdate = (id, field, value) => {
    const updated = allowanceRules.map(rule => 
      rule.id === id ? { ...rule, [field]: value } : rule
    );
    setAllowanceRules(updated);
  };

  const deleteRule = (id) => {
    setAllowanceRules(allowanceRules.filter(rule => rule.id !== id));
  };

  return (
    <div className="p-6 bg-gray-50 min-h-screen font-sans">
      <div className="max-w-6xl mx-auto bg-white shadow-xl rounded-xl overflow-hidden">
        
        {/* Header Section */}
        <div className="bg-slate-800 p-6 text-white">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold">Meal Allowance Configuration</h1>
              <p className="text-slate-400 text-sm italic">Define rates based on specific days or shifts</p>
            </div>
            <div className="flex gap-4">
               {/* Shift System එක ඕනෙද නැද්ද කියලා තෝරන තැන */}
               <label className="flex items-center gap-2 bg-slate-700 px-3 py-1 rounded text-sm cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={useShiftSystem} 
                    onChange={(e) => setUseShiftSystem(e.target.checked)}
                  />
                  Enable Day/Night Shifts
               </label>
               <button 
                onClick={addRule}
                className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 px-4 py-2 rounded-lg transition font-medium"
              >
                <Plus size={18} /> Add New Rule
              </button>
            </div>
          </div>
        </div>

        <div className="p-6">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-gray-100 text-gray-500 uppercase text-[11px] font-bold">
                <th className="py-3 px-4 flex items-center gap-2"><Calendar size={14}/> Select Day(s)</th>
                {useShiftSystem && <th className="py-3 px-4">Shift</th>}
                <th className="py-3 px-4 text-right">Rate (LKR)</th>
                <th className="py-3 px-4 text-center">Min Hours</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {allowanceRules.map((rule) => (
                <tr key={rule.id} className="border-b border-gray-50 hover:bg-slate-50 transition">
                  {/* Date Wise Selection */}
                  <td className="py-4 px-4">
                    <select 
                      value={rule.daySelection}
                      onChange={(e) => handleUpdate(rule.id, 'daySelection', e.target.value)}
                      className="w-full bg-white border border-gray-200 rounded p-2 text-sm focus:ring-2 focus:ring-blue-400 outline-none"
                    >
                      <optgroup label="General">
                        <option value="Weekday">Weekday (Mon-Fri)</option>
                        <option value="Weekend">Weekend (Sat-Sun)</option>
                        <option value="Holiday">Public Holiday</option>
                      </optgroup>
                      <optgroup label="Specific Days">
                        <option value="Monday">Monday Only</option>
                        <option value="Tuesday">Tuesday Only</option>
                        <option value="Wednesday">Wednesday Only</option>
                        <option value="Thursday">Thursday Only</option>
                        <option value="Friday">Friday Only</option>
                        <option value="Saturday">Saturday Only</option>
                        <option value="Sunday">Sunday Only</option>
                      </optgroup>
                    </select>
                  </td>

                  {/* Shift Selection (Optional) */}
                  {useShiftSystem && (
                    <td className="py-4 px-4">
                      <select 
                        value={rule.shiftType}
                        onChange={(e) => handleUpdate(rule.id, 'shiftType', e.target.value)}
                        className="bg-white border border-gray-200 rounded p-2 text-sm"
                      >
                        <option value="Day">☀️ Day Shift</option>
                        <option value="Night">🌙 Night Shift</option>
                      </select>
                    </td>
                  )}

                  <td className="py-4 px-4">
                    <div className="flex justify-end">
                      <input 
                        type="number"
                        value={rule.rate}
                        onChange={(e) => handleUpdate(rule.id, 'rate', e.target.value)}
                        className="w-28 border border-gray-200 rounded p-2 text-right font-semibold"
                        placeholder="0.00"
                      />
                    </div>
                  </td>

                  <td className="py-4 px-4">
                    <div className="flex justify-center">
                      <input 
                        type="number"
                        value={rule.minHours}
                        onChange={(e) => handleUpdate(rule.id, 'minHours', e.target.value)}
                        className="w-16 border border-gray-200 rounded p-2 text-center"
                      />
                    </div>
                  </td>

                  <td className="py-4 px-4 text-center">
                    <button 
                      onClick={() => deleteRule(rule.id)}
                      className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-full transition"
                    >
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {allowanceRules.length === 0 && (
            <div className="py-20 text-center text-gray-400">
              No rules added yet. Click "Add New Rule" to get started.
            </div>
          )}

          {/* Footer Save Section */}
          <div className="mt-8 flex items-center justify-between bg-slate-50 p-5 rounded-xl border border-slate-100">
            <div className="flex items-center gap-3 text-slate-600 italic text-sm">
              <Clock size={18} className="text-blue-500" />
              <span>Make sure to save changes before processing this month's payroll.</span>
            </div>
            <button className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-3 rounded-lg font-bold shadow-lg transition transform active:scale-95">
              <Save size={20} /> Save Configurations
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OtherAllowance;