import type { Email } from "./email";
import { emailHtml } from "./emailTemplate";

/** The email holding the confirmation link. */
export function verificationEmail(to: string, link: string): Email {
  const footer = "Tu n'as pas créé de compte ? Ignore ce message.";
  return {
    to,
    subject: "Confirme ton adresse e-mail",
    text: [
      "Bienvenue sur GymTracker !",
      "",
      "Ouvre ce lien pour confirmer ton adresse et accéder à l'app :",
      link,
      "",
      "Il est valable 24 heures et ne sert qu'une fois.",
      footer,
    ].join("\n"),
    html: emailHtml({
      title: "Confirme ton adresse e-mail",
      intro: "Il ne reste qu'une étape pour accéder à l'app.",
      action: { label: "Continuer", link, note: "Ce lien est valable 24 heures et ne sert qu'une fois." },
      footer,
    }),
  };
}
