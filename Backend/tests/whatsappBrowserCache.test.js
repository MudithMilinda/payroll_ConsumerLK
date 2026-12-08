const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { clearWhatsAppBrowserCache, removeWhatsAppSession } = require("../services/whatsappBrowserCache");

test("clears rebuildable browser caches while retaining session data", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wa-cache-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const profile = path.join(root, "session", "Default");
  for (const name of ["Cache", "Code Cache", "Local Storage", "IndexedDB"]) {
    fs.mkdirSync(path.join(profile, name), { recursive: true });
    fs.writeFileSync(path.join(profile, name, "data"), "test");
  }
  assert.equal(clearWhatsAppBrowserCache(root), true);
  for (const name of ["Cache", "Code Cache"]) assert.equal(fs.existsSync(path.join(profile, name)), false);
  for (const name of ["Local Storage", "IndexedDB"]) assert.equal(fs.existsSync(path.join(profile, name, "data")), true);
});

test("reset refuses a locked profile and only removes the session after unlock", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wa-reset-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const profile = path.join(root, "session");
  fs.mkdirSync(profile);
  fs.writeFileSync(path.join(profile, "SingletonLock"), "locked");
  fs.writeFileSync(path.join(root, "other-file"), "keep");
  await assert.rejects(removeWhatsAppSession(root), /still in use/);
  assert.equal(fs.existsSync(profile), true);
  fs.unlinkSync(path.join(profile, "SingletonLock"));
  await removeWhatsAppSession(root);
  assert.equal(fs.existsSync(profile), false);
  assert.equal(fs.existsSync(path.join(root, "other-file")), true);
});

test("leaves caches alone when the profile is locked", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wa-lock-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const profile = path.join(root, "session");
  fs.mkdirSync(path.join(profile, "Default", "Cache"), { recursive: true });
  fs.writeFileSync(path.join(profile, "SingletonLock"), "locked");
  assert.equal(clearWhatsAppBrowserCache(root), false);
  assert.equal(fs.existsSync(path.join(profile, "Default", "Cache")), true);
});
