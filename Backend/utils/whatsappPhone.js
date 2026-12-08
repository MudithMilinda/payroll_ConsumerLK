// Normalize Sri Lankan numbers and explicitly international numbers without
// guessing the country for other local formats.
function normalizeWhatsAppNumber(input) {
  const text = String(input || "").trim();
  if (!/^\+?\d{7,15}$/.test(text)) return null;
  const digits = text.replace(/^\+/, "");
  if (/^0\d{9}$/.test(digits)) return `94${digits.slice(1)}`;
  if (/^94\d{9}$/.test(digits)) return digits;
  if (text.startsWith("+") && digits.length >= 8 && digits.length <= 15 && !digits.startsWith("0")) return digits;
  return null;
}

module.exports = { normalizeWhatsAppNumber };
