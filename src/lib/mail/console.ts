import type { MailMessage, MailProvider } from "./types";

/** Provider de développement local : journalise le mail dans la console sans appel réseau. */
export class ConsoleMailProvider implements MailProvider {
  async send(message: MailMessage): Promise<void> {
    console.info(
      `[MAIL:console] to=${message.to} subject=${JSON.stringify(message.subject)}\n${message.text}`,
    );
  }
}
