import type { MailMessage, MailProvider } from "./types";

/**
 * Implémentation MailerSend via REST API standard (`fetch` natif Node 22, zéro SDK lourd).
 * Configurée uniquement par variables d'environnement standard :
 * - MAILERSEND_API_KEY
 * - MAIL_FROM_EMAIL (ex. ne-pas-repondre@inter-sign.com)
 * - MAIL_FROM_NAME (ex. Forgeons Demain)
 */
export class MailerSendProvider implements MailProvider {
  private readonly apiKey: string;
  private readonly fromEmail: string;
  private readonly fromName: string;

  constructor(apiKey: string, fromEmail: string, fromName: string) {
    this.apiKey = apiKey;
    this.fromEmail = fromEmail;
    this.fromName = fromName;
  }

  async send(message: MailMessage): Promise<void> {
    const res = await fetch("https://api.mailersend.com/v1/email", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: { email: this.fromEmail, name: this.fromName },
        to: [{ email: message.to }],
        ...(message.replyTo ? { reply_to: { email: message.replyTo } } : {}),
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Erreur envoi email MailerSend (${res.status}): ${detail.slice(0, 200)}`);
    }
  }
}
