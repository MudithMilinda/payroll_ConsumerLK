const test = require("node:test");
const assert = require("node:assert/strict");
const { guardWhatsAppInjection } = require("../services/whatsappInjectionGuard");

test("concurrent injections are serialized", async () => {
  let active = 0;
  let maxActive = 0;
  let release;
  const first = new Promise(resolve => { release = resolve; });
  const client = { inject: async () => { active++; maxActive = Math.max(active, maxActive); await first; active--; } };
  guardWhatsAppInjection(client, error => { throw error; });
  const one = client.inject();
  const two = client.inject();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(active, 1);
  release();
  await Promise.all([one, two]);
  assert.equal(maxActive, 1);
});

test("other injection errors are reported to the connection handler", async () => {
  let failure;
  const client = { inject: async () => { throw new Error("network failed"); } };
  guardWhatsAppInjection(client, error => { failure = error; });
  await client.inject();
  assert.equal(failure.message, "network failed");
});

test("overlapping sync callbacks initialize only once", async () => {
  let exposed, calls = 0, release;
  const waiting = new Promise(resolve => { release = resolve; });
  const client = {
    pupPage: { exposeFunction: async (name, callback) => { exposed = callback; } },
    inject: async function () { await this.pupPage.exposeFunction("onAppStateHasSyncedEvent", async () => { calls++; await waiting; }); },
  };
  guardWhatsAppInjection(client, error => { throw error; });
  await client.inject();
  const first = exposed(), second = exposed();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 1);
  release();
  await Promise.all([first, second]);
  await exposed();
  assert.equal(calls, 2);
});

test("sync callback failures reach the connection handler", async () => {
  let exposed, failure;
  const client = {
    pupPage: { exposeFunction: async (name, callback) => { exposed = callback; } },
    inject: async function () { await this.pupPage.exposeFunction("onAppStateHasSyncedEvent", async () => { throw new Error("listener setup failed"); }); },
  };
  guardWhatsAppInjection(client, error => { failure = error; });
  await client.inject();
  await exposed();
  assert.equal(failure.message, "listener setup failed");
});
