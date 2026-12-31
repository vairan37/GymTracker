import type { Email } from "./email";

type Content = {
  title: string;
  intro: string;
  /** The button, and the same link in full under it. */
  action?: { label: string; link: string; note: string };
  footer: string;
};

/** The frame of the app's emails. Its texts are ours, never typed by a user: nothing is escaped. */
export function emailHtml({ title, intro, action, footer }: Content): Email["html"] {
  const button = action
    ? `
        <a href="${action.link}" style="display:inline-block;padding:13px 24px;border-radius:999px;background:#c2410c;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none">${action.label}</a>
        <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#6f6463">${action.note} Si le bouton ne marche pas, copie cette adresse dans ton navigateur :</p>
        <p style="margin:6px 0 0;font-size:12px;line-height:1.5;word-break:break-all;color:#6f6463">${action.link}</p>`
    : "";
  return `<!doctype html>
<html lang="fr">
<body style="margin:0;padding:32px 16px;background:#f4f1ee;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#2a2223">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:16px">
      <tr><td style="padding:32px 28px">
        <p style="margin:0 0 20px;font-size:15px;font-weight:700">GymTracker</p>
        <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">${title}</h1>
        <p style="margin:0 0 ${action ? 24 : 0}px;font-size:15px;line-height:1.5">${intro}</p>${button}
        <p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:#6f6463">${footer}</p>
      </td></tr>
    </table>
  </td></tr></table>
</body>
</html>`;
}
