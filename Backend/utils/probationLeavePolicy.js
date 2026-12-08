const DEFAULT_POLICY = Object.freeze({ enabled: false, period: "monthly", unit: "days", allowance: 0, carryForward: false });
const LEAVE_NAME = "Probation Paid Leave";
const isProbationLeave = name => String(name || "").toLowerCase().replace(/[^a-z]/g, "") === "probationpaidleave";

function parseDate(value) {
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error("Invalid leave date.");
  const date = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) throw new Error("Invalid leave date.");
  return date;
}

function addMonthsClamped(date, months) {
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return first;
}
const iso = date => date.toISOString().slice(0, 10);

function allowancePeriod(joinDate, referenceDate, period, months = 6, carryForward = false) {
  const joined = parseDate(joinDate), reference = parseDate(referenceDate);
  if (reference < joined) throw new Error("Leave cannot be before the employee's joining date.");
  if (period === "monthly") {
    const start = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), 1));
    const end = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth() + 1, 0));
    const probationLastDay = addMonthsClamped(joined, Number(months) || 6);
    probationLastDay.setUTCDate(probationLastDay.getUTCDate() - 1);
    return { start: iso(carryForward || start < joined ? joined : start), end: iso(end < probationLastDay ? end : probationLastDay) };
  }
  const end = addMonthsClamped(joined, Number(months) || 6);
  end.setUTCDate(end.getUTCDate() - 1);
  return { start: iso(joined), end: iso(end) };
}

function probationEnd(joinDate, months) { return iso(addMonthsClamped(parseDate(joinDate), Number(months) || 6)); }
function allowanceDays(policy) { return policy.unit === "half_days" ? policy.allowance / 2 : policy.allowance; }
function availableAllowance(policy, joinDate, referenceDate) {
  if (policy.period !== "monthly" || !policy.carryForward) return allowanceDays(policy);
  const joined = parseDate(joinDate), reference = parseDate(referenceDate);
  const months = (reference.getUTCFullYear() - joined.getUTCFullYear()) * 12 + reference.getUTCMonth() - joined.getUTCMonth() + 1;
  return allowanceDays(policy) * Math.max(0, months);
}

function carryForwardFits(policy, joinDate, entries) {
  let used = 0;
  const totals = new Map();
  for (const entry of entries) {
    const month = String(entry.date).slice(0, 7);
    totals.set(month, (totals.get(month) || 0) + Number(entry.days));
  }
  for (const month of [...totals.keys()].sort()) {
    used += totals.get(month);
    if (used > availableAllowance(policy, joinDate, `${month}-01` < joinDate ? joinDate : `${month}-01`) + 0.00001) return false;
  }
  return true;
}

function normalizeProbationLeavePolicy(input) {
  if (!input || typeof input !== "object" || typeof input.enabled !== "boolean") throw new Error("Invalid probation leave setting.");
  if (!["monthly", "probation"].includes(input.period)) throw new Error("Choose monthly or probation-period leave.");
  if (!["days", "half_days"].includes(input.unit)) throw new Error("Choose days or half-day sessions.");
  const amount = input.allowance;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0 || amount > 366) throw new Error("Enter a valid probation leave allowance.");
  if (input.unit === "days" && !Number.isInteger(amount * 2)) throw new Error("Leave days must be in half-day increments.");
  if (input.unit === "half_days" && !Number.isInteger(amount)) throw new Error("The number of half-day sessions must be a whole number.");
  if (input.enabled && amount === 0) throw new Error("Enter an allowance greater than zero when enabled.");
  if (input.carryForward !== undefined && typeof input.carryForward !== "boolean") throw new Error("Invalid carry-forward setting.");
  return { enabled: input.enabled, period: input.period, unit: input.unit, allowance: amount, carryForward: input.period === "monthly" && Boolean(input.carryForward) };
}

async function ensureProbationLeaveTable(pool) {
  await pool.query("CREATE TABLE IF NOT EXISTS probation_leave_settings (id INT PRIMARY KEY, enabled TINYINT(1) NOT NULL DEFAULT 0, period VARCHAR(10) NOT NULL DEFAULT 'monthly', unit VARCHAR(10) NOT NULL DEFAULT 'days', allowance DECIMAL(6,1) NOT NULL DEFAULT 0, carry_forward TINYINT(1) NOT NULL DEFAULT 0)");
  const [columns] = await pool.query("SHOW COLUMNS FROM probation_leave_settings LIKE 'carry_forward'");
  if (!columns.length) {
    try { await pool.query("ALTER TABLE probation_leave_settings ADD COLUMN carry_forward TINYINT(1) NOT NULL DEFAULT 0"); }
    catch (error) { if (error.code !== "ER_DUP_FIELDNAME") throw error; }
  }
}

async function loadProbationLeavePolicy(pool) {
  await ensureProbationLeaveTable(pool);
  const [rows] = await pool.query("SELECT enabled, period, unit, allowance, carry_forward FROM probation_leave_settings WHERE id = 1");
  if (!rows.length) return { ...DEFAULT_POLICY };
  return normalizeProbationLeavePolicy({ enabled: Boolean(Number(rows[0].enabled)), period: rows[0].period === "yearly" ? "probation" : rows[0].period, unit: rows[0].unit, allowance: Number(rows[0].allowance), carryForward: Boolean(Number(rows[0].carry_forward)) });
}

module.exports = { DEFAULT_POLICY, LEAVE_NAME, isProbationLeave, allowancePeriod, probationEnd, allowanceDays, availableAllowance, carryForwardFits, normalizeProbationLeavePolicy, ensureProbationLeaveTable, loadProbationLeavePolicy };
