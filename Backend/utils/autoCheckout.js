const DAY_MS = 24 * 60 * 60 * 1000;

// The synthetic checkout cannot precede the last IN and is due only after the
// configured number of complete days has elapsed since the shift ended.
function getAutoCheckoutTime({ enabled, days, shiftEnd, lastCheckIn, now = new Date() }) {
  if (!enabled || !Number.isInteger(days) || days < 1) return null;
  if (!(shiftEnd instanceof Date) || !(lastCheckIn instanceof Date) || !(now instanceof Date)) return null;
  const end = shiftEnd.getTime(), checkIn = lastCheckIn.getTime(), current = now.getTime();
  if (![end, checkIn, current].every(Number.isFinite) || checkIn >= end || current < end + days * DAY_MS) return null;
  return new Date(end);
}

module.exports = { getAutoCheckoutTime };
