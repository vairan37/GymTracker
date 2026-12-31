import type { Email } from "./email";

/** The email holding the confirmation link. */
export function verificationEmail(to: string, link: string): Email {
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
      "Tu n'as pas créé de compte ? Ignore ce message.",
    ].join("\n"),
    html: `<!doctype html>
<html lang="fr">
<body style="margin:0;padding:32px 16px;background:#f4f1ee;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#2a2223">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:16px">
      <tr><td style="padding:32px 28px">
        <p style="margin:0 0 20px;font-size:15px;font-weight:700">GymTracker</p>
        <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">Confirme ton adresse e-mail</h1>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.5">Il ne reste qu'une étape pour accéder à l'app.</p>
        <a href="${link}" style="display:inline-block;padding:13px 24px;border-radius:999px;background:#c2410c;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none">Continuer</a>
        <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#6f6463">Ce lien est valable 24 heures et ne sert qu'une fois. Si le bouton ne marche pas, copie cette adresse dans ton navigateur :</p>
        <p style="margin:6px 0 0;font-size:12px;line-height:1.5;word-break:break-all;color:#6f6463">${link}</p>
        <p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:#6f6463">Tu n'as pas créé de compte ? Ignore ce message.</p>
      </td></tr>
    </table>
  </td></tr></table>
</body>
</html>`,
  };
}
