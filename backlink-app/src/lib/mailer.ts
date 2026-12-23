import "server-only";
import nodemailer from "nodemailer";

/** An error whose message is safe to show to the user. */
export class MailError extends Error {
  /** True when the email might have gone out despite the error */
  constructor(message: string, readonly uncertain = false) {
    super(message);
  }
}

export function mailAccount() {
  const user = process.env.GMAIL_USER?.trim();
  // Google displays app passwords with spaces in them.
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  return user && pass ? { user, pass } : null;
}

export async function sendMail(mail: { fromName: string; to: string; subject: string; text: string }) {
  const account = mailAccount();
  if (!account) throw new MailError("Add GMAIL_USER and GMAIL_APP_PASSWORD to the .env.local file first");

  const transport = process.env.SMTP_URL
    ? nodemailer.createTransport(process.env.SMTP_URL)
    : nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: account });
  let loggedIn = false;
  try {
    // Log in separately first: a failure here means nothing can have been sent.
    await transport.verify();
    loggedIn = true;
    await transport.sendMail({
      from: { name: mail.fromName, address: account.user },
      to: { name: "", address: mail.to },
      subject: mail.subject,
      text: mail.text,
    });
  } catch (err) {
    const { code, command, responseCode } = err as { code?: string; command?: string; responseCode?: number };
    console.error("Sending failed", code, command, responseCode);
    if (code === "EAUTH") {
      throw new MailError("Gmail rejected the login. Use a Google app password, not your normal password.");
    }
    if (responseCode) throw new MailError(`The mail server refused the email (code ${responseCode})`);
    if (!loggedIn) {
      throw new MailError("Could not connect to the mail server. Nothing was sent.");
    }
    throw new MailError("The connection dropped while sending. Check your Sent folder before retrying.", true);
  } finally {
    transport.close();
  }
}
