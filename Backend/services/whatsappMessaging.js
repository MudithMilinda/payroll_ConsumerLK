async function waitForWhatsAppMessaging(page) {
  try {
    await page.waitForFunction(
      () => typeof window.WWebJS?.getChat === "function" && typeof window.WWebJS?.sendMessage === "function",
      { timeout: 30000 }
    );
  } catch (error) {
    console.error("WhatsApp messaging was not ready:", error?.message || String(error));
    throw new Error("WhatsApp is reconnecting or not ready to send. Check the connection and try again.");
  }
}

async function sendWhatsAppMedia(instance, chatId, media) {
  await waitForWhatsAppMessaging(instance.pupPage);
  // Never retry after sendMessage: a timeout or navigation may occur after delivery.
  let message;
  try {
    message = await instance.sendMessage(chatId, media, { caption: "Your payslip is attached." });
  } catch (error) {
    if (/Cannot read properties of undefined \(reading ['"]getChat['"]\)/.test(String(error?.message || error))) {
      throw new Error("WhatsApp reloaded while sending. Check the chat before retrying.");
    }
    throw error;
  }
  if (!message) throw new Error("WhatsApp did not confirm that the payslip was sent. Check the chat before retrying.");
  return message;
}

module.exports = { waitForWhatsAppMessaging, sendWhatsAppMedia };
