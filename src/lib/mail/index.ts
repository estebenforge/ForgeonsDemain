import type { MailProvider } from "./types";
import { ConsoleMailProvider } from "./console";
import { MailerSendProvider } from "./mailersend";

let mailer: MailProvider | null = null;

export function isMailConfigured(): boolean {
  return Boolean(process.env.MAILERSEND_API_KEY && process.env.MAIL_FROM_EMAIL);
}

/**
 * Abstraction interne d'envoi d'emails (zéro lock-in fournisseur).
 * Utilise MailerSend dès que MAILERSEND_API_KEY + MAIL_FROM_EMAIL sont configurés,
 * sinon bascule sur le logger console en développement.
 */
export function getMailer(): MailProvider {
  if (!mailer) {
    const apiKey = process.env.MAILERSEND_API_KEY;
    const fromEmail = process.env.MAIL_FROM_EMAIL;
    const fromName = process.env.MAIL_FROM_NAME || "Forgeons Demain";

    if (apiKey && fromEmail) {
      mailer = new MailerSendProvider(apiKey, fromEmail, fromName);
    } else if (process.env.NODE_ENV !== "production") {
      mailer = new ConsoleMailProvider();
    } else {
      throw new Error(
        "Service email non configuré (MAILERSEND_API_KEY / MAIL_FROM_EMAIL manquants).",
      );
    }
  }
  return mailer;
}

export type { MailMessage, MailProvider } from "./types";
