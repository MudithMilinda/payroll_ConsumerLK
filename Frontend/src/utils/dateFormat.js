export const DATE_FORMATS = {
  "YYYY-MM-DD": "YYYY-MM-DD",
  "DD/MM/YYYY": "DD/MM/YYYY",
  "MM/DD/YYYY": "MM/DD/YYYY",
  "DD-MM-YYYY": "DD-MM-YYYY",
};

export const DEFAULT_DATE_FORMAT = "YYYY-MM-DD";
const STORAGE_KEY = "companyDateFormat";

export const getDateFormat = () => {
  const value = localStorage.getItem(STORAGE_KEY);
  return DATE_FORMATS[value] ? value : DEFAULT_DATE_FORMAT;
};

export const setDateFormat = (value) => {
  localStorage.setItem(STORAGE_KEY, DATE_FORMATS[value] ? value : DEFAULT_DATE_FORMAT);
  window.dispatchEvent(new Event("company-date-format-changed"));
};

const pad = (value) => String(value).padStart(2, "0");

// Display only: storage and date inputs remain YYYY-MM-DD.
export const formatCompanyDate = (value, fallback = "") => {
  // Date-only API values must be interpreted locally. `new Date("YYYY-MM-DD")`
  // is UTC and can otherwise display the previous day in some time zones.
  const dateOnly = typeof value === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : (value instanceof Date ? value : new Date(value));
  if (Number.isNaN(date.getTime())) return fallback;
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  switch (getDateFormat()) {
    case "DD/MM/YYYY": return `${day}/${month}/${year}`;
    case "MM/DD/YYYY": return `${month}/${day}/${year}`;
    case "DD-MM-YYYY": return `${day}-${month}-${year}`;
    default: return `${year}-${month}-${day}`;
  }
};

const isValidDateParts = (year, month, day) => {
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
};

// Converts an Excel/user-entered date to the ISO value expected by the API.
// It accepts both the company format and ISO so older import files continue to work.
export const normalizeCompanyDate = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  if (typeof value !== "string") return value;
  const text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;

  const match = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(text);
  if (!match) return value;
  const [, first, second, yearText] = match;
  const [month, day] = getDateFormat() === "MM/DD/YYYY"
    ? [Number(first), Number(second)]
    : [Number(second), Number(first)];
  const year = Number(yearText);
  return isValidDateParts(year, month, day) ? `${year}-${pad(month)}-${pad(day)}` : value;
};

const convertExcelValue = (value) => {
  if (value instanceof Date) return formatCompanyDate(value);
  if (typeof value !== "string") return value;
  if (value.includes("YYYY-MM-DD")) return value.replaceAll("YYYY-MM-DD", getDateFormat());
  // Do not alter identifiers or free text: only complete ISO date/date-time values.
  if (!/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value)) return value;
  return formatCompanyDate(value.slice(0, 10));
};

const convertExcelData = (value, mode) => {
  if (Array.isArray(value)) return value.map((item) => convertExcelData(item, mode));
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, convertExcelData(item, mode)]));
  }
  return mode === "export" ? convertExcelValue(value) : normalizeCompanyDate(value);
};

const patchXlsx = (xlsx) => {
  const utils = xlsx?.utils;
  if (!utils || utils.__companyDateFormatInstalled) return;
  Object.defineProperty(utils, "__companyDateFormatInstalled", { value: true });

  ["json_to_sheet", "aoa_to_sheet"].forEach((method) => {
    const original = utils[method];
    if (!original) return;
    utils[method] = (data, ...args) => original.call(utils, convertExcelData(data, "export"), ...args);
  });

  if (utils.sheet_add_json) {
    const original = utils.sheet_add_json;
    utils.sheet_add_json = (sheet, data, ...args) => original.call(utils, sheet, convertExcelData(data, "export"), ...args);
  }

  if (utils.sheet_to_json) {
    const original = utils.sheet_to_json;
    utils.sheet_to_json = (sheet, ...args) => convertExcelData(original.call(utils, sheet, ...args), "import");
  }
};

// All client-side Excel modules use one of these packages. Adapting the shared
// conversion methods applies the saved format to exports and accepts it on import.
export const installCompanyExcelDateFormat = (xlsx, xlsxStyle) => {
  patchXlsx(xlsx);
  patchXlsx(xlsxStyle);
};

// Existing screens commonly use Date#toLocaleDateString. Adapt those display
// calls centrally without changing date calculations or values sent to APIs.
export const installCompanyDateFormat = () => {
  if (Date.prototype.__companyDateFormatInstalled) return;
  const nativeToLocaleDateString = Date.prototype.toLocaleDateString;
  Object.defineProperty(Date.prototype, "__companyDateFormatInstalled", {
    value: true, configurable: false, enumerable: false,
  });
  Date.prototype.toLocaleDateString = function companyDateToLocaleDateString(locale, options) {
    if (Number.isNaN(this.getTime())) return nativeToLocaleDateString.call(this, locale, options);
    return formatCompanyDate(this);
  };
};
