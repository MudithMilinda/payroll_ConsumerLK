import React, { useState, useEffect } from "react";
import { IconTrendingUp } from "@tabler/icons-react";
import { differenceInDays, isSameDay, parseISO } from "date-fns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "components/ui/Card";
import { Badge } from "components/ui/Badge";
import axios from "api/axios";

export function UpcomingIncrements() {
    const [increments, setIncrements] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchIncrements = async () => {
            try {
                const res = await axios.get("/dashboard/increments");
                setIncrements(res.data);
            } catch (err) {
                console.error("Error fetching increments:", err);
            } finally {
                setLoading(false);
            }
        };
        fetchIncrements();
    }, []);

    const today = new Date();

    const upcomingIncrements = increments
        .map((inc) => {
            const effectiveDate = typeof inc.effectiveDate === 'string' ? parseISO(inc.effectiveDate) : new Date(inc.effectiveDate);
            const isToday = isSameDay(effectiveDate, today);

            return {
                ...inc,
                effectiveDate,
                daysUntil: isToday ? 0 : differenceInDays(effectiveDate, today),
                isToday,
            };
        })
        .sort((a, b) => a.daysUntil - b.daysUntil)
        .slice(0, 5);

    if (loading) return null;
    if (upcomingIncrements.length === 0) return null;

    return (
        <Card className="bg-gradient-to-r from-emerald-50/80 to-teal-50/80 border-emerald-200/80 shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2 pt-3 px-4">
                <div>
                    <CardTitle className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                        <IconTrendingUp className="h-4 w-4 text-emerald-500 shrink-0" />
                        Expiring Salary Records
                    </CardTitle>
                    <CardDescription className="text-[11px] text-slate-500">
                        Increments due within 7 days
                    </CardDescription>
                </div>

                <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 font-bold text-[10px] shrink-0">
                    {upcomingIncrements.length} upcoming
                </Badge>
            </CardHeader>

            <CardContent className="flex flex-col gap-2 pt-1 pb-3 px-3">
                {upcomingIncrements.map((increment, idx) => (
                    <div
                        key={idx}
                        className={`flex items-center justify-between p-2.5 rounded-xl border transition-all hover:shadow-xs ${increment.isToday
                            ? "bg-gradient-to-r from-yellow-100 to-amber-100 border-yellow-300 ring-1 ring-yellow-400"
                            : "bg-white border-emerald-100 hover:border-emerald-200"
                            }`}
                    >
                        <div className="flex items-center gap-2.5 overflow-hidden">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-xs">
                                {increment.name
                                    ? increment.name
                                        .split(" ")
                                        .map(n => n[0])
                                        .join("")
                                    : "U"}
                            </div>

                            <div className="overflow-hidden">
                                <h4 className="font-bold text-xs text-slate-800 truncate">{increment.name}</h4>
                                <p className="text-[10px] font-medium text-slate-400 truncate">
                                    {increment.department || "Team Member"}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            {increment.increment_amount > 0 && (
                                <span className="text-[11px] font-bold text-emerald-700">
                                    +LKR {increment.increment_amount.toLocaleString()}
                                </span>
                            )}
                            {increment.increment_percentage > 0 && (
                                <span className="text-[11px] font-bold text-emerald-700">
                                    +{increment.increment_percentage}%
                                </span>
                            )}

                            <Badge
                                variant="outline"
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${increment.isToday
                                    ? "bg-yellow-200 text-yellow-800 border-yellow-400"
                                    : increment.daysUntil <= 3
                                        ? "bg-emerald-100 text-emerald-700 border-emerald-300"
                                        : "bg-slate-100 text-slate-600 border-slate-200"
                                    }`}
                            >
                                {increment.isToday
                                    ? "💰 Today!"
                                    : `${increment.daysUntil} days`}
                            </Badge>
                        </div>
                    </div>
                ))}
            </CardContent>
        </Card>
    );
}
