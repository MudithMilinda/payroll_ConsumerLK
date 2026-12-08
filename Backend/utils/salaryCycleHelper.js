
/**
 * Helper to get a date safely without overflowing into the next month
 * If the day is greater than the max days in the month, it clamps to the last day.
 */
function getClampedDate(year, monthIndex, day) {
  // Use new Date(year, monthIndex + 1, 0) to get the last day of the month
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const clampedDay = Math.min(day, lastDay);
  return new Date(year, monthIndex, clampedDay);
}

/**
 * Calculate salary period dates based on salary_start_day and salary_end_day
 * @param {number|string} month - Month (1-12)
 * @param {number|string} year - Year (YYYY)
 * @param {number|string} salaryStartDay - Day of month when salary period starts (1-31)
 * @param {number|string} salaryEndDay - Day of month when salary period ends (1-31)
 * @returns {Object} - { periodStart: Date, periodEnd: Date, startDateStr: string, endDateStr: string }
 */
function calculateSalaryPeriodDates(month, year, salaryStartDay, salaryEndDay) {
  month = parseInt(month);
  year = parseInt(year);
  salaryStartDay = parseInt(salaryStartDay);
  salaryEndDay = parseInt(salaryEndDay);

  let periodStart, periodEnd;

  if (salaryStartDay <= salaryEndDay) {
    periodStart = getClampedDate(year, month - 1, salaryStartDay);
    periodEnd = getClampedDate(year, month - 1, salaryEndDay);
  } else {
    // If start day > end day, the period spans two calendar months
    // New Logic: The month name represents the period that ENDS in that month.
    // e.g., January 2026 (26th to 25th) = Dec 26, 2025 to Jan 25, 2026
    periodEnd = getClampedDate(year, month - 1, salaryEndDay);
    periodStart = getClampedDate(year, month - 2, salaryStartDay);
  }

  const startDateStr = formatDateToString(periodStart);
  const endDateStr = formatDateToString(periodEnd);

  return {
    periodStart,
    periodEnd,
    startDateStr,
    endDateStr,
    month,
    year,
  };
}

/**
 * Get current salary period based on today's date
 * @param {number|string} salaryStartDay - Day of month when salary period starts (1-31)
 * @param {number|string} salaryEndDay - Day of month when salary period ends (1-31)
 * @returns {Object} - Current salary period dates and range
 */
function getCurrentSalaryPeriod(salaryStartDay, salaryEndDay) {
  const today = new Date();
  const currentMonth = today.getMonth() + 1; // 1-12
  const currentYear = today.getFullYear();
  const currentDay = today.getDate();

  salaryStartDay = parseInt(salaryStartDay);
  salaryEndDay = parseInt(salaryEndDay);

  let periodMonth = currentMonth;
  let periodYear = currentYear;

  if (salaryStartDay <= salaryEndDay) {
    if (currentDay < salaryStartDay) {
      periodMonth = currentMonth - 1 || 12;
      periodYear = (periodMonth === 12) ? currentYear - 1 : currentYear;
    } else if (currentDay > salaryEndDay) {
      periodMonth = currentMonth + 1;
      if (periodMonth > 12) {
        periodMonth = 1;
        periodYear = currentYear + 1;
      }
    }
  } else {
    if (currentDay >= salaryStartDay) {
      periodMonth = currentMonth + 1;
      if (periodMonth > 12) {
        periodMonth = 1;
        periodYear = currentYear + 1;
      }
    } else if (currentDay <= salaryEndDay) {
    } else {
    }
  }

  return calculateSalaryPeriodDates(periodMonth, periodYear, salaryStartDay, salaryEndDay);
}

/**
 * Format date to YYYY-MM-DD string
 * @param {Date} date - Date object
 * @returns {string} - Formatted date string
 */
function formatDateToString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Format date to YYYY-MM-DD HH:MM:SS string
 * @param {Date} date - Date object
 * @returns {string} - Formatted datetime string
 */
function formatDateTimeToString(date) {
  const dateStr = formatDateToString(date);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${dateStr} ${hours}:${minutes}:${seconds}`;
}

/**
 * Get the salary period (month and year) that a specific calendar date belongs to.
 * This handles both same-month and cross-month cycles and respects month lengths.
 * 
 * @param {Date|string} date - The calendar date
 * @param {number} salaryStartDay - 1-31
 * @param {number} salaryEndDay - 1-31
 * @returns {Object} - { month, year }
 */
function getSalaryPeriodForDate(date, salaryStartDay, salaryEndDay) {
  const d = new Date(date);
  const day = d.getDate();
  const month = d.getMonth() + 1;
  const year = d.getFullYear();

  salaryStartDay = parseInt(salaryStartDay);
  salaryEndDay = parseInt(salaryEndDay);

  const lastDay = new Date(year, month, 0).getDate();
  const effectiveStartDay = Math.min(salaryStartDay, lastDay);
  const effectiveEndDay = Math.min(salaryEndDay, lastDay);

  let periodMonth = month;
  let periodYear = year;

  if (salaryStartDay <= salaryEndDay) {
    if (day < effectiveStartDay) {
      periodMonth = month - 1;
    } else if (day > effectiveEndDay) {
      periodMonth = month + 1;
    }
  } else {
    // Cross-month cycle (e.g., 26th to 25th)
    // If day is on or after start, it belongs to the period ENDING in the NEXT month
    if (day >= effectiveStartDay) {
      periodMonth = month + 1;
    }
  }

  // Handle year wrap
  if (periodMonth > 12) {
    periodMonth = 1;
    periodYear += 1;
  } else if (periodMonth < 1) {
    periodMonth = 12;
    periodYear -= 1;
  }

  return { month: periodMonth, year: periodYear };
}

module.exports = {
  calculateSalaryPeriodDates,
  getCurrentSalaryPeriod,
  getSalaryPeriodForDate,
  formatDateToString,
  formatDateTimeToString,
};
