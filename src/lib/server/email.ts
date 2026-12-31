import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export type Email = { to: string; subject: string; html: string; text: string };
export type SendEmail = (email: Email) => Promise<void>;

/** Why a send failed, without the address or the content: safe to log. */
export class EmailError extends Error {
  constructor(readonly reason: string) {
    super(`email not sent: ${reason}`);
    this.name = "EmailError";
  }
}

const TIMEOUT_MS = 8000;
/** Where emails go outside Vercel (git-ignored). */
const DEV_DIR = ".dev-mails";

/**
 * Sends an email. Real ones leave from Vercel only (Resend, RESEND_API_KEY
 * and EMAIL_FROM); on a computer they are written to .dev-mails instead.
 *
 * @throws EmailError when it could not be sent. Its content (links hold
 *   tokens) must never be logged.
 */
export const sendEmail: SendEmail = async (email) => {
  if (process.env.NODE_ENV === "test") throw new EmailError("tests never send");
  if (!process.env.VERCEL) return writeDevEmail(email);

  const { RESEND_API_KEY: key, EMAIL_FROM: from } = process.env;
  if (!key || !from) throw new EmailError("not configured");
  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [email.to], subject: email.subject, html: email.html, text: email.text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new EmailError("network");
  }
  if (!res.ok) throw new EmailError(`http ${res.status}`);
};

async function writeDevEmail(email: Email) {
  const dir = join(/* turbopackIgnore: true */ process.cwd(), DEV_DIR);
  await mkdir(dir, { recursive: true });
  const name = new Date().toISOString().replace(/[:.]/g, "-");
  await writeFile(join(dir, `${name}.html`), `<!-- À : ${email.to} · ${email.subject} -->\n${email.html}`);
  await writeFile(join(dir, `${name}.txt`), `À : ${email.to}\nObjet : ${email.subject}\n\n${email.text}\n`);
  console.log(`[email] not sent for real: see ${DEV_DIR}/`);
}
