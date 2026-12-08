import React, { useEffect, useState } from "react";
import { Trash2, Pencil, Plus } from "lucide-react";
import { Calendar } from "components/ui/Calendar";
import { format } from "date-fns";
import { formatCompanyDate } from "utils/dateFormat";
import axios from "api/axios";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Label } from "components/ui/Label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "components/ui/Dialog";
import { Card, CardContent } from "components/ui/Card";
import { Badge } from "components/ui/Badge";
import { ScrollArea } from "components/ui/ScrollArea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import { toast } from "react-toastify";

const categoryNames = {
  public: ["public", "public holiday"],
  bank: ["bank", "bank holiday"],
  mercantile: ["mercantile", "mercantile holiday"],
  poya: ["poya", "poya day", "poya holiday"],
};

function singlePayrollType(holiday, types) {
  const categories = new Set([...(holiday.categories || []), ...(holiday.poya ? ["poya"] : [])]);
  if (categories.size !== 1) return "";
  const aliases = categoryNames[[...categories][0]] || [];
  const matches = types.filter(type => aliases.includes(String(type.name).trim().toLowerCase()));
  return matches.length === 1 ? String(matches[0].id) : "";
}

export function HolidayCalendar() {
  const [holidays, setHolidays] = useState([]);
  const [holidayTypes, setHolidayTypes] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedDateHolidays, setSelectedDateHolidays] = useState([]);
  const [newHolidayName, setNewHolidayName] = useState("");
  const [newHolidayTypeId, setNewHolidayTypeId] = useState("");
  const [showDialog, setShowDialog] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState(null);
  const [calendarYear, setCalendarYear] = useState(() => new Date().getFullYear());
  const [nationalHolidays, setNationalHolidays] = useState([]);
  const [nationalStatus, setNationalStatus] = useState("loading");

  useEffect(() => {
    fetchHolidays();
    fetchHolidayTypes();
  }, []);

  useEffect(() => {
    let active = true;
    setNationalStatus("loading");
    setNationalHolidays([]);
    axios.get(`/public-holidays/sri-lanka/${calendarYear}`).then(({ data }) => {
      if (active) { setNationalHolidays(data.holidays || []); setNationalStatus("ready"); }
    }).catch(() => { if (active) setNationalStatus("unavailable"); });
    return () => { active = false; };
  }, [calendarYear]);

  const fetchHolidayTypes = async () => {
    try {
      const res = await axios.get("/public-holidays/holiday-types");
      setHolidayTypes(res.data || []);
    } catch (err) {
      console.error("Fetch holiday types error:", err);
      toast.error("Failed to fetch holiday types");
    }
  };

  const fetchHolidays = async () => {
    try {
      const res = await axios.get("/public-holidays");
      const normalized = (res.data || []).map((h) => ({
        ...h,
        date: h.date?.slice(0, 10),
      }));
      setHolidays(normalized);
    } catch (err) {
      console.error("Fetch holidays error:", err);
      toast.error("Failed to fetch holidays");
    }
  };

  const handleDayClick = (date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    setSelectedDate(date);

    const holidaysForDate = holidays.filter((h) => h.date === dateStr);
    setSelectedDateHolidays(holidaysForDate);

    const sourceHolidays = nationalHolidays.filter(h => h.date === dateStr);
    const sourceHoliday = holidaysForDate.length === 0 && sourceHolidays.length === 1 ? sourceHolidays[0] : null;
    setNewHolidayName(sourceHoliday?.name || "");
    setNewHolidayTypeId(sourceHoliday ? singlePayrollType(sourceHoliday, holidayTypes) : "");
    setEditingHoliday(null);
    setShowDialog(true);
  };

  const refreshSelectedDateHolidays = async (dateObj = selectedDate) => {
    if (!dateObj) return;

    try {
      const res = await axios.get("/public-holidays");
      const normalized = (res.data || []).map((h) => ({
        ...h,
        date: h.date?.slice(0, 10),
      }));
      setHolidays(normalized);

      const dateStr = format(dateObj, "yyyy-MM-dd");
      const holidaysForDate = normalized.filter((h) => h.date === dateStr);
      setSelectedDateHolidays(holidaysForDate);
    } catch (err) {
      console.error("Refresh error:", err);
    }
  };

  const addHoliday = async () => {
    if (!newHolidayName.trim()) {
      toast.warning("Please enter a holiday name");
      return;
    }

    if (!newHolidayTypeId) {
      toast.warning("Please select a holiday type");
      return;
    }

    if (!selectedDate) {
      toast.warning("Please select a date");
      return;
    }

    const payload = {
      date: format(selectedDate, "yyyy-MM-dd"),
      name: newHolidayName.trim(),
      holiday_type_id: Number(newHolidayTypeId),
    };

    try {
      await axios.post("/public-holidays", payload);
      await refreshSelectedDateHolidays();

      setNewHolidayName("");
      setNewHolidayTypeId("");
      toast.success("Holiday added successfully");
    } catch (err) {
      console.error("Add holiday error:", err);
      toast.error(err?.response?.data?.error || "Failed to add holiday");
    }
  };

  const startEditHoliday = (holiday) => {
    setEditingHoliday({
      ...holiday,
      holiday_type_id: holiday.holiday_type_id ? String(holiday.holiday_type_id) : "",
    });
  };

  const saveEditedHoliday = async () => {
    if (!editingHoliday?.name?.trim()) {
      toast.warning("Holiday name cannot be empty");
      return;
    }

    if (!editingHoliday?.holiday_type_id) {
      toast.warning("Please select a holiday type");
      return;
    }

    try {
      const payload = {
        name: editingHoliday.name.trim(),
        date: editingHoliday.date,
        holiday_type_id: Number(editingHoliday.holiday_type_id),
      };

      await axios.put(`/public-holidays/${editingHoliday.id}`, payload);
      await refreshSelectedDateHolidays();
      setEditingHoliday(null);
      toast.success("Holiday updated successfully");
    } catch (err) {
      console.error("Update holiday error:", err);
      toast.error(err?.response?.data?.error || "Failed to update holiday");
    }
  };

  const deleteHoliday = async (id) => {
    if (!window.confirm("Delete this holiday?")) return;

    try {
      await axios.delete(`/public-holidays/${id}`);
      await refreshSelectedDateHolidays();

      if (editingHoliday?.id === id) {
        setEditingHoliday(null);
      }

      toast.success("Holiday deleted successfully");
    } catch (err) {
      console.error("Delete holiday error:", err);
      toast.error(err?.response?.data?.error || "Failed to delete holiday");
    }
  };

  const closeDialog = () => {
    setSelectedDate(null);
    setSelectedDateHolidays([]);
    setEditingHoliday(null);
    setNewHolidayName("");
    setNewHolidayTypeId("");
    setShowDialog(false);
  };

  const isHoliday = (date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return holidays.some((h) => h.date === dateStr) || nationalHolidays.some((h) => h.date === dateStr);
  };

  const isPoya = (date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return nationalHolidays.some(h => h.date === dateStr && h.poya) || holidays.some(
      (h) =>
        h.date === dateStr &&
        String(h.holiday_type_name || "").toLowerCase() === "poya"
    );
  };

  const getBadgeClass = (typeName = "") => {
    const normalized = typeName.toLowerCase();

    if (normalized === "poya") {
      return "bg-yellow-100 text-yellow-800 hover:bg-yellow-100";
    }

    if (normalized === "national") {
      return "bg-blue-100 text-blue-800 hover:bg-blue-100";
    }

    if (normalized === "mercantile") {
      return "bg-green-100 text-green-800 hover:bg-green-100";
    }

    if (normalized === "company holiday") {
      return "bg-purple-100 text-purple-800 hover:bg-purple-100";
    }

    return "bg-gray-100 text-gray-800 hover:bg-gray-100";
  };

  return (
    <div className="flex flex-col items-center space-y-4">
      <Card className="w-full max-w-md shadow-sm border-border/50">
        <CardContent className="p-3">
          <Calendar
            mode="single"
            selected={selectedDate}
            onDayClick={handleDayClick}
            onMonthChange={(month) => setCalendarYear(month.getFullYear())}
            modifiers={{ holiday: isHoliday, poya: isPoya }}
            modifiersClassNames={{
              holiday:
                "bg-red-500 text-white font-medium hover:bg-red-600 hover:text-white rounded-md",
              poya:
                "bg-yellow-500 text-white font-medium hover:bg-yellow-600 hover:text-white rounded-md",
              today: "border-2 border-primary text-primary font-bold",
            }}
            className="rounded-md"
          />

          <div className="flex justify-center gap-4 mt-2 text-xs text-muted-foreground flex-wrap">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-red-500 rounded-sm"></div>
              <span>Holiday</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-yellow-500 rounded-sm"></div>
              <span>Poya Day</span>
            </div>
          </div>
          <p className="mt-3 text-center text-[11px] text-slate-500">
            {nationalStatus === "loading" ? "Loading Sri Lanka holidays..." : nationalStatus === "unavailable" ? `Sri Lanka holidays unavailable for ${calendarYear}. Saved company holidays remain available.` : "Sri Lanka holidays: Nivadu. Select a date to add it to payroll."}
          </p>
        </CardContent>
      </Card>

      <Dialog open={showDialog} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Holidays on {selectedDate ? formatCompanyDate(selectedDate) : ""}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {selectedDate && nationalHolidays.some(h => h.date === format(selectedDate, "yyyy-MM-dd")) && (
              <div className="space-y-2 rounded-lg border border-blue-100 bg-blue-50/50 p-3">
                <h4 className="text-sm font-semibold text-slate-700">Sri Lanka holidays</h4>
                {nationalHolidays.filter(h => h.date === format(selectedDate, "yyyy-MM-dd")).map(h => (
                  <div key={h.id} className="space-y-1 text-xs text-slate-600">
                    <p className="font-semibold text-slate-800">{h.name}{h.tentative ? " (tentative)" : ""}</p>
                    <p>{[...(h.poya ? ["Poya"] : []), ...h.categories.map(c => c[0].toUpperCase() + c.slice(1))].join(" · ")}</p>
                    {!selectedDateHolidays.length && <button type="button" className="font-semibold text-blue-600 hover:underline" onClick={() => { setNewHolidayName(h.name); setNewHolidayTypeId(singlePayrollType(h, holidayTypes)); }}>Use this holiday below</button>}
                  </div>
                ))}
                <p className="text-[11px] text-slate-500">Source: Nivadu. Only saved company holidays affect payroll.</p>
              </div>
            )}
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-muted-foreground">
                Existing Holidays
              </h4>

              <ScrollArea className="h-[220px] w-full rounded-md border p-4">
                {selectedDateHolidays.length === 0 ? (
                  <div className="text-sm text-center text-muted-foreground py-8">
                    No holidays for this date.
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {selectedDateHolidays.map((h) => (
                      <li
                        key={h.id}
                        className="flex flex-col p-3 border rounded-lg bg-card gap-2"
                      >
                        {editingHoliday?.id === h.id ? (
                          <div className="space-y-3">
                            <Input
                              value={editingHoliday.name}
                              onChange={(e) =>
                                setEditingHoliday((prev) => ({
                                  ...prev,
                                  name: e.target.value,
                                }))
                              }
                              placeholder="Holiday Name"
                            />

                            <div className="space-y-2">
                              <Label>Holiday Type</Label>
                              <Select
                                value={editingHoliday.holiday_type_id}
                                onValueChange={(value) =>
                                  setEditingHoliday((prev) => ({
                                    ...prev,
                                    holiday_type_id: value,
                                  }))
                                }
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder="Select holiday type" />
                                </SelectTrigger>
                                <SelectContent>
                                  {holidayTypes.map((type) => (
                                    <SelectItem
                                      key={type.id}
                                      value={String(type.id)}
                                    >
                                      {type.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setEditingHoliday(null)}
                              >
                                Cancel
                              </Button>
                              <Button size="sm" onClick={saveEditedHoliday}>
                                Save
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="font-medium">{h.name}</p>
                              <div className="flex gap-2 mt-1 flex-wrap">
                                {h.holiday_type_name && (
                                  <Badge
                                    variant="secondary"
                                    className={getBadgeClass(h.holiday_type_name)}
                                  >
                                    {h.holiday_type_name}
                                  </Badge>
                                )}
                              </div>
                            </div>

                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => startEditHoliday(h)}
                              >
                                <Pencil className="w-4 h-4 text-muted-foreground hover:text-primary" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => deleteHoliday(h.id)}
                              >
                                <Trash2 className="w-4 h-4 text-muted-foreground hover:text-destructive" />
                              </Button>
                            </div>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </ScrollArea>
            </div>

            <div className="space-y-3 border-t pt-4">
              <h4 className="text-sm font-medium flex items-center gap-2">
                <Plus className="w-4 h-4" /> Add New Holiday
              </h4>

              <div className="grid gap-4">
                <div className="space-y-2">
                  <Label>Holiday Name</Label>
                  <Input
                    placeholder="Holiday Name"
                    value={newHolidayName}
                    onChange={(e) => setNewHolidayName(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Holiday Type</Label>
                  <Select
                    value={newHolidayTypeId}
                    onValueChange={setNewHolidayTypeId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select holiday type" />
                    </SelectTrigger>
                    <SelectContent>
                      {holidayTypes.map((type) => (
                        <SelectItem key={type.id} value={String(type.id)}>
                          {type.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Button onClick={addHoliday} className="w-full">
                  Add Holiday
                </Button>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
