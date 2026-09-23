import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "Politique de confidentialité — GymTracker",
};

// TODO: remplacer par les vraies coordonnées avant publication.
const OWNER_NAME = "Raveau Victor";
const CONTACT_EMAIL = "victor@raveau.dev";
const LAST_UPDATED = "24 septembre 2026";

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

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <div className="flex items-center gap-3 pt-4">
        <Link
          href="/settings"
          className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </Link>
        <h1 className="text-lg font-heading font-bold">Confidentialité</h1>
      </div>
      <p className="mt-2 text-xs text-muted">Dernière mise à jour : {LAST_UPDATED}</p>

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
            thème et couleur de l&apos;interface.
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
        </List>
        <p>
          Ces prestataires agissent comme sous-traitants et n&apos;accèdent pas à tes données pour
          leur propre compte. Aucune donnée n&apos;est vendue ni transmise à des annonceurs.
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
          Tes données sont conservées tant que ton compte existe. Sur simple demande par e-mail,
          ton compte et toutes les données associées sont supprimés de la base de données.
        </p>
      </Section>

      <Section title="Tes droits">
        <p>
          Conformément au RGPD, tu peux accéder à tes données, les rectifier, les exporter ou
          demander leur suppression, ainsi que t&apos;opposer à leur traitement. Il suffit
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
    </div>
  );
}
