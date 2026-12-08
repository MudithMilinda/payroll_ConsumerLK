import React, { useState, useEffect } from "react";
import { IconCake } from "@tabler/icons-react";
import { format, differenceInDays, addYears, isSameDay, parseISO } from "date-fns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "components/ui/Card";
import { Badge } from "components/ui/Badge";
import axios from "api/axios";

export function BirthdayReminders() {
    const [employees, setEmployees] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchBirthdays = async () => {
            try {
                const res = await axios.get("/dashboard/birthdays");
                setEmployees(res.data);
            } catch (err) {
                console.error("Error fetching birthdays:", err);
            } finally {
                setLoading(false);
            }
        };
        fetchBirthdays();
    }, []);

    const today = new Date();

    const upcomingBirthdays = employees
        .map((emp) => {
            // Handle dob being a string from API
            const dob = typeof emp.dob === 'string' ? parseISO(emp.dob) : new Date(emp.dob);

            const thisYearBirthday = new Date(
                today.getFullYear(),
                dob.getMonth(),
                dob.getDate()
            );

            const nextBirthday =
                thisYearBirthday < today && !isSameDay(thisYearBirthday, today)
                    ? addYears(thisYearBirthday, 1)
                    : thisYearBirthday;

            const isToday = isSameDay(nextBirthday, today);

            return {
                ...emp,
                nextBirthday,
                daysUntil: isToday ? 0 : differenceInDays(nextBirthday, today),
                isToday,
            };
        })
        .sort((a, b) => a.daysUntil - b.daysUntil)
        .filter(b => b.daysUntil <= 30) // Only show birthdays within 30 days
        .slice(0, 10); // show more entries now that the list can scroll

    if (loading) return null;
    if (upcomingBirthdays.length === 0) return null;

    return (
        <Card className="bg-gradient-to-r from-pink-50/80 to-purple-50/80 border-pink-200/80 shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2 pt-3 px-4">
                <div>
                    <CardTitle className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                        <IconCake className="h-4 w-4 text-pink-500 shrink-0" />
                        Birthday Reminders
                    </CardTitle>
                    <CardDescription className="text-[11px] text-slate-500">
                        Celebrate our team members!
                    </CardDescription>
                </div>

                <Badge variant="secondary" className="bg-pink-100 text-pink-700 font-bold text-[10px] shrink-0">
                    {upcomingBirthdays.filter(b => b.daysUntil <= 7).length} this week
                </Badge>
            </CardHeader>

            <CardContent className="pt-1 pb-3 px-3">
                {/* Scrollable list: shows ~3 rows before scrolling kicks in.
                    max-h is tuned to roughly 3 item-rows (each ~52px + 8px gap). */}
                <div
                    className="flex flex-col gap-2 overflow-y-auto pr-1"
                    style={{
                        maxHeight: upcomingBirthdays.length > 3 ? 196 : "none",
                        scrollbarWidth: "thin",
                    }}
                >
                    {upcomingBirthdays.map((birthday, idx) => (
                        <div
                            key={idx}
                            className={`flex items-center justify-between p-2.5 rounded-xl border transition-all hover:shadow-xs shrink-0 ${birthday.isToday
                                ? "bg-gradient-to-r from-amber-50 to-orange-50 border-amber-300 ring-1 ring-amber-400"
                                : "bg-white border-pink-100 hover:border-pink-200"
                                }`}
                        >
                            <div className="flex items-center gap-2.5 overflow-hidden">
                                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-400 to-purple-500 flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-xs">
                                    {birthday.name
                                        ? birthday.name
                                            .split(" ")
                                            .map(n => n[0])
                                            .join("")
                                        : "U"}
                                </div>

                                <div className="overflow-hidden">
                                    <h4 className="font-bold text-xs text-slate-800 truncate">{birthday.name}</h4>
                                    <p className="text-[10px] font-medium text-slate-400 truncate">
                                        {birthday.department || "Team Member"}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[11px] text-pink-600 font-bold">
                                    {format(birthday.nextBirthday, "MMM d")}
                                </span>

                                <Badge
                                    variant="outline"
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${birthday.isToday
                                        ? "bg-yellow-200 text-yellow-900 border-yellow-400"
                                        : birthday.daysUntil <= 3
                                            ? "bg-pink-100 text-pink-700 border-pink-300"
                                            : "bg-slate-100 text-slate-600 border-slate-200"
                                        }`}
                                >
                                    {birthday.isToday
                                        ? "🎂 Today!"
                                        : `${birthday.daysUntil} days`}
                                </Badge>
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}