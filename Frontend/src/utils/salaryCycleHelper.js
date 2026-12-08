/**
 * Salary Cycle Helper - Frontend Utility
 * Handles salary period calculations based on company settings
 */

import { parseISO, format, addMonths, isWithinInterval } from 'date-fns';

/**
 * Calculate salary period for a given date
 * @param {Date|string} date - The date to calculate period for
 * @param {number} salaryStartDay - Salary period start day (1-31)
 * @param {number} salaryEndDay - Salary period end day (1-31)
 * @returns {Object} - { periodStart: Date, periodEnd: Date, displayText: string }
 */
export function calculateSalaryPeriodForDate(date, salaryStartDay, salaryEndDay) {
  if (!date) return null;

  // Parse date if string
  let checkDate = date instanceof Date ? date : parseISO(date);
  
  if (isNaN(checkDate.getTime())) return null;

  const year = checkDate.getFullYear();
  const month = checkDate.getMonth();
  const day = checkDate.getDate();

  salaryStartDay = parseInt(salaryStartDay);
  salaryEndDay = parseInt(salaryEndDay);

  let periodStart, periodEnd;

  if (salaryStartDay <= salaryEndDay) {
    // Period within same month (e.g., 1-15)
    periodStart = new Date(year, month, salaryStartDay);
    periodEnd = new Date(year, month, salaryEndDay);

    // If check date is before start day, use previous month's period
    if (day < salaryStartDay) {
      periodStart = new Date(year, month - 1, salaryStartDay);
      periodEnd = new Date(year, month, salaryEndDay);
    }
  } else {
    // Period spans two months (e.g., 26-25)
    if (day >= salaryStartDay) {
      // We're in first part of period (26th onward)
      periodStart = new Date(year, month, salaryStartDay);
      periodEnd = new Date(year, month + 1, salaryEndDay);
    } else {
      // We're in second part of period (1-25)
      periodStart = new Date(year, month - 1, salaryStartDay);
      periodEnd = new Date(year, month, salaryEndDay);
    }
  }

  const displayText = `${format(periodStart, 'MMM dd, yyyy')} - ${format(periodEnd, 'MMM dd, yyyy')}`;

  return {
    periodStart,
    periodEnd,
    displayText,
    startDateStr: format(periodStart, 'yyyy-MM-dd'),
    endDateStr: format(periodEnd, 'yyyy-MM-dd'),
  };
}

/**
 * Get current salary period
 * @param {number} salaryStartDay
 * @param {number} salaryEndDay
 * @returns {Object} - Current period details
 */
export function getCurrentSalaryPeriod(salaryStartDay, salaryEndDay) {
  return calculateSalaryPeriodForDate(new Date(), salaryStartDay, salaryEndDay);
}

/**
 * Get next salary period
 * @param {Date|string} currentPeriodStart
 * @param {number} salaryStartDay
 * @param {number} salaryEndDay
 * @returns {Object} - Next period details
 */
export function getNextSalaryPeriod(currentPeriodStart, salaryStartDay, salaryEndDay) {
  if (!currentPeriodStart) return null;
  let date = currentPeriodStart instanceof Date ? currentPeriodStart : parseISO(currentPeriodStart);
  const nextDate = addMonths(date, 1);
  return calculateSalaryPeriodForDate(nextDate, salaryStartDay, salaryEndDay);
}

/**
 * Get previous salary period
 * @param {Date|string} currentPeriodStart
 * @param {number} salaryStartDay
 * @param {number} salaryEndDay
 * @returns {Object} - Previous period details
 */
export function getPreviousSalaryPeriod(currentPeriodStart, salaryStartDay, salaryEndDay) {
  if (!currentPeriodStart) return null;
  let date = currentPeriodStart instanceof Date ? currentPeriodStart : parseISO(currentPeriodStart);
  const prevDate = addMonths(date, -1);
  return calculateSalaryPeriodForDate(prevDate, salaryStartDay, salaryEndDay);
}

/**
 * Check if date is within salary period
 * @param {Date|string} date - Date to check
 * @param {Date|string} periodStart - Period start
 * @param {Date|string} periodEnd - Period end
 * @returns {boolean}
 */
export function isDateInSalaryPeriod(date, periodStart, periodEnd) {
  try {
    const checkDate = date instanceof Date ? date : parseISO(date);
    const start = periodStart instanceof Date ? periodStart : parseISO(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : parseISO(periodEnd);

    return isWithinInterval(checkDate, { start, end });
  } catch {
    return false;
  }
}

/**
 * Format dates for API calls
 * @param {Object} period - Period object from calculateSalaryPeriodForDate
 * @returns {Object} - { dateFrom: string, dateTo: string }
 */
export function formatPeriodForAPI(period) {
  if (!period) return { dateFrom: null, dateTo: null };
  return {
    dateFrom: period.startDateStr,
    dateTo: period.endDateStr,
  };
}
