const fs = require("fs");
const path = require("path");
const { Client, LocalAuth } = require("whatsapp-web.js");
const QRCode = require("qrcode");
const { guardWhatsAppInjection } = require("./whatsappInjectionGuard");
const { MessageMedia } = require("whatsapp-web.js");
const { clearWhatsAppBrowserCache, removeWhatsAppSession } = require("./whatsappBrowserCache");
const { waitForWhatsAppMessaging, sendWhatsAppMedia } = require("./whatsappMessaging");

const sessionPath = path.join(__dirname, "..", ".whatsapp-session");
let client = null;
let status = "disconnected";
let qrCode = null;
let errorMessage = null;
let phoneNumber = null;
let loggingOut = false;
let connectionTimer = null;
let cleanupPromise = null;
let initializationPromise = null;

function closeClient(instance) {
  const closing = Promise.resolve().then(() => instance.destroy()).catch(() => {});
  cleanupPromise = closing;
  closing.finally(() => { if (cleanupPromise === closing) cleanupPromise = null; });
  return closing;
}

function clearConnectionTimer() {
  if (connectionTimer) clearTimeout(connectionTimer);
  connectionTimer = null;
}

async function ensureWhatsAppSettings(db) {
  await db.query("CREATE TABLE IF NOT EXISTS whatsapp_settings (id INT PRIMARY KEY, enabled TINYINT(1) NOT NULL DEFAULT 0)");
  await db.query("INSERT IGNORE INTO whatsapp_settings (id, enabled) VALUES (1, 0)");
}

async function getWhatsAppEnabled(db) {
  await ensureWhatsAppSettings(db);
  const [[row]] = await db.query("SELECT enabled FROM whatsapp_settings WHERE id = 1");
  return Number(row.enabled) === 1;
}

function getWhatsAppStatus() { return { status, qrCode, error: errorMessage, phoneNumber }; }

async function getConnectionDiagnostics(instance, stage) {
  const snapshot = { stage, browserOpen: Boolean(instance.pupBrowser?.connected), pageOpen: Boolean(instance.pupPage && !instance.pupPage.isClosed()), clientInfoReady: Boolean(instance.info), interfaceReady: Boolean(instance.interface) };
  if (!snapshot.pageOpen) return snapshot;
  try {
    const pageState = await Promise.race([
      instance.pupPage.evaluate(() => {
        let socket;
        try { socket = window.require?.("WAWebSocketModel")?.Socket; } catch (_) {}
        return {
          documentState: document.readyState,
          webVersionAvailable: Boolean(window.Debug?.VERSION),
          socketState: typeof socket?.state === "string" ? socket.state : null,
          hasSynced: typeof socket?.hasSynced === "boolean" ? socket.hasSynced : null,
          utilitiesLoaded: typeof window.WWebJS !== "undefined",
          syncCallbackRegistered: typeof window.onAppStateHasSyncedEvent === "function",
        };
      }),
      new Promise((_, reject) => { const timeout = setTimeout(() => reject(new Error("diagnostic timeout")), 3000); timeout.unref?.(); }),
    ]);
    return { ...snapshot, ...pageState };
  } catch (error) { return { ...snapshot, diagnosticError: error.message || "Could not inspect WhatsApp Web." }; }
}

async function startWhatsApp() {
  if (loggingOut) throw new Error("WhatsApp logout is in progress.");
  if (cleanupPromise) await cleanupPromise;
  if (loggingOut) throw new Error("WhatsApp logout is in progress.");
  if (client) return;
  fs.mkdirSync(sessionPath, { recursive: true, mode: 0o700 });
  clearWhatsAppBrowserCache(sessionPath);
  const options = { headless: true };
  const browserCandidates = [process.env.PUPPETEER_EXECUTABLE_PATH, process.platform === "darwin" && "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, "Google/Chrome/Application/chrome.exe"), process.env["PROGRAMFILES(X86)"] && path.join(process.env["PROGRAMFILES(X86)"], "Google/Chrome/Application/chrome.exe")].filter(Boolean);
  const installedBrowser = browserCandidates.find(candidate => fs.existsSync(candidate));
  if (installedBrowser) options.executablePath = installedBrowser;
  const instance = new Client({ authStrategy: new LocalAuth({ dataPath: sessionPath }), puppeteer: options });
  guardWhatsAppInjection(instance, (error) => {
    if (client !== instance) return;
    clearConnectionTimer();
    status = "error";
    qrCode = null;
    phoneNumber = null;
    errorMessage = "WhatsApp connection failed. Please try again.";
    client = null;
    console.error("WhatsApp initialization failed:", error?.message || error);
    closeClient(instance);
  }, page => {
    page.on("error", error => { if (client === instance) console.error("WhatsApp browser page crashed:", error?.message || String(error)); });
    page.on("close", () => { if (client === instance) console.error("WhatsApp browser page closed unexpectedly while", connectionStage); });
    instance.pupBrowser?.on("disconnected", () => { if (client === instance) console.error("WhatsApp browser disconnected unexpectedly while", connectionStage); });
  });
  client = instance;
  status = "connecting";
  let connectionStage = "starting browser";
  const startConnectionTimer = () => {
    clearConnectionTimer();
    connectionTimer = setTimeout(async () => {
    if (client !== instance || status !== "connecting") return;
    const diagnostics = await getConnectionDiagnostics(instance, connectionStage);
    if (client !== instance || status !== "connecting") return;
    client = null;
    status = "error";
    errorMessage = "WhatsApp connection timed out. Check the server's internet connection and try again.";
    console.error("WhatsApp initialization timed out while connecting:", JSON.stringify(diagnostics));
    closeClient(instance);
    }, 120000);
    connectionTimer.unref?.();
  };
  startConnectionTimer();
  errorMessage = null;
  phoneNumber = null;
  instance.on("loading_screen", (percent) => { if (client === instance) connectionStage = `loading WhatsApp Web (${Number(percent) || 0}%)`; });
  instance.on("qr", async (qr) => {
    try { const image = await QRCode.toDataURL(qr); if (client === instance) { clearConnectionTimer(); qrCode = image; status = "qr"; } }
    catch { if (client === instance) { clearConnectionTimer(); status = "error"; errorMessage = "Could not generate QR code."; client = null; closeClient(instance); } }
  });
  instance.on("authenticated", () => { if (client === instance) { connectionStage = "authenticated; preparing connection"; status = "connecting"; qrCode = null; startConnectionTimer(); } });
  instance.on("ready", () => { if (client === instance) {
    const wid = instance.info?.wid;
    const serialized = wid?._serialized || (wid?.user && wid?.server ? `${wid.user}@${wid.server}` : "");
    const phone = serialized.match(/^(\d+)(?::\d+)?@(c\.us|s\.whatsapp\.net)$/);
    phoneNumber = phone ? `+${phone[1]}` : null;
    clearConnectionTimer(); status = "connected"; qrCode = null;
  } });
  instance.on("auth_failure", () => { if (client === instance) { clearConnectionTimer(); status = "error"; qrCode = null; phoneNumber = null; errorMessage = "Authentication failed. Restart the connection to try again."; client = null; closeClient(instance); } });
  instance.on("disconnected", () => { if (client === instance) { clearConnectionTimer(); status = "disconnected"; qrCode = null; phoneNumber = null; client = null; } });
  const initializing = instance.initialize().then(() => { if (client !== instance) return closeClient(instance); if (status === "connecting" && connectionStage === "starting browser") connectionStage = "waiting for WhatsApp sync"; }).catch(async (error) => {
    if (client !== instance) { if (instance.pupBrowser?.connected) await closeClient(instance); return; }
    clearConnectionTimer();
    status = "error"; errorMessage = "Could not start WhatsApp. Check the browser configuration on the server."; qrCode = null; client = null;
    console.error("WhatsApp initialization failed:", error?.message || String(error));
    await closeClient(instance);
  });
  initializationPromise = initializing;
  initializing.finally(() => { if (initializationPromise === initializing) initializationPromise = null; });
}

async function stopWhatsApp() {
  clearConnectionTimer();
  const instance = client; client = null; qrCode = null; phoneNumber = null; status = "disconnected"; errorMessage = null;
  if (instance) await closeClient(instance);
  else if (cleanupPromise) await cleanupPromise;
}

async function logoutWhatsApp() {
  if (!client || status !== "connected" || loggingOut) throw new Error("WhatsApp is not connected.");
  const instance = client;
  loggingOut = true;
  try {
    await instance.logout();
    if (client === instance) client = null;
    qrCode = null; phoneNumber = null; status = "disconnected"; errorMessage = null;
  } catch (error) {
    if (client === instance) { status = "error"; errorMessage = "Could not log out. Please check your linked devices and try again."; }
    throw error;
  } finally { loggingOut = false; }
}

async function resetWhatsAppSession() {
  if (loggingOut) throw new Error("WhatsApp logout is already in progress.");
  if (status === "connected") throw new Error("Use log out for a connected account.");
  loggingOut = true;
  try {
    const initializing = initializationPromise;
    await stopWhatsApp();
    if (initializing) {
      let timeout;
      try {
        await Promise.race([initializing, new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error("WhatsApp is still shutting down. Try again shortly.")), 15000); })]);
      } finally { clearTimeout(timeout); }
    }
    if (cleanupPromise) await cleanupPromise;
    await removeWhatsAppSession(sessionPath);
    status = "disconnected"; errorMessage = null; qrCode = null; phoneNumber = null;
  } finally { loggingOut = false; }
}

function hasSavedSession() { return fs.existsSync(path.join(sessionPath, "session")); }

async function sendPayslip(number, html, filename, options = {}) {
  const instance = client;
  if (!instance || status !== "connected") throw new Error("WhatsApp is not connected.");
  await waitForWhatsAppMessaging(instance.pupPage);
  const contact = await instance.getNumberId(number);
  if (!contact) throw new Error("This number is not registered on WhatsApp.");
  const page = await instance.pupBrowser.newPage();
  let pdf;
  try {
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images).filter(image => image.getAttribute("src")).map(image => image.decode()));
    });
    if (options.design) {
      const { applyPayslipFlow, calculateFlowPositions } = require("./generated/payslipRenderer");
      await page.evaluate(({ flow, calculate, design }) => {
        const baselineHeight = item => item.flowHeight ?? item.height;
        // Both functions originate from the application's bundled renderer.
        const calculateFlowPositions = eval(`(${calculate})`);
        const applyFlow = eval(`(${flow})`);
        applyFlow(document.querySelector(".payslip-design-paper"), design);
      }, { flow: applyPayslipFlow.toString(), calculate: calculateFlowPositions.toString(), design: options.design });
    }
    pdf = await page.pdf({ width: `${options.width || 210}mm`, height: `${options.height || 297}mm`, printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  } finally { await page.close(); }
  if (client !== instance || status !== "connected") throw new Error("WhatsApp disconnected before sending.");
  await sendWhatsAppMedia(instance, contact._serialized, new MessageMedia("application/pdf", Buffer.from(pdf).toString("base64"), filename));
}

async function sendScheduledMessage(number, text, attachment) {
  const instance = client;
  if (!instance || status !== "connected") return { status: "pending" };
  let contact;
  try {
    await waitForWhatsAppMessaging(instance.pupPage);
    contact = await instance.getNumberId(number);
  } catch (error) {
    console.error("Scheduled WhatsApp pre-send check failed:", error.message);
    return { status: "pending", reason: "Waiting for WhatsApp to reconnect." };
  }
  if (!contact) return { status: "failed", reason: "Number is not registered on WhatsApp." };
  if (client !== instance || status !== "connected") return { status: "pending" };
  const content = attachment ? new MessageMedia(attachment.type, Buffer.from(attachment.data).toString("base64"), attachment.name) : text;
  const sent = await instance.sendMessage(contact._serialized, content, attachment ? { caption: text, sendMediaAsDocument: !attachment.type.startsWith("image/") } : {});
  return sent ? { status: "sent" } : { status: "unknown", reason: "Send could not be confirmed. Check the WhatsApp chat." };
}

module.exports = { ensureWhatsAppSettings, getWhatsAppEnabled, getWhatsAppStatus, startWhatsApp, stopWhatsApp, logoutWhatsApp, resetWhatsAppSession, hasSavedSession, sendPayslip, sendScheduledMessage };
