import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { Button } from 'components/ui/Button';
import { Badge } from 'components/ui/Badge';
import {
  calculateSalaryPeriodForDate,
  getNextSalaryPeriod,
  getPreviousSalaryPeriod,
  formatPeriodForAPI,
} from 'utils/salaryCycleHelper';

/**
 * Reusable Salary Period Filter Component
 * Displays current salary period with navigation arrows
 * Calls onPeriodChange when period changes
 */
export function SalaryPeriodFilter({
  companySettings,
  onPeriodChange,
  compact = false,
}) {
  const [currentPeriod, setCurrentPeriod] = useState(null);

  useEffect(() => {
    if (companySettings?.salary_start_day && companySettings?.salary_end_day) {
      const period = calculateSalaryPeriodForDate(
        new Date(),
        companySettings.salary_start_day,
        companySettings.salary_end_day
      );
      setCurrentPeriod(period);
      if (onPeriodChange) {
        const apiDates = formatPeriodForAPI(period);
        onPeriodChange({
          ...period,
          dateFrom: apiDates.dateFrom,
          dateTo: apiDates.dateTo,
        });
      }
    }
  }, [companySettings, onPeriodChange]);

  const handlePrevious = () => {
    if (!currentPeriod) return;
    const prevPeriod = getPreviousSalaryPeriod(
      currentPeriod.periodStart,
      companySettings.salary_start_day,
      companySettings.salary_end_day
    );
    setCurrentPeriod(prevPeriod);
    if (onPeriodChange) {
      const apiDates = formatPeriodForAPI(prevPeriod);
      onPeriodChange({
        ...prevPeriod,
        dateFrom: apiDates.dateFrom,
        dateTo: apiDates.dateTo,
      });
    }
  };

  const handleNext = () => {
    if (!currentPeriod) return;
    const nextPeriod = getNextSalaryPeriod(
      currentPeriod.periodStart,
      companySettings.salary_start_day,
      companySettings.salary_end_day
    );
    setCurrentPeriod(nextPeriod);
    if (onPeriodChange) {
      const apiDates = formatPeriodForAPI(nextPeriod);
      onPeriodChange({
        ...nextPeriod,
        dateFrom: apiDates.dateFrom,
        dateTo: apiDates.dateTo,
      });
    }
  };

  if (!currentPeriod) {
    return <div className="text-gray-500 text-sm">Loading salary period...</div>;
  }

  if (compact) {
    return (
      <div className="flex items-center gap-2 bg-blue-50 p-2 rounded-lg border border-blue-200">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={handlePrevious}
        >
          <ChevronLeft className="h-3 w-3" />
        </Button>
        <span className="text-xs font-semibold text-blue-900 whitespace-nowrap px-2">
          {currentPeriod.displayText}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={handleNext}
        >
          <ChevronRight className="h-3 w-3" />
        </Button>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-r from-blue-50 to-blue-100 border border-blue-200 rounded-xl p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-blue-600" />
          <div>
            <p className="text-xs font-semibold text-blue-600 uppercase">
              Current Salary Period
            </p>
            <p className="text-sm font-bold text-blue-900">
              {currentPeriod.displayText}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            onClick={handlePrevious}
            className="bg-white hover:bg-blue-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Badge variant="secondary" className="bg-blue-500 text-white">
            Day {companySettings?.salary_start_day} - Day{' '}
            {companySettings?.salary_end_day}
          </Badge>
          <Button
            variant="outline"
            size="icon"
            onClick={handleNext}
            className="bg-white hover:bg-blue-50"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export default SalaryPeriodFilter;
