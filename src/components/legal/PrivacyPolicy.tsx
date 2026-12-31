import { CONTACT_EMAIL } from "@/lib/contact";

// Shared by the /privacy page and the signup-form modal so both always show
// the same text.

const OWNER_NAME = "Raveau Victor";
export const PRIVACY_LAST_UPDATED = "31 décembre 2026";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">
        {title}
      </h2>
      <div className="space-y-2 text-sm leading-relaxed">{children}</div>
    </section>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc space-y-1 pl-5 marker:text-muted">{children}</ul>;
}

export function PrivacyPolicyContent() {
  return (
    <>
      <div className="mt-4 rounded-lg bg-accent-100 p-4 text-sm text-accent-700">
        En bref : tes données servent uniquement à calculer tes statistiques de progression. Elles
        ne sont ni revendues, ni utilisées à des fins publicitaires.
      </div>

      <Section title="Responsable du traitement">
        <p>
          GymTracker est un projet personnel édité par {OWNER_NAME}. Pour toute question sur tes
          données, écris à{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-accent">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </Section>

      <div className="hr my-6 h-px bg-border" />

      <Section title="Données collectées">
        <List>
          <li>
            <strong>Compte</strong> : adresse e-mail et mot de passe (stocké uniquement sous forme
            hachée, jamais en clair).
          </li>
          <li>
            <strong>Entraînement</strong> : séances, exercices, séries, répétitions, charges, RPE et
            notes que tu saisis.
          </li>
          <li>
            <strong>Profil</strong> : poids du corps (facultatif), objectif hebdomadaire, unités,
            thème et couleur de l&apos;interface, pseudo (facultatif, demandé seulement pour publier
            un exercice).
          </li>
          <li>
            <strong>Confirmation de l&apos;e-mail</strong> : à chaque envoi d&apos;un lien de
            confirmation, ton adresse IP est gardée sous forme hachée pour limiter les abus. Elle est
            supprimée au premier envoi effectué après 24 heures, tous comptes confondus.
          </li>
          <li>
            <strong>Mot de passe oublié</strong> : à chaque demande de lien, l&apos;adresse e-mail
            saisie et ton adresse IP sont gardées sous forme hachée pour limiter les abus. Elles sont
            supprimées à la première demande effectuée après 24 heures, tous comptes confondus.
          </li>
          <li>
            <strong>Connexion</strong> : à chaque mot de passe refusé, l&apos;adresse e-mail saisie et
            ton adresse IP sont gardées sous forme hachée pour limiter les essais. Elles sont
            supprimées au bout d&apos;un à deux jours, ou dès que tu te connectes depuis la même
            connexion internet.
          </li>
        </List>
        <p>Aucune donnée de localisation, de contacts ou de santé autre que celles ci-dessus.</p>
      </Section>

      <Section title="Finalité">
        <p>
          Ces données servent exclusivement à faire fonctionner l&apos;application : enregistrer
          tes séances et calculer tes statistiques de progression (tonnage, records, régularité).
        </p>
      </Section>

      <Section title="Base légale">
        <p>
          Le traitement repose sur l&apos;exécution du service que tu demandes en créant un compte
          (article 6.1.b du RGPD).
        </p>
      </Section>

      <div className="hr my-6 h-px bg-border" />

      <Section title="Hébergement et partage">
        <List>
          <li>
            Application hébergée par <strong>Vercel Inc.</strong> (serveurs en Irlande, région
            Dublin).
          </li>
          <li>
            Base de données hébergée par <strong>Turso</strong> sur l&apos;infrastructure AWS en
            Irlande (eu-west-1).
          </li>
          <li>
            E-mails de confirmation, de mot de passe et de suppression de compte envoyés par <strong>Resend</strong>, qui
            reçoit pour cela ton adresse e-mail et la traite aux États-Unis.
          </li>
        </List>
        <p>
          Ces prestataires agissent comme sous-traitants et n&apos;accèdent pas à tes données pour
          leur propre compte. Aucune donnée n&apos;est vendue ni transmise à des annonceurs.
        </p>
        <p>
          <strong>Marketplace</strong> : un exercice que tu publies (nom, image, instructions) est
          visible par tous les utilisateurs, avec ton pseudo. Ton adresse e-mail n&apos;est jamais
          affichée. Le dépublier le retire du marketplace, mais pas des bibliothèques de ceux qui
          l&apos;ont déjà ajouté.
        </p>
      </Section>

      <Section title="Mesure d'audience">
        <p>
          L&apos;application utilise Vercel Web Analytics et Speed Insights pour mesurer la
          fréquentation des pages et leurs performances. Ces outils ne déposent pas de cookie et ne
          collectent pas de donnée permettant de t&apos;identifier ; ils ne reçoivent aucune donnée
          d&apos;entraînement.
        </p>
      </Section>

      <Section title="Cookies et stockage local">
        <List>
          <li>
            Un cookie de session, strictement nécessaire, pour te garder connecté. Il ne sert à
            aucun suivi.
          </li>
          <li>
            Un stockage local sur ton appareil (IndexedDB et cache du service worker) pour que
            l&apos;app fonctionne hors-ligne. Il est synchronisé avec ton compte puis reste sur
            l&apos;appareil.
          </li>
        </List>
      </Section>

      <div className="hr my-6 h-px bg-border" />

      <Section title="Durée de conservation">
        <p>
          Tes données sont conservées tant que ton compte existe. Tu peux le supprimer toi-même dans
          Réglages, « Supprimer mon compte », ou le demander par e-mail. Ton compte et tes données
          sont alors supprimés tout de suite et définitivement, avec les images que tu as envoyées.
          Il reste ensuite :
        </p>
        <List>
          <li>
            l&apos;identifiant technique de ton compte (une suite de caractères au hasard, sans ton
            nom ni ton e-mail) et la date de suppression, gardés 1 an. Ils servent à effacer tes
            données de tes autres appareils quand ils se reconnectent ;
          </li>
          <li>les sauvegardes automatiques de la base de données, effacées au bout de 24 heures ;</li>
          <li>
            les copies que d&apos;autres utilisateurs ont faites de tes exercices publiés, sans ton
            pseudo ;
          </li>
          <li>
            les demandes d&apos;évolution déjà acceptées, dans l&apos;outil de suivi (Notion), sans ton
            nom ni ton e-mail.
          </li>
        </List>
      </Section>

      <Section title="Tes droits">
        <p>
          Conformément au RGPD, tu peux accéder à tes données, les rectifier, les exporter ou
          demander leur suppression, ainsi que t&apos;opposer à leur traitement. L&apos;export et la
          suppression se font dans Réglages, « Supprimer mon compte ». Pour le reste, il suffit
          d&apos;écrire à{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-accent">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
        <p>
          Si tu estimes que tes droits ne sont pas respectés, tu peux adresser une réclamation à la
          CNIL (cnil.fr).
        </p>
      </Section>

      <Section title="Sécurité">
        <p>
          Les échanges sont chiffrés (HTTPS) et les mots de passe sont hachés. Aucun système
          n&apos;étant infaillible, pense à utiliser un mot de passe propre à GymTracker.
        </p>
      </Section>
    </>
  );
}
