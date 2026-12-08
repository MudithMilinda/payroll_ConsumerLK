const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeWhatsAppNumber } = require("../utils/whatsappPhone");

test("normalizes Sri Lankan numbers and preserves explicit international numbers", () => {
  assert.equal(normalizeWhatsAppNumber("0771234567"), "94771234567");
  assert.equal(normalizeWhatsAppNumber("+94771234567"), "94771234567");
  assert.equal(normalizeWhatsAppNumber("+442071234567"), "442071234567");
});

test("does not guess the country for ambiguous or malformed numbers", () => {
  assert.equal(normalizeWhatsAppNumber("1234567"), null);
  assert.equal(normalizeWhatsAppNumber("077-123-4567"), null);
  assert.equal(normalizeWhatsAppNumber(""), null);
});
