import { CONTACT_EMAIL } from "@/lib/contact";
import { EmailError, sendEmail, type Email, type SendEmail } from "./email";
import { emailHtml } from "./emailTemplate";

export function accountDeletedEmail(to: string): Email {
  const intro = "Ton compte GymTracker et ses données ont été supprimés. C'est définitif.";
  const footer = `Ce n'était pas toi ? Écris vite à ${CONTACT_EMAIL}.`;
  return {
    to,
    subject: "Ton compte a été supprimé",
    text: [intro, "", footer].join("\n"),
    html: emailHtml({ title: "Compte supprimé", intro, footer }),
  };
}

/** The deletion stands even if this doesn't leave. */
export async function notifyAccountDeleted(email: string, send: SendEmail = sendEmail): Promise<void> {
  try {
    await send(accountDeletedEmail(email));
  } catch (err) {
    console.error("[account] deletion notice not sent:", err instanceof EmailError ? err.reason : "unknown");
  }
}
