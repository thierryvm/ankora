"use client";

import { useMemo, useState } from "react";
import {
  Search,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Sparkles,
  ShieldCheck,
  Wallet,
  ReceiptText,
  Landmark,
  KeyRound,
  Smartphone,
  Laptop,
  ArrowRight,
  CheckCircle2,
  X,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";

interface InteractiveGuideSheetProps {
  open: boolean;
  onClose: () => void;
  onNavigateTab?: (tab: "overview" | "bills" | "accounts" | "commitments") => void;
  onOpenQuickExpense?: () => void;
}

type GuideCategory = "all" | "budget" | "cards" | "security" | "taxes";

interface WalkthroughStep {
  id: string;
  badge: string;
  title: string;
  summary: string;
  highlights: string[];
  tip: string;
  accent: string;
  targetTab?: "overview" | "bills" | "accounts" | "commitments";
  targetLabel?: string;
}

interface GuideArticle {
  id: string;
  category: Exclude<GuideCategory, "all">;
  question: string;
  answer: string;
  steps?: string[];
  keywords: string;
}

const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    id: "flow",
    badge: "Étape 1 · Méthode 3 comptes",
    title: "Votre vrai « Reste à vivre » en un coup d'œil",
    summary:
      "Ankora sépare automatiquement l'argent réservé aux factures, l'argent mis de côté (provisions + épargne) et ce que vous pouvez dépenser librement au quotidien.",
    highlights: [
      "Compte Principal : reçoit vos rentrées et paie vos factures fixes.",
      "Compte Épargne (double poche) : distingue vos provisions lissées de votre vraie épargne libre et de vos projets.",
      "Épargne proactive intelligente : protège votre plancher de vie courante (ex. 600 €) et anticipe les mois plus chargés.",
    ],
    tip: "Cliquez sur « Épargne intelligente · Régler » dans le Plan de virements pour choisir entre Intelligent, Fixe (€) ou %.",
    accent: "#14b8a6",
    targetTab: "overview",
    targetLabel: "Ouvrir l'Accueil",
  },
  {
    id: "smoothing",
    badge: "Étape 2 · Lissage & Rentrées",
    title: "Fini les mauvaises surprises des taxes annuelles",
    summary:
      "Vos factures trimestrielles ou annuelles (eau, poubelles, taxe auto…) sont découpées en petites mensualités provisionnées chaque mois. Quand la facture tombe, l'argent attend déjà sur l'épargne.",
    highlights: [
      "Rentrées multi-sources : cumulez salaire, mutuelle (Solidaris), Ethias, allocations…",
      "Pointage en 1 tap : cochez chaque rentrée reçue et chaque facture payée ce mois-ci.",
      "Alertes de rapatriement : Ankora vous prévient avant l'échéance pour ramener la somme vers le principal.",
    ],
    tip: "Utilisez −1 mois / +1 mois ou Annuler si vous cliquez trop vite : rien n'est jamais bloqué.",
    accent: "#30d158",
    targetTab: "bills",
    targetLabel: "Voir Factures & Lissage",
  },
  {
    id: "cards",
    badge: "Étape 3 · Comptes, Projets & Dépenses",
    title: "Cartes bancaires, cagnottes et historique mensuel clair",
    summary:
      "Comptes & Projets rassemble vos cartes (IBAN masqué AES-256) et vos projets d'épargne. L'onglet Dépenses par mois suit uniquement vos achats de vie courante, sans jamais les mélanger avec vos factures fixes.",
    highlights: [
      "Projets d'épargne : répartissez votre épargne libre en cagnottes (Fonds d'urgence, Vacances…) avec +50 € / +100 € en 1 tap.",
      "Dépenses par mois : histogramme 6 mois, budget Reste à vivre restant, édition/suppression et bouton « Historique complet des opérations » si besoin.",
      "Import CSV ou PDF (Belfius, BNP, ING, CBC/KBC, Revolut, BoursoBank, Crédit Agricole…) avec détection anti-doublons automatique.",
    ],
    tip: "Les enveloppes variables dans Analyse & Santé (Courses, Carburant, Restos & Sorties) se déduisent automatiquement dès que vous encodez une dépense avec +.",
    accent: "#0a84ff",
    targetTab: "accounts",
    targetLabel: "Gérer mes Comptes",
  },
  {
    id: "commitments",
    badge: "Étape 4 · SPF & Impôts Belgique",
    title: "Suivez vos plans d'apurement et préparez Tax-on-web",
    summary:
      "Gérez les plans en plusieurs étapes (ex. 6 mensualités + solde final renégociable SPF Finances) et regroupez vos dépenses déductibles par cadre fiscal belge.",
    highlights: [
      "Bouton Renégocier : recalcule instantanément vos futures mensualités si un accord change.",
      "Cadres Tax-on-web à jour : pension alimentaire (70 % en 2025 · 60 % en 2026 · 50 % dès 2027), épargne-pension, titres-services, dons.",
      "Export CSV & impression PDF prêts pour votre déclaration annuelle.",
    ],
    tip: "Quand vous encodez une dépense avec +, dépliez « Options impôts » pour la classer en 2 secondes.",
    accent: "#ffd60a",
    targetTab: "commitments",
    targetLabel: "Ouvrir SPF & Impôts",
  },
  {
    id: "security",
    badge: "Étape 5 · Notifications, Sécurité & Support",
    title: "Alertes proactives, RGPD et espace Retours direct",
    summary:
      "La cloche en haut à droite vous alerte avant chaque rapatriement ou facture importante. En cas de bug ou d'idée d'amélioration, écrivez directement depuis Profil → Retours.",
    highlights: [
      "Cloche intelligente : rappels de rapatriement en 1 clic, factures imminentes et support Push iPhone (HTTPS).",
      "Confidentialité & Cookies : zéro traceur publicitaire, chiffrement AES-256-GCM des IBAN et export RGPD JSON.",
      "Profil → Retours : signalez un bug, une incohérence d'interface ou proposez une idée en toute confidentialité.",
    ],
    tip: "La clé d'accès (Face ID / Touch ID) et la double authentification (2FA) arrivent bientôt pour renforcer encore la sécurité de votre espace.",
    accent: "#a855f7",
  },
];

const GUIDE_ARTICLES: GuideArticle[] = [
  {
    id: "create-account",
    category: "security",
    question: "Comment créer un compte et valider son inscription ?",
    answer:
      "Deux chemins très simples selon votre habitude : soit en 1 clic avec votre compte Google, Apple ou Microsoft (aucun mot de passe à retenir, compte vérifié instantanément), soit avec votre adresse e-mail et un mot de passe d'au moins 8 caractères.",
    steps: [
      "Ouvrez votre profil (cercle avec vos initiales en haut à droite) → onglet Sécurité.",
      "Choisissez votre méthode : compte Google/Microsoft/Apple ou E-mail + mot de passe.",
      "En mode e-mail classique, cliquez sur le lien (ou entrez le code à 6 chiffres) reçu par e-mail pour confirmer votre adresse.",
      "Votre espace privé est prêt : vos comptes, factures et opérations vous appartiennent exclusivement.",
    ],
    keywords: "inscription creer compte email gmail microsoft apple validation confirmation",
  },
  {
    id: "passkey-explain",
    category: "security",
    question: "C'est quoi une Passkey, et comment faire sur un PC sans empreinte ni Face ID ?",
    answer:
      "Une Passkey remplace le mot de passe classique par une clé cryptographique stockée dans votre appareil. Impossible à deviner ou à voler par phishing ! Et vous n'avez PAS besoin d'un lecteur d'empreinte sur votre ordinateur.",
    steps: [
      "Sur iPhone ou Android : votre téléphone vous demande simplement Face ID ou votre empreinte digitale.",
      "Sur PC sans capteur biométrique (option 1 — la plus simple) : le PC affiche un QR code. Scannez-le avec l'appareil photo de votre téléphone et validez avec Face ID / empreinte sur votre téléphone.",
      "Sur PC sans capteur (option 2) : utilisez simplement le code PIN Windows Hello qui sert déjà à déverrouiller votre PC.",
      "Sur PC sans capteur (option 3) : votre gestionnaire de mots de passe (Dashlane, 1Password, iCloud, Google) enregistre et valide la Passkey automatiquement.",
    ],
    keywords: "passkey empreinte face id ordinateur pc windows bluetooth qr code sans mot de passe",
  },
  {
    id: "2fa-explain",
    category: "security",
    question: "Quand et comment activer la double authentification (2FA) ?",
    answer:
      "La double authentification (2FA) s'active uniquement APRÈS avoir créé votre compte, depuis Profil → Sécurité. Elle ajoute un code temporaire à 6 chiffres (changé toutes les 30 secondes) lors de la connexion sur un nouvel appareil.",
    steps: [
      "Créez et confirmez d'abord votre compte.",
      "Allez dans Profil → Sécurité puis activez « Double authentification (2FA) ».",
      "Scannez le QR code avec une application d'authentification (Apple Mots de passe, Google Authenticator ou Dashlane).",
      "Conservez les codes de secours dans un endroit sûr au cas où vous changeriez de téléphone.",
    ],
    keywords: "2fa double authentification code securite totp authenticator",
  },
  {
    id: "iban-security",
    category: "cards",
    question: "Est-ce dangereux d'enregistrer son numéro de compte (IBAN) sur sa carte ?",
    answer:
      "Non pour un IBAN (BE.. .... .... ....), car un IBAN sert à recevoir des virements et ne permet pas à quelqu'un de débiter votre compte sans votre validation bancaire (itsme / Digipass). Dans Ankora, l'IBAN est chiffré en AES-256-GCM en base de données, masqué par défaut sur la carte et re-masqué automatiquement 15 secondes après clic sur l'œil.",
    steps: [
      "Vous pouvez saisir votre IBAN dans Comptes → crayon sur la carte, ou dans Profil → Comptes.",
      "Pour identifier une carte physique, indiquez uniquement les 4 derniers chiffres (ex. 4821).",
      "Ne saisissez JAMAIS les 16 chiffres complets d'une carte Visa/Mastercard ni son code CVV.",
    ],
    keywords: "iban numero compte securite dangereux carte visa mastercard cvv chiffrement oeil copier",
  },
  {
    id: "multi-income",
    category: "budget",
    question: "Comment ajouter plusieurs rentrées différentes (ex. Salaire + Solidaris + Ethias) ?",
    answer:
      "Ankora gère autant de sources de revenus que nécessaire et additionne automatiquement leur total mensuel pour calculer votre reste à vivre et votre épargne.",
    steps: [
      "Ouvrez l'onglet Factures → section « Rentrées mensuelles ».",
      "Touchez « + Source » puis choisissez un raccourci belge (Salaire, Solidaris, Ethias, Allocations…) ou saisissez un nom libre.",
      "Indiquez le montant, la fréquence (mensuel, trimestriel, annuel), le jour de versement et le compte de réception.",
      "Cochez la pastille devant chaque rentrée dès qu'elle arrive sur votre compte bancaire.",
    ],
    keywords: "rentree revenu salaire solidaris mutuelle ethias allocations plusieurs sources",
  },
  {
    id: "double-pocket",
    category: "budget",
    question: "À quoi sert la « double poche » sur mon compte épargne ?",
    answer:
      "Quand vous mettez de l'argent de côté sur votre compte épargne pour vos factures annuelles (provisions lissées), cet argent est déjà promis à l'eau, aux poubelles ou à la taxe auto. La double poche sépare visuellement cet argent réservé de votre vraie épargne disponible pour vos projets.",
    keywords: "double poche epargne provisions lissage libre reserve",
  },
  {
    id: "quick-expense",
    category: "cards",
    question: "Comment encoder une dépense en 5 secondes avec les catégories intelligentes ?",
    answer:
      "Touchez le bouton + au centre de la barre du bas. Tapez le montant (ou utilisez +10 €, +20 €, +50 €), touchez une enseigne belge/française/luxembourgeoise/allemande (Colruyt, Delhaize, Aldi, Lidl, DM, Intermarché…) : la catégorie est reconnue automatiquement et Ankora apprend vos habitudes si vous la modifiez ou créez la vôtre.",
    keywords: "depense operation rapide magasin colruyt categorie intelligente apprendre effacer",
  },
  {
    id: "liquid-dock",
    category: "budget",
    question: "Comment fonctionne la barre de navigation mobile Liquid Glass ?",
    answer:
      "Vous pouvez soit toucher directement un onglet, soit maintenir votre doigt sur la barre du bas et le faire glisser vers la gauche ou la droite : une loupe vitrée suit votre doigt et agrandit l'icône survolée, puis ouvre l'onglet quand vous relâchez.",
    keywords: "menu dock mobile liquid glass loupe glisser navigation",
  },
  {
    id: "spf-renegotiate",
    category: "taxes",
    question: "Comment gérer un plan d'apurement SPF Finances renégociable ?",
    answer:
      "Dans l'onglet SPF & Impôts, chaque engagement peut combiner une phase de mensualités fixes (ex. 220 €/mois × 6 mois) et un solde final renégociable. Si vous obtenez un nouvel accord, touchez « Renégocier » pour ajuster la nouvelle mensualité et la durée sans perdre l'historique déjà payé.",
    keywords: "spf finances plan apurement credit renegocier mensualite impots tax-on-web",
  },
  {
    id: "monthly-envelopes",
    category: "budget",
    question: "Comment fonctionnent les enveloppes mensuelles variables (Courses, Carburant, Restos) ?",
    answer:
      "Les enveloppes mensuelles dans Accueil → Analyse & Santé sont 100 % automatiques. Dès que vous encodez une dépense avec le bouton +, Ankora reconnaît le magasin (Colruyt, Delhaize, TotalEnergies, Friterie…) et déduit instantanément le montant de l'enveloppe correspondante.",
    steps: [
      "Ouvrez Accueil → Analyse & Santé → section « Enveloppes mensuelles variables ».",
      "Ajustez les plafonds ou ajoutez une catégorie avec « + Enveloppe ».",
      "Encodez vos achats quotidiens avec + : la barre de progression et le reste disponible se mettent à jour tout seuls, puis repartent à zéro le 1er du mois suivant.",
    ],
    keywords: "enveloppes mensuelles variables courses carburant restos sorties automatique plafond",
  },
  {
    id: "proactive-savings",
    category: "budget",
    question: "Comment fonctionne l'épargne libre intelligente et où régler mon objectif ?",
    answer:
      "En mode Intelligent, Ankora calcule 20 % de ce qu'il reste après vos charges fixes, provisions et engagements, tout en protégeant votre plancher de reste à vivre (600 € par défaut) et en ajoutant un coussin proactif si un mois plus chargé arrive dans les 60 prochains jours.",
    steps: [
      "Sur l'Accueil, cliquez directement sur « Épargne intelligente · Régler » dans le Plan de virements du mois (ou Profil → Épargne).",
      "Choisissez votre mode : Intelligent (conseillé), Montant fixe (€) ou % des rentrées.",
      "En mode Intelligent, réglez votre plancher minimum garanti sur Revolut.",
    ],
    keywords: "epargne libre intelligente proactive coussin plancher pourcentage fixe objectif",
  },
  {
    id: "expenses-history",
    category: "cards",
    question: "Où voir mes dépenses réalisées mois par mois (et pourquoi les factures n'y sont pas) ?",
    answer:
      "Pour ne jamais mélanger vos achats quotidiens avec vos factures fixes ou mensualités SPF, l'onglet Comptes → Dépenses par mois affiche uniquement vos dépenses de vie courante face à votre budget Reste à vivre.",
    steps: [
      "Allez dans Comptes → sélecteur « Dépenses par mois » (ou cliquez sur « Dépenses par mois → » depuis l'Accueil).",
      "Naviguez de mois en mois ou touchez une barre de l'histogramme sur 6 mois.",
      "Modifiez (crayon), supprimez ou exportez en CSV. Pour voir aussi les factures, rentrées et virements internes, cliquez sur « Historique complet des opérations ».",
    ],
    keywords: "depenses par mois historique complet operations modifier supprimer csv filtre",
  },
  {
    id: "savings-goals",
    category: "cards",
    question: "À quoi servent les Projets d'épargne (Cagnottes) ?",
    answer:
      "Dans Comptes → Comptes & Projets, les Projets d'épargne permettent de répartir votre épargne libre en objectifs concrets (Fonds d'urgence, Vacances, Voiture…) avec jauge de progression, date cible et boutons rapides +50 € / +100 € / −50 €.",
    keywords: "projets epargne cagnottes objectifs fonds urgence vacances",
  },
  {
    id: "notifications-feedback",
    category: "security",
    question: "Comment activer les notifications iPhone et signaler un bug ou une idée ?",
    answer:
      "Touchez la cloche en haut à droite pour voir vos rappels de rapatriements et activer les alertes push (actives sur écran verrouillé iPhone iOS 16.4+ dès que l'app est en HTTPS et ajoutée sur l'écran d'accueil). Pour signaler un bug, une incohérence d'interface ou proposer une amélioration, ouvrez Profil → Retours.",
    steps: [
      "Cloche en haut à droite : rappels de rapatriement en 1 clic et alertes de réponses.",
      "Profil → onglet Retours : choisissez Bug, Idée, Cohérence ou Question puis envoyez.",
      "Vos messages restent strictement privés entre vous et l'administrateur Ankora.",
    ],
    keywords: "notification cloche iphone veille push bug idee suggestion retour support coherence",
  },
];

export function InteractiveGuideSheet({
  open,
  onClose,
  onNavigateTab,
  onOpenQuickExpense,
}: InteractiveGuideSheetProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GuideCategory>("all");
  const [openArticleId, setOpenArticleId] = useState<string | null>("passkey-explain");

  const currentStep = WALKTHROUGH_STEPS[stepIdx] ?? WALKTHROUGH_STEPS[0];

  const filteredArticles = useMemo(() => {
    const q = query
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    return GUIDE_ARTICLES.filter((a) => {
      if (category !== "all" && a.category !== category) return false;
      if (!q) return true;
      const hay = `${a.question} ${a.answer} ${a.keywords} ${(a.steps ?? []).join(" ")}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      return hay.includes(q);
    });
  }, [query, category]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Guide interactif & Aide"
      subtitle="Comprendre chaque fonction d'Ankora simplement, étape par étape"
    >
      <div className="space-y-5">
        {/* Recherche intelligente en temps réel */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            placeholder="Rechercher : enveloppes, épargne, dépenses, Passkey, IBAN, retours..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="apple-input w-full py-2.5 pl-10 pr-9 text-[14px]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Effacer la recherche"
              className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--bg-control-strong)] text-[var(--text-secondary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Visite guidée interactive en 5 cartes (masquée pendant une recherche ciblée) */}
        {!query.trim() && (
          <section className="apple-hero space-y-3.5 p-4">
            <div className="flex items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold"
                style={{
                  borderColor: `${currentStep.accent}55`,
                  backgroundColor: `${currentStep.accent}1f`,
                  color: currentStep.accent,
                }}
              >
                <Sparkles className="h-3 w-3" />
                {currentStep.badge}
              </span>
              <div className="flex items-center gap-1">
                {WALKTHROUGH_STEPS.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStepIdx(idx)}
                    aria-label={`Aller à l'étape ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === stepIdx ? "w-5 bg-[var(--brand-strong)]" : "w-1.5 bg-white/25"
                    }`}
                  />
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-[16px] font-bold leading-snug text-[var(--text-primary)]">
                {currentStep.title}
              </h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                {currentStep.summary}
              </p>
            </div>

            <div className="space-y-1.5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3">
              {currentStep.highlights.map((h) => (
                <div key={h} className="flex items-start gap-2 text-[12px] text-[var(--text-primary)]">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-strong)]" />
                  <span>{h}</span>
                </div>
              ))}
            </div>

            <p className="text-[11px] italic text-[var(--text-secondary)]">
              Astuce : {currentStep.tip}
            </p>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={stepIdx === 0}
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)] disabled:opacity-35"
                  aria-label="Étape précédente"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={stepIdx === WALKTHROUGH_STEPS.length - 1}
                  onClick={() => setStepIdx((i) => Math.min(WALKTHROUGH_STEPS.length - 1, i + 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)] disabled:opacity-35"
                  aria-label="Étape suivante"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {currentStep.targetTab && onNavigateTab ? (
                <button
                  type="button"
                  onClick={() => {
                    onNavigateTab(currentStep.targetTab!);
                    onClose();
                  }}
                  className="apple-btn-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-semibold"
                >
                  {currentStep.targetLabel} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                onOpenQuickExpense && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenQuickExpense();
                    }}
                    className="apple-btn-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-semibold"
                  >
                    Tester une saisie <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )
              )}
            </div>
          </section>
        )}

        {/* Mémo visuel rapide Passkey PC vs Mobile */}
        {!query.trim() && (
          <section className="apple-card grid grid-cols-2 gap-2.5 p-3.5">
            <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--brand-strong)]">
                <Smartphone className="h-4 w-4" /> Passkey Mobile
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Face ID ou empreinte digitale : 1 seconde, zéro mot de passe à taper.
              </p>
            </div>
            <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--blue)]">
                <Laptop className="h-4 w-4" /> PC sans empreinte
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Scannez le QR code avec votre smartphone, ou utilisez votre code PIN Windows.
              </p>
            </div>
          </section>
        )}

        {/* Filtres thématiques */}
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {(
            [
              { id: "all", label: "Tout", icon: Sparkles },
              { id: "security", label: "Compte & Sécurité", icon: ShieldCheck },
              { id: "budget", label: "Budget & Lissage", icon: ReceiptText },
              { id: "cards", label: "Comptes & Cartes", icon: Wallet },
              { id: "taxes", label: "SPF & Impôts", icon: Landmark },
            ] as const
          ).map((pill) => {
            const Icon = pill.icon;
            const active = category === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setCategory(pill.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
                  active
                    ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {pill.label}
              </button>
            );
          })}
        </div>

        {/* Questions détaillées interactives */}
        <div className="space-y-2">
          {filteredArticles.length === 0 ? (
            <div className="apple-card p-5 text-center text-[13px] text-[var(--text-secondary)]">
              Aucun résultat pour « {query} ». Essayez *Passkey*, *IBAN*, *lissage* ou *Solidaris*.
            </div>
          ) : (
            filteredArticles.map((art) => {
              const expanded = openArticleId === art.id || Boolean(query.trim());
              return (
                <div key={art.id} className="apple-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenArticleId(expanded && !query.trim() ? null : art.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                  >
                    <span className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
                      <KeyRound className="h-3.5 w-3.5 shrink-0 text-[var(--brand-strong)]" />
                      {art.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                        expanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {expanded && (
                    <div className="space-y-2.5 border-t border-[var(--border-subtle)] px-4 py-3 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                      <p>{art.answer}</p>
                      {art.steps && (
                        <ol className="space-y-1.5 pt-0.5">
                          {art.steps.map((st, idx) => (
                            <li key={st} className="flex items-start gap-2 text-[var(--text-primary)]">
                              <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[10px] font-bold text-[var(--brand-strong)]">
                                {idx + 1}
                              </span>
                              <span>{st}</span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
