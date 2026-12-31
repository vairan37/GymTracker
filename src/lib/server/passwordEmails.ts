import type { Email } from "./email";
import { emailHtml } from "./emailTemplate";

/** The email holding the link to choose a new password. */
export function resetEmail(to: string, link: string): Email {
  const note = "Ce lien est valable 1 heure et ne sert qu'une fois.";
  const footer = "Tu n'as rien demandé ? Ignore ce message, ton mot de passe reste le même.";
  return {
    to,
    subject: "Choisis un nouveau mot de passe",
    text: ["Ouvre ce lien pour choisir un nouveau mot de passe GymTracker :", link, "", note, footer].join("\n"),
    html: emailHtml({
      title: "Choisis un nouveau mot de passe",
      intro: "Tu as demandé à changer le mot de passe de ton compte GymTracker.",
      action: { label: "Choisir un mot de passe", link, note },
      footer,
    }),
  };
}

/** Tells the owner, after any change. No link: nothing to click in an alert. */
export function passwordChangedEmail(to: string): Email {
  const intro = "Le mot de passe de ton compte GymTracker vient d'être changé. Tes autres appareils doivent se reconnecter.";
  const footer =
    "Ce n'était pas toi ? Ouvre GymTracker et choisis « Mot de passe oublié ? » sur la page de connexion pour reprendre la main.";
  return {
    to,
    subject: "Ton mot de passe a été changé",
    text: [intro, "", footer].join("\n"),
    html: emailHtml({ title: "Mot de passe changé", intro, footer }),
  };
}
