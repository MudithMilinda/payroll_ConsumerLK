const { Resend } = require('resend');
const nodemailer = require('nodemailer');

const cleanEnvVar = (val) => {
  if (!val) return "";
  return String(val).replace(/^['"]|['"]$/g, "").trim();
};

const provider = cleanEnvVar(process.env.EMAIL_PROVIDER || "resend").toLowerCase();

let resendInstance = null;
let nodemailerTransporter = null;

if (provider === "resend") {
  resendInstance = new Resend(cleanEnvVar(process.env.RESEND_API_KEY));
} else if (provider === "nodemailer" || provider === "smtp") {
  nodemailerTransporter = nodemailer.createTransport({
    host: cleanEnvVar(process.env.SMTP_HOST),
    port: parseInt(cleanEnvVar(process.env.SMTP_PORT || "587")),
    secure: cleanEnvVar(process.env.SMTP_SECURE) === "true",
    auth: {
      user: cleanEnvVar(process.env.SMTP_USER),
      pass: cleanEnvVar(process.env.SMTP_PASS),
    },
  });
}

/**
 * Sends an email using the configured provider in .env.
 * @param {Object} params
 * @param {string} params.from - Sender address (e.g. "Company <info@domain.com>")
 * @param {string} params.to - Recipient address
 * @param {string} params.subject - Email subject
 * @param {string} params.text - Plain text body
 * @param {string} [params.replyTo] - Reply-To address
 * @param {Array<Object>} [params.attachments] - Array of { filename, content (Buffer or base64) }
 */
const sendEmail = async ({ from, to, subject, text, replyTo, attachments = [] }) => {
  if (provider === "resend") {
    // Resend requires base64 string for file attachments
    const resendAttachments = attachments.map(att => ({
      filename: att.filename,
      content: Buffer.isBuffer(att.content) ? att.content.toString('base64') : att.content
    }));

    const emailParams = {
      from,
      to,
      subject,
      text,
      attachments: resendAttachments
    };

    if (replyTo) {
      emailParams.replyTo = replyTo;
    }

    const { data, error } = await resendInstance.emails.send(emailParams);
    if (error) {
      throw new Error(error.message || "Resend API Error");
    }
    return data;

  } else if (provider === "nodemailer" || provider === "smtp") {
    // Nodemailer accepts Buffers directly
    const nodemailerAttachments = attachments.map(att => ({
      filename: att.filename,
      content: att.content
    }));

    const mailOptions = {
      from,
      to,
      subject,
      text,
      attachments: nodemailerAttachments
    };

    if (replyTo) {
      mailOptions.replyTo = replyTo;
    }

    return await nodemailerTransporter.sendMail(mailOptions);

  } else {
    throw new Error(`Unsupported email provider: ${provider}`);
  }
};

module.exports = {
  sendEmail
};
