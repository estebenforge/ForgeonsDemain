import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Mentions légales — Forgeons Demain",
  description: "Mentions légales de la plateforme open source Forgeons Demain.",
};

export default function MentionsLegalesPage() {
  const editorName = process.env.LEGAL_EDITOR_NAME || "Esteben";
  const contactEmail =
    process.env.LEGAL_CONTACT_EMAIL ||
    process.env.MAIL_FROM_EMAIL ||
    "contact@inter-sign.com";

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-6 py-10 text-sm leading-relaxed">
        <header>
          <h1 className="text-2xl font-semibold">Mentions légales</h1>
          <p className="mt-1 text-encre-muted">
            Conformément aux dispositions de la loi n° 2004-575 du 21 juin 2004 pour la
            confiance dans l&apos;économie numérique (LCEN).
          </p>
        </header>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">1. Éditeur de la plateforme</h2>
          <p className="text-encre-muted">
            La plateforme <b>Forgeons Demain</b> est un projet open source et non
            commercial édité à titre non professionnel par une personne physique sous le
            pseudonyme <b>{editorName}</b>.
          </p>
          <p className="text-encre-muted">
            Conformément à l&apos;article 6 III-2 de la LCEN, les éléments
            d&apos;identification personnelle de l&apos;éditeur ont été communiqués à
            l&apos;hébergeur ci-dessous.
          </p>
          <p className="text-encre-muted">
            Contact éditeur &amp; signalement de contenu illicite (art. 6 I-5 LCEN) :{" "}
            <a href={`mailto:${contactEmail}`} className="underline hover:text-encre">
              {contactEmail}
            </a>
          </p>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">2. Hébergement</h2>
          <p className="text-encre-muted">
            La plateforme et sa base de données sont hébergées sur un serveur privé
            virtuel (VPS) exploité par <b>Hostinger International Ltd.</b>, société privée
            à responsabilité limitée immatriculée à Chypre :
          </p>
          <ul className="list-disc space-y-1 pl-5 text-encre-muted">
            <li>Adresse : 61 Lordou Vironos Street, 6023 Larnaca, Chypre (Union européenne)</li>
            <li>
              Contact &amp; signalement légal :{" "}
              <a
                href="https://www.hostinger.fr/contact"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-encre"
              >
                hostinger.fr/contact
              </a>{" "}
              ·{" "}
              <a
                href="mailto:compliance@hostinger.com"
                className="underline hover:text-encre"
              >
                compliance@hostinger.com
              </a>{" "}
              (Hostinger ne propose pas de support téléphonique).
            </li>
          </ul>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">
            3. Code source &amp; propriété intellectuelle
          </h2>
          <p className="text-encre-muted">
            Le code source de Forgeons Demain est publié en open source sur GitHub (
            <a
              href="https://github.com/estebenforge/ForgeonsDemain"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-encre"
            >
              estebenforge/ForgeonsDemain
            </a>
            ). Les programmes, mesures, chiffrages et commentaires publiés sur la
            plateforme restent sous la responsabilité de leurs auteurs et organisations
            respectifs.
          </p>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">4. Responsabilité</h2>
          <p className="text-encre-muted">
            Forgeons Demain agit en qualité d&apos;hébergeur technique des contenus
            édités par les organisations, partis, collectifs et citoyens. Les chiffrages
            budgétaires et évaluations écologiques publiés engagent exclusivement leurs
            auteurs ou les auditeurs qui les attestent.
          </p>
        </section>
      </main>
    </>
  );
}
