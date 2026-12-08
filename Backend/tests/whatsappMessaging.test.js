const test = require("node:test");
const assert = require("node:assert/strict");
const { sendWhatsAppMedia } = require("../services/whatsappMessaging");

test("sends only after WhatsApp messaging functions are ready", async () => {
  const calls = [];
  const instance = { pupPage: { waitForFunction: async () => { calls.push("ready"); } }, sendMessage: async () => { calls.push("send"); return { id: "message" }; } };
  await sendWhatsAppMedia(instance, "chat", {});
  assert.deepEqual(calls, ["ready", "send"]);
});

test("does not send when WhatsApp messaging is unavailable", async () => {
  let sent = false;
  const instance = { pupPage: { waitForFunction: async () => { throw new Error("timeout"); } }, sendMessage: async () => { sent = true; } };
  await assert.rejects(sendWhatsAppMedia(instance, "chat", {}), /not ready/);
  assert.equal(sent, false);
});

test("reports an unconfirmed send without retrying", async () => {
  let calls = 0;
  const instance = { pupPage: { waitForFunction: async () => {} }, sendMessage: async () => { calls++; return undefined; } };
  await assert.rejects(sendWhatsAppMedia(instance, "chat", {}), /did not confirm/);
  assert.equal(calls, 1);
});
