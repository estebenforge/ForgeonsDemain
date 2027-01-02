import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "CGU & Charte de modération — Forgeons Demain",
  description:
    "Conditions générales d'utilisation et charte de débat sur Forgeons Demain.",
};

export default function CguPage() {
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
            Conditions générales d&apos;utilisation &amp; Charte
          </h1>
          <p className="mt-1 text-encre-muted">
            Règles d&apos;usage de la plateforme collaborative Forgeons Demain · Dernière
            mise à jour : janvier 2027.
          </p>
        </header>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">1. Objet du service</h2>
          <p className="text-encre-muted">
            Forgeons Demain met à disposition un espace de rédaction, de débat, de vote
            interne et de double chiffrage (budgétaire et écologique) pour élaborer et
            publier des programmes politiques de manière transparente et versionnée.
          </p>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">
            2. Ateliers privés et publication publique
          </h2>
          <p className="text-encre-muted">
            Un programme créé en visibilité <b>privée</b> n&apos;est accessible
            qu&apos;aux membres invités (ou via un lien de prévisualisation temporaire
            sous embargo). Dès lors qu&apos;un programme est publié en visibilité{" "}
            <b>publique</b>, ses révisions publiées deviennent consultables par tous et
            sont partagées par défaut sous licence{" "}
            <b>Creative Commons Attribution — Partage dans les Mêmes Conditions 4.0 (CC BY-SA 4.0)</b>,
            autorisant leur reprise (pioche / fork) avec attribution de source.
          </p>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">
            3. Transparence des chiffrages
          </h2>
          <p className="text-encre-muted">
            Les auteurs s&apos;engagent à sourcer leurs estimations budgétaires et
            écologiques de bonne foi. Les mesures non chiffrées doivent rester déclarées
            comme telles. Les étoiles traduisent l&apos;intérêt communautaire et ne
            constituent jamais une validation comptable ou scientifique.
          </p>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">
            4. Charte de débat &amp; modération
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-encre-muted">
            <li>
              Les échanges doivent rester respectueux et centrés sur les mesures, leurs
              impacts et leurs sources.
            </li>
            <li>
              Sont strictement interdits : injures, diffamation, harcèlement, incitation à
              la haine ou à la violence, usurpation d&apos;identité, spam et tout contenu
              contraire à la loi française.
            </li>
            <li>
              Les modérateurs d&apos;un programme peuvent masquer un commentaire ou
              verrouiller un fil. Tout contenu manifestement illicite peut être signalé à{" "}
              <a href={`mailto:${contactEmail}`} className="underline hover:text-encre">
                {contactEmail}
              </a>
              .
            </li>
          </ul>
        </section>

        <section className="card space-y-2 p-5">
          <h2 className="text-base font-semibold">5. Disponibilité (phase bêta)</h2>
          <p className="text-encre-muted">
            La plateforme est actuellement proposée en version bêta pilote. Bien que tout
            soit mis en œuvre pour assurer sa fiabilité, les équipes sont invitées à
            conserver des exports réguliers (Markdown / JSON) de leurs travaux critiques.
          </p>
        </section>
      </main>
    </>
  );
}
