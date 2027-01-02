import crypto from "node:crypto";
import { getStore } from "@/lib/db";
import { getMailer, isMailConfigured } from "@/lib/mail";

export const MAGIC_LINK_TTL_MINUTES = 15;

export function isMagicLinkEnabled(): boolean {
  return isMailConfigured() || process.env.NODE_ENV !== "production";
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function createRawMagicToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashMagicToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function buildMagicLinkUrl(
  baseUrl: string,
  params: { email: string; token: string; next: string },
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const search = new URLSearchParams({
    email: normalizeEmail(params.email),
    token: params.token,
    next: params.next,
  });
  return `${cleanBase}/connexion/verifier?${search.toString()}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function issueAndSendMagicLink(input: {
  email: string;
  baseUrl: string;
  next: string;
}): Promise<void> {
  const email = normalizeEmail(input.email);
  const rawToken = createRawMagicToken();
  const tokenHash = hashMagicToken(rawToken);
  const expires = new Date(Date.now() + MAGIC_LINK_TTL_MINUTES * 60 * 1000);

  await getStore().createVerificationToken(email, tokenHash, expires);

  const verifyUrl = buildMagicLinkUrl(input.baseUrl, {
    email,
    token: rawToken,
    next: input.next,
  });
  const safeVerifyUrlHtml = escapeHtml(verifyUrl);

  const subject = "Votre lien de connexion — Forgeons Demain";
  const text = [
    "Bonjour,",
    "",
    "Cliquez sur le lien ci-dessous pour vous connecter à Forgeons Demain :",
    verifyUrl,
    "",
    `Ce lien est à usage unique et expire dans ${MAGIC_LINK_TTL_MINUTES} minutes.`,
    "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet email.",
  ].join("\n");

  const html = `
<!DOCTYPE html>
<html lang="fr">
  <body style="font-family: system-ui, -apple-system, sans-serif; color: #1c1917; background: #faf8f5; padding: 24px;">
    <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e7e2d8; border-radius: 12px; padding: 28px;">
      <p style="margin: 0 0 12px; font-weight: 600; font-size: 16px;">⚒ Forgeons Demain</p>
      <h1 style="margin: 0 0 12px; font-size: 20px; line-height: 1.3;">Connexion à votre compte</h1>
      <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.5; color: #57534e;">
        Cliquez sur le bouton ci-dessous pour ouvrir votre session sur Forgeons Demain.
      </p>
      <p style="margin: 0 0 20px;">
        <a href="${safeVerifyUrlHtml}" style="display: inline-block; background: #1c1917; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 20px; border-radius: 8px;">
          Se connecter à Forgeons Demain
        </a>
      </p>
      <p style="margin: 0 0 8px; font-size: 12px; color: #78716c;">
        Ce lien est à usage unique et expire dans ${MAGIC_LINK_TTL_MINUTES} minutes.
      </p>
      <p style="margin: 0; font-size: 12px; color: #78716c; word-break: break-all;">
        Si le bouton ne fonctionne pas, copiez cette adresse :<br />
        ${safeVerifyUrlHtml}
      </p>
    </div>
  </body>
</html>`.trim();

  await getMailer().send({
    to: email,
    subject,
    text,
    html,
  });
}

export async function consumeMagicLinkAndGetUser(input: {
  email: string;
  token: string;
}) {
  const email = normalizeEmail(input.email);
  const rawToken = input.token.trim();
  if (!email || rawToken.length < 16) return null;

  const tokenHash = hashMagicToken(rawToken);
  const valid = await getStore().consumeVerificationToken(email, tokenHash);
  if (!valid) return null;

  return getStore().upsertEmailUser(email);
}
