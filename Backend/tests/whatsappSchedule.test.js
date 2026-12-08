const test = require("node:test");
const assert = require("node:assert/strict");
const dbPath = require.resolve("../config/db");
const connectionPath = require.resolve("../services/whatsappConnection");
const modulePath = require.resolve("../services/whatsappSchedule");

function setup(connected) {
  let status = "pending", sent = 0;
  const pool = { query: async (sql, params = []) => {
    if (sql.startsWith("SELECT r.id")) return [[{ id: 1, phone: "0712345678", message: "Hello", attachment_data: null }]];
    if (sql.includes("SET status='sending'")) { if (status !== "pending") return [{ affectedRows: 0 }]; status = "sending"; return [{ affectedRows: 1 }]; }
    if (sql.includes("SET status=?, error_message=?")) { status = params[0]; return [{ affectedRows: 1 }]; }
    return [{ affectedRows: 0 }];
  } };
  const connection = { getWhatsAppEnabled: async () => true, getWhatsAppStatus: () => ({ status: connected ? "connected" : "disconnected" }), sendScheduledMessage: async () => { sent++; return { status: "sent" }; } };
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: pool };
  require.cache[connectionPath] = { id: connectionPath, filename: connectionPath, loaded: true, exports: connection };
  delete require.cache[modulePath];
  return { worker: require(modulePath), getState: () => ({ status, sent }) };
}

test("offline messages remain pending until WhatsApp reconnects", async () => {
  const { worker, getState } = setup(false);
  await worker.runScheduledWhatsApp();
  assert.deepEqual(getState(), { status: "pending", sent: 0 });
});

test("a claimed recipient is not sent twice by subsequent checks", async () => {
  const { worker, getState } = setup(true);
  await worker.runScheduledWhatsApp();
  await worker.runScheduledWhatsApp();
  assert.deepEqual(getState(), { status: "sent", sent: 1 });
});
