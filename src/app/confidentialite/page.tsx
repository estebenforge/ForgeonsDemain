import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Politique de confidentialité (RGPD) — Forgeons Demain",
  description:
    "Traitement des données personnelles, cookies et droits RGPD sur Forgeons Demain.",
};

export default function ConfidentialitePage() {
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
          <h1 className="text-2xl font-semibold">
            Politique de confidentialité (RGPD)
          </h1>
          <p className="mt-1 text-encre-muted">
            Forgeons Demain applique un principe strict de minimisation des données :
            aucune publicité, aucun traceur tiers, aucune revente de données.
          </p>
        </header>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">1. Responsable de traitement</h2>
          <p className="text-encre-muted">
            Le traitement des données personnelles est assuré à titre non professionnel
            par l&apos;éditeur de la plateforme (<b>{editorName}</b>). Pour toute question
            ou exercice de vos droits :{" "}
            <a href={`mailto:${contactEmail}`} className="underline hover:text-encre">
              {contactEmail}
            </a>
            .
          </p>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">2. Données collectées</h2>
          <ul className="list-disc space-y-1 pl-5 text-encre-muted">
            <li>
              <b>Compte &amp; authentification</b> : adresse email, nom d&apos;affichage
              (modifiable dans{" "}
              <Link href="/parametres/compte" className="underline hover:text-encre">
                Mon compte
              </Link>
              ), photo de profil éventuelle (si connexion Google / GitHub) et identifiant
              technique de session.
            </li>
            <li>
              <b>Contributions</b> : programmes, mesures, propositions, votes, débats,
              commentaires, étoiles et attestations publiés sur la plateforme.
            </li>
            <li>
              <b>Journaux techniques</b> : journaux serveur strictement nécessaires à la
              sécurité et à la prévention des abus (rate limiting, diagnostic d&apos;erreur).
            </li>
          </ul>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">
            3. Finalités &amp; base légale
          </h2>
          <p className="text-encre-muted">
            Vos données sont traitées uniquement pour fournir le service collaboratif
            (exécution des CGU, art. 6.1.b du RGPD) et assurer la sécurité de la
            plateforme (intérêt légitime, art. 6.1.f) : authentification sécurisée (Google
            OAuth, GitHub OAuth ou lien magique email), gestion des droits d&apos;édition
            par organisation et par commission, traçabilité des versions publiées et
            notifications in-app liées à vos programmes.
          </p>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">
            4. Sous-traitants &amp; transferts hors UE
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-encre-muted">
            <li>
              <b>Hostinger International Ltd.</b> (Union européenne) : hébergement du
              serveur applicatif et de la base PostgreSQL.
            </li>
            <li>
              <b>MailerSend</b> : acheminement des emails transactionnels de connexion
              (liens magiques uniquement). D&apos;éventuels transferts techniques hors
              EEE sont encadrés par des clauses contractuelles types (CCT) de la
              Commission européenne.
            </li>
            <li>
              <b>Google / GitHub</b> (uniquement si vous choisissez la connexion OAuth) :
              vérification d&apos;identité. Ces prestataires adhèrent au cadre UE–États-Unis
              (Data Privacy Framework) et/ou aux clauses contractuelles types.
            </li>
          </ul>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">5. Cookies</h2>
          <p className="text-encre-muted">
            Forgeons Demain n&apos;utilise <b>que des cookies strictement nécessaires</b>{" "}
            au maintien de votre session authentifiée et à la protection CSRF. Aucun
            cookie publicitaire ou de suivi comportemental n&apos;est déposé.
          </p>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">
            6. Durées de conservation &amp; vos droits
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-encre-muted">
            <li>
              <b>Données de compte</b> : conservées tant que votre compte est actif, et
              supprimées sous 30 jours après votre demande ou après 3&nbsp;ans
              d&apos;inactivité continue.
            </li>
            <li>
              <b>Jetons de lien magique</b> : expirent automatiquement après
              15&nbsp;minutes et sont détruits dès utilisation.
            </li>
            <li>
              <b>Journaux techniques &amp; anti-spam</b> : conservés au maximum
              30&nbsp;jours glissants.
            </li>
          </ul>
          <p className="text-encre-muted">
            Conformément au RGPD, vous disposez d&apos;un droit d&apos;accès, de
            rectification, d&apos;effacement et de portabilité de vos données. Vous pouvez
            modifier votre nom d&apos;affichage ou supprimer directement votre compte depuis
            la page{" "}
            <Link href="/parametres/compte" className="underline hover:text-encre">
              Mon compte
            </Link>
            , ou écrire à{" "}
            <a href={`mailto:${contactEmail}`} className="underline hover:text-encre">
              {contactEmail}
            </a>
            . Vous pouvez également introduire une réclamation auprès de la{" "}
            <b>CNIL</b> (www.cnil.fr).
          </p>
        </section>
      </main>
    </>
  );
}
