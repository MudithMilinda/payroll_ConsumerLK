const fs = require("fs");
const path = require("path");

// Chrome rebuilds these caches; Local Storage, IndexedDB and login keys stay intact.
function clearWhatsAppBrowserCache(sessionPath) {
  const profile = path.join(sessionPath, "session");
  try {
    fs.lstatSync(path.join(profile, "SingletonLock"));
    return false; // Never modify a profile while Chrome may be using it.
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  for (const name of ["Cache", "Code Cache"]) {
    fs.rmSync(path.join(profile, "Default", name), { recursive: true, force: true });
  }
  return true;
}

async function removeWhatsAppSession(sessionPath) {
  const profile = path.join(sessionPath, "session");
  try {
    await fs.promises.lstat(path.join(profile, "SingletonLock"));
    throw new Error("The WhatsApp browser profile is still in use. Close the other browser process and try again.");
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}

module.exports = { clearWhatsAppBrowserCache, removeWhatsAppSession };
