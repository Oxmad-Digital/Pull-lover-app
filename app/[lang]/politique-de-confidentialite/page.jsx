import Link from "next/link";
import { LegalPage, LegalSection as Section } from "@/app/components/LegalPage";
import AnalyticsOptOut from "@/app/components/AnalyticsOptOut";
import { pageAlternates } from "@/app/lib/seo";
import { localePath } from "@/app/i18n/config.mjs";

// Les durées de conservation reprennent RETENTION (app/lib/gdpr.js) : les garder alignées.

const META = {
  fr: { title: "Politique de confidentialité", description: "Politique de confidentialité et protection des données personnelles de Pull-Lover." },
  en: { title: "Privacy policy", description: "Pull-Lover privacy policy and personal data protection." },
};

const CONTACT = <a href="mailto:tom.wybo@yahoo.fr">tom.wybo@yahoo.fr</a>;

export async function generateMetadata({ params }) {
  const { lang } = await params;
  return { ...META[lang], alternates: pageAlternates(lang, "/politique-de-confidentialite") };
}

export default async function PolitiqueConfidentialitePage({ params }) {
  const { lang } = await params;
  return lang === "en" ? <PrivacyEn /> : <PrivacyFr />;
}

function PrivacyFr() {
  return (
    <LegalPage eyebrow="Protection de vos données" title={<>Politique de <em>confidentialité.</em></>}>

      <Section title="1. Responsable du traitement">
        Le site pull-lover.com est édité par <strong>RED ISLAND</strong>, SAS au capital de 5 000 €
        (SIREN 530 363 621), qui exploite la marque Pull Lover, dont le siège est situé Apt 25, Résidence
        La Citronnelle, 1 rue de la République, 97420 Le Port, La Réunion, France. RED ISLAND est
        responsable du traitement de vos données personnelles. Contact : {CONTACT}.
      </Section>

      <Section title="2. Données collectées">
        Nous collectons uniquement les données utiles à votre commande et à votre compte :
        <ul>
          <li><strong>Compte</strong> : nom, adresse e-mail, mot de passe (stocké sous forme chiffrée), téléphone si vous le renseignez</li>
          <li><strong>Commandes</strong> : nom, prénom, société éventuelle, adresse e-mail, téléphone, adresse de livraison, point relais choisi, produits achetés et montants</li>
          <li><strong>Paiement</strong> : vos données de carte sont saisies directement chez Stripe ; nous ne les recevons ni ne les conservons</li>
          <li><strong>Avis</strong> : le nom que vous choisissez d’afficher, votre note et votre commentaire, publiés sur la fiche produit</li>
          <li><strong>Messages</strong> : les informations saisies dans le formulaire de contact (nom, e-mail, numéro de commande, message)</li>
          <li><strong>Sécurité</strong> : votre adresse IP, utilisée temporairement pour bloquer les tentatives abusives</li>
          <li><strong>Mesure d’audience</strong> : pages consultées, site de provenance, type d’appareil, pays et temps passé (voir section 8)</li>
        </ul>
      </Section>

      <Section title="3. Finalités et bases légales">
        <ul>
          <li><strong>Gérer votre compte, vos commandes, leur livraison et les e-mails qui s’y rapportent</strong> : exécution du contrat de vente</li>
          <li><strong>Tenir notre comptabilité</strong> : obligation légale</li>
          <li><strong>Répondre à vos messages</strong> : intérêt légitime à traiter vos demandes</li>
          <li><strong>Publier vos avis</strong> : intérêt légitime à informer les autres clients ; vous pouvez demander leur retrait à tout moment</li>
          <li><strong>Protéger le site contre les abus</strong> : intérêt légitime à assurer la sécurité du service</li>
          <li><strong>Mesurer l’audience du site</strong> : intérêt légitime à améliorer le site, avec un droit d’opposition (section 8)</li>
        </ul>
        Nous n’envoyons pas de prospection commerciale et ne vendons jamais vos données.
      </Section>

      <Section title="4. Durées de conservation">
        <ul>
          <li><strong>Compte client</strong> : jusqu’à 3 ans après votre dernière connexion ou votre dernière commande, puis effacement automatique. Un compte dont l’adresse e-mail n’a pas été vérifiée est supprimé après 7 jours.</li>
          <li><strong>Commandes</strong> : vos nom, coordonnées et adresse sont effacés 3 ans après votre dernier achat (ou plus tôt sur demande). Les montants, dates et produits, sans votre identité, sont conservés 10 ans pour la comptabilité.</li>
          <li><strong>Étiquettes d’expédition</strong> : supprimées 6 mois après l’envoi du colis.</li>
          <li><strong>Messages de contact</strong> : le temps nécessaire au traitement de votre demande.</li>
          <li><strong>Adresse IP (anti-abus)</strong> : de quelques minutes à une heure.</li>
          <li><strong>Mesure d’audience</strong> : 13 mois (identifiant rendu anonyme dès le lendemain).</li>
          <li><strong>Sauvegardes chiffrées de la base</strong> : 35 jours, et 1 an pour la sauvegarde mensuelle. Une donnée effacée disparaît donc des sauvegardes au plus tard dans ce délai.</li>
        </ul>
      </Section>

      <Section title="5. Destinataires et sous-traitants">
        Vos données sont accessibles à l’équipe Pull Lover et, pour ce qui les concerne, à nos prestataires :
        <ul>
          <li><strong>Stripe</strong> : paiement en ligne</li>
          <li><strong>Sendcloud</strong> et le transporteur choisi : préparation et livraison des colis</li>
          <li><strong>Plunk</strong> : envoi des e-mails (confirmation de commande, suivi, vérification de compte)</li>
          <li><strong>Vercel</strong> (hébergement du site), <strong>Neon</strong> (base de données), <strong>Upstash</strong> (stockage temporaire de la mesure d’audience, Union européenne), <strong>Cloudflare R2</strong> (images et étiquettes)</li>
          <li><strong>Backblaze</strong> (stockage des sauvegardes chiffrées, Union européenne) et <strong>GitHub</strong> (exécution des sauvegardes automatiques)</li>
        </ul>
        Ces prestataires n’agissent que sur nos instructions et sont tenus à la confidentialité.
      </Section>

      <Section title="6. Transferts hors de l’Union européenne">
        Certains prestataires (notamment Vercel, Stripe, Cloudflare et GitHub) sont établis aux États-Unis
        et peuvent y accéder à vos données. Ces transferts sont encadrés par le cadre de protection des
        données UE–États-Unis (Data Privacy Framework) ou par les clauses contractuelles types de la
        Commission européenne.
      </Section>

      <Section title="7. Cookies et stockage local">
        Nous n’utilisons aucun cookie publicitaire ni de réseau social. Seuls des éléments nécessaires au
        fonctionnement du site sont déposés :
        <ul>
          <li>cookie de session, si vous vous connectez (7 jours au plus)</li>
          <li>cookie de langue (1 an)</li>
          <li>contenu du panier et code promo, dans votre navigateur (24 heures)</li>
          <li>sur la page de paiement uniquement, les cookies de Stripe nécessaires à la prévention de la fraude</li>
          <li>si vous choisissez la livraison en point relais, le sélecteur de points relais de Sendcloud, chargé à ce moment-là</li>
        </ul>
      </Section>

      <Section title="8. Mesure d’audience">
        Nous mesurons l’audience du site nous-mêmes, sans cookie ni service tiers : page consultée, site de
        provenance, type d’appareil, pays et temps passé. Votre adresse IP n’est pas conservée : elle sert
        seulement à calculer un identifiant valable une journée, qui est rendu définitivement anonyme le
        lendemain. Ces statistiques sont supprimées après 13 mois. Nous respectons les signaux « Global
        Privacy Control » et « Do Not Track » de votre navigateur, et vous pouvez aussi vous opposer à cette
        mesure ici :
        <AnalyticsOptOut lang="fr" />
      </Section>

      <Section title="9. Vos droits">
        Vous disposez d’un droit d’accès, de rectification, d’effacement, de limitation du traitement, de
        portabilité et d’opposition, ainsi que du droit de définir des directives sur le sort de vos données
        après votre décès.
        <p>
          Pour les exercer, et notamment demander la <Link href={localePath("fr", "/suppression-donnees")}>suppression de vos données</Link>,
          écrivez-nous à {CONTACT}. Nous répondons dans un délai d’un mois.
        </p>
        <p>
          Si vous estimez, après nous avoir contactés, que vos droits ne sont pas respectés, vous pouvez
          adresser une réclamation à la CNIL (<a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener noreferrer">www.cnil.fr</a>).
        </p>
      </Section>

      <Section title="10. Sécurité">
        Vos mots de passe sont chiffrés (bcrypt). Les communications sont sécurisées par HTTPS. La base de
        données est sauvegardée chaque jour sous forme chiffrée. Nous limitons les tentatives de connexion
        abusives et l’accès aux données est réservé aux personnes qui en ont besoin.
      </Section>

      <Section title="11. Contact">
        Pour toute question relative à vos données personnelles : {CONTACT}
      </Section>
    </LegalPage>
  );
}

function PrivacyEn() {
  return (
    <LegalPage eyebrow="Protecting your data" title={<>Privacy <em>policy.</em></>}>

      <Section title="1. Data controller">
        The website pull-lover.com is published by <strong>RED ISLAND</strong>, a French SAS with a share
        capital of €5,000 (SIREN 530 363 621), which operates the Pull Lover brand, with its registered
        office at Apt 25, Résidence La Citronnelle, 1 rue de la République, 97420 Le Port, La Réunion,
        France. RED ISLAND is the controller of your personal data. Contact: {CONTACT}.
      </Section>

      <Section title="2. Data we collect">
        We only collect the data needed for your order and your account:
        <ul>
          <li><strong>Account</strong>: name, email address, password (stored encrypted), phone number if you provide it</li>
          <li><strong>Orders</strong>: first and last name, company if any, email address, phone number, delivery address, chosen pickup point, products bought and amounts</li>
          <li><strong>Payment</strong>: your card details are entered directly with Stripe; we never receive or store them</li>
          <li><strong>Reviews</strong>: the name you choose to display, your rating and your comment, published on the product page</li>
          <li><strong>Messages</strong>: the information entered in the contact form (name, email, order number, message)</li>
          <li><strong>Security</strong>: your IP address, used temporarily to block abusive attempts</li>
          <li><strong>Audience measurement</strong>: pages viewed, referring website, device type, country and time spent (see section 8)</li>
        </ul>
      </Section>

      <Section title="3. Purposes and legal bases">
        <ul>
          <li><strong>Managing your account, your orders, their delivery and related emails</strong>: performance of the sales contract</li>
          <li><strong>Keeping our accounts</strong>: legal obligation</li>
          <li><strong>Answering your messages</strong>: legitimate interest in handling your requests</li>
          <li><strong>Publishing your reviews</strong>: legitimate interest in informing other customers; you can ask for their removal at any time</li>
          <li><strong>Protecting the website against abuse</strong>: legitimate interest in keeping the service secure</li>
          <li><strong>Measuring the website’s audience</strong>: legitimate interest in improving the website, with a right to object (section 8)</li>
        </ul>
        We do not send marketing messages and never sell your data.
      </Section>

      <Section title="4. Retention periods">
        <ul>
          <li><strong>Customer account</strong>: up to 3 years after your last sign-in or last order, then deleted automatically. An account whose email address was never verified is deleted after 7 days.</li>
          <li><strong>Orders</strong>: your name, contact details and address are erased 3 years after your last purchase (or earlier on request). Amounts, dates and products, without your identity, are kept for 10 years for accounting purposes.</li>
          <li><strong>Shipping labels</strong>: deleted 6 months after the parcel is sent.</li>
          <li><strong>Contact messages</strong>: as long as needed to handle your request.</li>
          <li><strong>IP address (abuse prevention)</strong>: from a few minutes to one hour.</li>
          <li><strong>Audience measurement</strong>: 13 months (identifier made anonymous the next day).</li>
          <li><strong>Encrypted database backups</strong>: 35 days, and 1 year for the monthly backup. Erased data therefore disappears from backups within that time at the latest.</li>
        </ul>
      </Section>

      <Section title="5. Recipients and processors">
        Your data is available to the Pull Lover team and, as far as they need it, to our providers:
        <ul>
          <li><strong>Stripe</strong>: online payment</li>
          <li><strong>Sendcloud</strong> and the chosen carrier: preparing and delivering parcels</li>
          <li><strong>Plunk</strong>: sending emails (order confirmation, tracking, account verification)</li>
          <li><strong>Vercel</strong> (website hosting), <strong>Neon</strong> (database), <strong>Upstash</strong> (temporary storage of audience measurement, European Union), <strong>Cloudflare R2</strong> (images and labels)</li>
          <li><strong>Backblaze</strong> (storage of encrypted backups, European Union) and <strong>GitHub</strong> (running automated backups)</li>
        </ul>
        These providers act only on our instructions and are bound by confidentiality.
      </Section>

      <Section title="6. Transfers outside the European Union">
        Some providers (including Vercel, Stripe, Cloudflare and GitHub) are based in the United States and
        may access your data there. These transfers are covered by the EU–US Data Privacy Framework or by
        the European Commission’s standard contractual clauses.
      </Section>

      <Section title="7. Cookies and local storage">
        We use no advertising or social media cookies. Only what the website needs to work is stored:
        <ul>
          <li>session cookie, if you sign in (7 days at most)</li>
          <li>language cookie (1 year)</li>
          <li>cart contents and promo code, in your browser (24 hours)</li>
          <li>on the payment page only, Stripe cookies needed to prevent fraud</li>
          <li>if you choose pickup point delivery, Sendcloud’s pickup point selector, loaded at that moment</li>
        </ul>
      </Section>

      <Section title="8. Audience measurement">
        We measure the website’s audience ourselves, without cookies or third-party services: page viewed,
        referring website, device type, country and time spent. Your IP address is not stored: it is only
        used to compute an identifier valid for one day, which is made permanently anonymous the next day.
        These statistics are deleted after 13 months. We honour your browser’s “Global Privacy Control” and
        “Do Not Track” signals, and you can also object to this measurement here:
        <AnalyticsOptOut lang="en" />
      </Section>

      <Section title="9. Your rights">
        You have the right to access, rectify and erase your data, to restrict its processing, to data
        portability and to object, as well as the right to set instructions for what happens to your data
        after your death.
        <p>
          To exercise these rights, including requesting the <Link href={localePath("en", "/suppression-donnees")}>deletion of your data</Link>,
          email us at {CONTACT}. We reply within one month.
        </p>
        <p>
          If, after contacting us, you believe your rights are not respected, you can lodge a complaint with
          the CNIL, the French data protection authority (<a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener noreferrer">www.cnil.fr</a>).
        </p>
      </Section>

      <Section title="10. Security">
        Your passwords are encrypted (bcrypt). Communications are secured via HTTPS. The database is backed
        up every day in encrypted form. We limit abusive login attempts and access to data is restricted to
        the people who need it.
      </Section>

      <Section title="11. Contact">
        For any question about your personal data: {CONTACT}
      </Section>
    </LegalPage>
  );
}
