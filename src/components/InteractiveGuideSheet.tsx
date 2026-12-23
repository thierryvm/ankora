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
    title: "Ton vrai « Reste à vivre » en un coup d'œil",
    summary:
      "Ankora sépare automatiquement l'argent réservé aux factures, l'argent mis de côté (provisions + épargne) et ce que tu peux dépenser librement au quotidien.",
    highlights: [
      "Compte Principal : reçoit tes rentrées et paie tes factures fixes.",
      "Compte Épargne (double poche) : distingue tes provisions lissées de ta vraie épargne libre et de tes projets.",
      "Épargne proactive intelligente : protège ton plancher de vie courante (ex. 600\u00A0€) et anticipe les mois plus chargés.",
    ],
    tip: "Clique sur « Épargne intelligente · Régler » dans le Plan de virements pour choisir entre Intelligent, Fixe (€) ou %.",
    accent: "#14b8a6",
    targetTab: "overview",
    targetLabel: "Ouvrir l'Accueil",
  },
  {
    id: "smoothing",
    badge: "Étape 2 · Lissage & Rentrées",
    title: "Fini les mauvaises surprises des taxes annuelles",
    summary:
      "Tes factures trimestrielles ou annuelles (eau, poubelles, taxe auto…) sont découpées en petites mensualités provisionnées chaque mois. Quand la facture tombe, l'argent attend déjà sur l'épargne.",
    highlights: [
      "Rentrées multi-sources : cumule salaire, mutuelle (Solidaris), Ethias, allocations…",
      "Pointage en 1 tap : coche chaque rentrée reçue et chaque facture payée ce mois-ci.",
      "Alertes de rapatriement : Ankora te prévient avant l'échéance pour ramener la somme vers le principal.",
    ],
    tip: "Utilise −1 mois / +1 mois ou Annuler si tu cliques trop vite : rien n'est jamais bloqué.",
    accent: "#30d158",
    targetTab: "bills",
    targetLabel: "Voir Factures & Lissage",
  },
  {
    id: "cards",
    badge: "Étape 3 · Comptes, Projets & Dépenses",
    title: "Cartes bancaires, cagnottes et historique mensuel clair",
    summary:
      "Comptes & Projets rassemble tes cartes (IBAN masqué AES-256) et tes projets d'épargne. L'onglet Dépenses par mois suit uniquement tes achats de vie courante, sans jamais les mélanger avec tes factures fixes.",
    highlights: [
      "Projets d'épargne : répartis ton épargne libre en cagnottes (Fonds d'urgence, Vacances…) avec +50\u00A0€ / +100\u00A0€ en 1 tap.",
      "Dépenses par mois : histogramme 6 mois, budget Reste à vivre restant, édition/suppression et bouton « Toutes les opérations » si besoin.",
      "Import CSV ou PDF (Belfius, BNP, ING, CBC/KBC, Revolut, BoursoBank, Crédit Agricole…) avec détection anti-doublons automatique.",
    ],
    tip: "Les enveloppes variables dans Analyse & Santé (Courses, Carburant, Restos & Sorties) se déduisent automatiquement dès que tu ajoutes une dépense avec +.",
    accent: "#0a84ff",
    targetTab: "accounts",
    targetLabel: "Gérer mes Comptes",
  },
  {
    id: "commitments",
    badge: "Étape 4 · SPF & Impôts Belgique",
    title: "Suis tes plans d'apurement et prépare Tax-on-web",
    summary:
      "Gère les plans en plusieurs étapes (ex. 6 mensualités + solde final renégociable SPF Finances) et regroupe tes dépenses déductibles par cadre fiscal belge.",
    highlights: [
      "Bouton Renégocier : recalcule instantanément tes futures mensualités si un accord change.",
      "Cadres Tax-on-web à jour : pension alimentaire (70 % en 2025 · 60 % en 2026 · 50 % dès 2027), épargne-pension, titres-services, dons.",
      "Export CSV & impression PDF prêts pour ta déclaration annuelle.",
    ],
    tip: "Quand tu ajoutes une dépense avec +, déplie « Options impôts » pour la classer en 2 secondes.",
    accent: "#ffd60a",
    targetTab: "commitments",
    targetLabel: "Ouvrir SPF & Impôts",
  },
  {
    id: "security",
    badge: "Étape 5 · Notifications, Sécurité & Support",
    title: "Alertes proactives, RGPD et espace Retours direct",
    summary:
      "La cloche en haut à droite t'alerte avant chaque rapatriement ou facture importante. En cas de bug ou d'idée d'amélioration, écris directement depuis Profil → Retours.",
    highlights: [
      "Cloche intelligente : rappels de rapatriement en 1 clic, factures imminentes et bilan du dimanche.",
      "Confidentialité & Cookies : zéro traceur publicitaire, chiffrement AES-256-GCM des IBAN et export RGPD JSON.",
      "Profil → Retours : signale un bug, une incohérence d'interface ou propose une idée en toute confidentialité.",
    ],
    tip: "Active ta clé d'accès Passkey (Face ID / empreinte / Windows Hello) et la double authentification (2FA) directement dans Profil → Sécurité.",
    accent: "#a855f7",
  },
];

const GUIDE_ARTICLES: GuideArticle[] = [
  {
    id: "create-account",
    category: "security",
    question: "Comment créer un compte et accéder à mon espace ?",
    answer:
      "Deux chemins très simples selon ton habitude : soit en 1 clic avec ton compte Google, soit avec ton adresse e-mail et un mot de passe d'au moins 8 caractères (avec 1 majuscule et 1 chiffre). L'accès est immédiat, sans e-mail de confirmation requis pour le moment.",
    steps: [
      "Ouvre la page de bienvenue ou ton profil (cercle avec tes initiales en haut à droite) → onglet Sécurité.",
      "Choisis ta méthode : compte Google ou E-mail + mot de passe.",
      "Accepte les mentions légales et la politique de confidentialité (RGPD) puis valide.",
      "Ton espace privé est prêt immédiatement : tes comptes, factures et opérations t'appartiennent exclusivement.",
    ],
    keywords: "inscription creer compte email gmail google validation confirmation",
  },
  {
    id: "passkey-explain",
    category: "security",
    question: "C'est quoi une Passkey, et comment faire sur un PC sans empreinte ni Face ID ?",
    answer:
      "Une Passkey remplace le mot de passe classique par une clé cryptographique stockée dans ton appareil. Impossible à deviner ou à voler par phishing ! Et tu n'as PAS besoin d'un lecteur d'empreinte sur ton ordinateur.",
    steps: [
      "Sur iPhone ou Android : ton téléphone te demande simplement Face ID ou ton empreinte digitale.",
      "Sur PC sans capteur biométrique (option 1 — la plus simple) : le PC affiche un QR code. Scanne-le avec l'appareil photo de ton téléphone et valide avec Face ID / empreinte sur ton téléphone.",
      "Sur PC sans capteur (option 2) : utilise simplement le code PIN Windows Hello qui sert déjà à déverrouiller ton PC.",
      "Sur PC sans capteur (option 3) : ton gestionnaire de mots de passe (Dashlane, 1Password, iCloud, Google) enregistre et valide la Passkey automatiquement.",
    ],
    keywords: "passkey empreinte face id ordinateur pc windows bluetooth qr code sans mot de passe",
  },
  {
    id: "2fa-explain",
    category: "security",
    question: "Quand et comment activer la double authentification (2FA) ?",
    answer:
      "La double authentification (2FA) s'active depuis Profil → Sécurité une fois ton compte créé. Elle ajoute un code temporaire à 6 chiffres (changé toutes les 30 secondes) lors de la connexion sur un nouvel appareil.",
    steps: [
      "Crée d'abord ton compte.",
      "Va dans Profil → Sécurité puis active « Double authentification (2FA) ».",
      "Scanne le QR code avec une application d'authentification (Apple Mots de passe, Google Authenticator ou Dashlane).",
      "Conserve les 8 codes de secours dans un endroit sûr au cas où tu changerais de téléphone.",
    ],
    keywords: "2fa double authentification code securite totp authenticator",
  },
  {
    id: "iban-security",
    category: "cards",
    question: "Est-ce dangereux d'enregistrer son numéro de compte (IBAN) sur sa carte ?",
    answer:
      "Non pour un IBAN (BE.. .... .... ....), car un IBAN sert à recevoir des virements et ne permet pas à quelqu'un de débiter ton compte sans ta validation bancaire (itsme / Digipass). Dans Ankora, l'IBAN est chiffré en AES-256-GCM en base de données, masqué par défaut sur la carte et re-masqué automatiquement 15 secondes après clic sur l'œil.",
    steps: [
      "Tu peux saisir ton IBAN dans Comptes → crayon sur la carte, ou dans Profil → Comptes.",
      "Pour identifier une carte physique, indique uniquement les 4 derniers chiffres (ex. 4821).",
      "Ne saisis JAMAIS les 16 chiffres complets d'une carte Visa/Mastercard ni son code CVV.",
    ],
    keywords: "iban numero compte securite dangereux carte visa mastercard cvv chiffrement oeil copier",
  },
  {
    id: "multi-income",
    category: "budget",
    question: "Comment ajouter plusieurs rentrées différentes (ex. Salaire + Solidaris + Ethias) ?",
    answer:
      "Ankora gère autant de sources de revenus que nécessaire et additionne automatiquement leur total mensuel pour calculer ton reste à vivre et ton épargne.",
    steps: [
      "Ouvre l'onglet Factures → section « Rentrées mensuelles ».",
      "Touche « + Source » puis choisis un raccourci belge (Salaire, Solidaris, Ethias, Allocations…) ou saisis un nom libre.",
      "Indique le montant, la fréquence (mensuel, trimestriel, annuel), le jour de versement et le compte de réception.",
      "Coche la pastille devant chaque rentrée dès qu'elle arrive sur ton compte bancaire.",
    ],
    keywords: "rentree revenu salaire solidaris mutuelle ethias allocations plusieurs sources",
  },
  {
    id: "double-pocket",
    category: "budget",
    question: "À quoi sert la « double poche » sur mon compte épargne ?",
    answer:
      "Quand tu mets de l'argent de côté sur ton compte épargne pour tes factures annuelles (provisions lissées), cet argent est déjà promis à l'eau, aux poubelles ou à la taxe auto. La double poche sépare visuellement cet argent réservé de ta vraie épargne disponible pour tes projets.",
    keywords: "double poche epargne provisions lissage libre reserve",
  },
  {
    id: "quick-expense",
    category: "cards",
    question: "Comment ajouter une dépense en 5 secondes avec les catégories intelligentes ?",
    answer:
      "Touche le bouton + au centre de la barre du bas. Tape le montant (ou utilise +10\u00A0€, +20\u00A0€, +50\u00A0€), touche une enseigne belge/française/luxembourgeoise/allemande (Colruyt, Delhaize, Aldi, Lidl, DM, Intermarché…) : la catégorie est reconnue automatiquement et Ankora apprend tes habitudes si tu la modifies ou crées la tienne.",
    keywords: "depense operation rapide magasin colruyt categorie intelligente apprendre effacer",
  },
  {
    id: "liquid-dock",
    category: "budget",
    question: "Comment fonctionne la barre de navigation mobile Liquid Glass ?",
    answer:
      "Tu peux soit toucher directement un onglet, soit maintenir ton doigt sur la barre du bas et le faire glisser vers la gauche ou la droite : une loupe vitrée suit ton doigt et agrandit l'icône survolée, puis ouvre l'onglet quand tu relâches.",
    keywords: "menu dock mobile liquid glass loupe glisser navigation",
  },
  {
    id: "spf-renegotiate",
    category: "taxes",
    question: "Comment gérer un plan d'apurement SPF Finances renégociable ?",
    answer:
      "Dans l'onglet SPF & Impôts, chaque engagement peut combiner une phase de mensualités fixes (ex. 100\u00A0€/mois × 6 mois) et un solde final renégociable. Si tu obtiens un nouvel accord, touche « Renégocier » pour ajuster la nouvelle mensualité et la durée sans perdre l'historique déjà payé.",
    keywords: "spf finances plan apurement credit renegocier mensualite impots tax-on-web",
  },
  {
    id: "tax-auditor-explain",
    category: "taxes",
    question: "Comment fonctionne l'Auditeur fiscal MyMinfin (multi-années) et pourquoi je paie parfois un gros supplément ?",
    answer:
      "L'Auditeur fiscal lit tes Avertissements-Extraits de Rôle (AER) ou Propositions de déclaration simplifiée (PDS) en mémoire vive (jamais sauvegardés) — de 1 jusqu'à 5 années en un seul envoi — pour vérifier chaque point comme un comptable belge et expliquer la vraie cause de ton solde à payer ou à récupérer.",
    steps: [
      "Ce que l'auditeur contrôle : revenus bruts (salaires 1250, indemnités mutuelle/remplacement 1266/1271, chômage 1260), précompte retenu à la source (1286/1287) et son taux réel, taxe communale, CSSS, déductions (1390, 1361, 1353, 3366, 1394…), et contrôle d'ordre de grandeur sur le barème progressif IPP belge (25 %, 40 %, 45 %, 50 %).",
      "Pourquoi un gros supplément arrive souvent en Belgique : les indemnités de mutuelle (1266) subissent un précompte légal réduit (souvent 11,11 %, voire 0 % sur certains compléments), n'ouvrent pas droit au forfait frais pro, et en cas de cumul employeur + mutuelle la même année, chaque payeur applique les tranches basses séparément avant que le SPF n'additionne tout.",
      "Comparaison multi-années (2, 3, 4 ou 5 PDF) : sélectionne plusieurs AER/PDS d'un coup pour afficher le tableau comparatif année par année (brut, précompte %, déductions, solde AER), repérer toute déduction disparue et connaître le délai légal belge (réclamation 1 an art. 371 ou dégrèvement d'office 5 ans art. 376 CIR 92).",
      "Anticiper sans stress : crée une provision lissée dédiée dans Factures ou utilise les leviers légaux (ex. épargne-pension code 1361 : jusqu'à −315\u00A0€/an de réduction fédérale).",
    ],
    keywords: "auditeur fiscal myminfin aer pds impots supplement remboursement precompte mutuelle 1266 1250 1286 multi annees bareme ipp",
  },
  {
    id: "monthly-envelopes",
    category: "budget",
    question: "Comment fonctionnent les enveloppes mensuelles variables (Courses, Carburant, Restos) ?",
    answer:
      "Les enveloppes mensuelles dans Accueil → Analyse & Santé sont 100 % automatiques. Dès que tu ajoutes une dépense avec le bouton +, Ankora reconnaît le magasin (Colruyt, Delhaize, TotalEnergies, Friterie…) et déduit instantanément le montant de l'enveloppe correspondante.",
    steps: [
      "Ouvre Accueil → Analyse & Santé → section « Enveloppes mensuelles variables ».",
      "Ajuste les plafonds ou ajoute une catégorie avec « + Enveloppe » : les tiennes (ex. Snacks) sont proposées dès qu'une dépense les utilise.",
      "Ajoute tes achats quotidiens avec + : la barre de progression et le reste disponible se mettent à jour tout seuls, puis repartent à zéro le 1er du mois suivant.",
    ],
    keywords: "enveloppes mensuelles variables courses carburant restos sorties automatique plafond",
  },
  {
    id: "proactive-savings",
    category: "budget",
    question: "Comment fonctionne l'épargne libre intelligente et où régler mon objectif ?",
    answer:
      "En mode Intelligent, Ankora calcule 20 % de ce qu'il reste après tes charges fixes, provisions et engagements, tout en protégeant ton plancher de reste à vivre (600\u00A0€ par défaut) et en ajoutant un coussin proactif si un mois plus chargé arrive dans les 60 prochains jours.",
    steps: [
      "Sur l'Accueil, clique directement sur « Épargne intelligente · Régler » dans le Plan de virements du mois (ou Profil → Épargne).",
      "Choisis ton mode : Intelligent (conseillé), Montant fixe (€) ou % des rentrées.",
      "En mode Intelligent, règle ton plancher minimum garanti pour la vie courante.",
    ],
    keywords: "epargne libre intelligente proactive coussin plancher pourcentage fixe objectif",
  },
  {
    id: "expenses-history",
    category: "cards",
    question: "Où voir mes dépenses réalisées mois par mois (et pourquoi les factures n'y sont pas) ?",
    answer:
      "Pour ne jamais mélanger tes achats quotidiens avec tes factures fixes ou mensualités SPF, l'onglet Comptes → Dépenses par mois affiche uniquement tes dépenses de vie courante face à ton budget Reste à vivre.",
    steps: [
      "Va dans Comptes → sélecteur « Dépenses par mois » (ou clique sur « Dépenses par mois → » depuis l'Accueil).",
      "Navigue de mois en mois ou touche une barre de l'histogramme sur 6 mois.",
      "Modifie (crayon), supprime ou exporte en CSV. Pour voir aussi les factures, rentrées et virements internes, clique sur « Toutes les opérations ».",
    ],
    keywords: "depenses par mois historique complet operations modifier supprimer csv filtre",
  },
  {
    id: "savings-goals",
    category: "cards",
    question: "À quoi servent les Projets d'épargne (Cagnottes) ?",
    answer:
      "Dans Comptes → Comptes & Projets, les Projets d'épargne permettent de répartir ton épargne libre en objectifs concrets (Fonds d'urgence, Vacances, Voiture…) avec jauge de progression, date cible et boutons rapides +50\u00A0€ / +100\u00A0€ / −50\u00A0€.",
    keywords: "projets epargne cagnottes objectifs fonds urgence vacances",
  },
  {
    id: "velocity-explain",
    category: "budget",
    question: "Comment lire le graphique « Vélocité du mois » ?",
    answer:
      "La Vélocité du mois compare tes dépenses de vie courante depuis le 1er du mois (courbe pleine) à une trajectoire régulière et idéale (ligne pointillée) pour tenir ton budget libre jusqu'au dernier jour du mois.",
    steps: [
      "Cumul en haut à droite : total déjà dépensé en vie courante (hors factures fixes et SPF) jusqu'au jour affiché.",
      "Badge « au-dessus / sous le rythme » : écart en euros par rapport au repère idéal du jour. Si c'est « +X € au-dessus du rythme », tu dépenses plus vite que prévu ; si c'est « X € sous le rythme », tu as de l'avance.",
      "Budget libre / mois : ton plafond mensuel de vie courante après factures, lissage, SPF et épargne cible.",
      "Repère au jour X : ce que tu aurais dû dépenser aujourd'hui en répartissant ton budget de façon parfaitement égale chaque jour du mois.",
      "Tendance fin de mois : estimation de ce que tu auras dépensé le 30 ou le 31 si tu continues exactement au même rythme.",
    ],
    keywords: "velocite graphique rythme budget cible repere aujourd hui tendance fin de mois courbe depense au dessus",
  },
  {
    id: "cash-wallet",
    category: "cards",
    question: "Comment suivre mes retraits DAB et mes dépenses en espèces (Portefeuille Espèces) ?",
    answer:
      "Le Portefeuille Espèces évite qu'un retrait au distributeur soit compté comme une dépense aveugle. Le retrait est un simple transfert vers ta poche liquide (ton Disponible réel ne change pas), puis chaque achat en billets baisse ton portefeuille et entre dans tes vraies catégories — sans jamais compter deux fois.",
    steps: [
      "Activation (1 clic) : ouvre Comptes → touche « Activer Espèces ». Si tu as déjà des billets en poche, touche le crayon sur la carte pour saisir ton solde initial.",
      "Exemple — Étape 1 (Retrait DAB de 50\u00A0€) : touche « Retrait DAB » sur ta carte Espèces (ou « Retrait DAB → Cash » dans +), choisis le distributeur (Point CASH Batopin, bpost, Crelan, Belfius…) et tape 50\u00A0€. Ton compte bancaire baisse de −50\u00A0€, ton Portefeuille Espèces monte à +50\u00A0€, ton Disponible réel reste identique et rien n'est compté comme dépense.",
      "Exemple — Étape 2 (Achat cash de 7\u00A0€) : tu achètes un hot-dog à 7\u00A0€ au marché de Noël. Touche « Dépense cash » sur la carte (ou « + » puis le bouton « Cash »), tape 7\u00A0€ et le libellé. Ton Portefeuille Espèces passe automatiquement à 43\u00A0€ (tu sais exactement ce qu'il te reste en poche) et seuls les 7\u00A0€ sont comptés dans tes dépenses du mois.",
      "Import CSV / PDF automatique : si ton Portefeuille Espèces est activé, Ankora reconnaît automatiquement les retraits d'espèces sur tes relevés bancaires, nettoie leur libellé (ex. « Retrait Point CASH · Aywaille ») et les transfère vers ta poche liquide sans double comptage.",
    ],
    keywords: "especes liquide cash retrait dab portefeuille billets monnaie double comptage batopin point cash bpost crelan exemple",
  },
  {
    id: "bill-sync-safety",
    category: "budget",
    question: "Pourquoi activer « Débit solde auto : ON » dans Factures mensuelles ?",
    answer:
      "Quand tu pointes une facture mensuelle comme « Payée », Ankora peut débiter automatiquement le compte bancaire lié pour que ton Disponible réel reste toujours fidèle à la réalité de ta banque, tout en évitant les doublons si la facture a déjà été importée par CSV ou PDF.",
    steps: [
      "Dans Factures → Factures mensuelles, laisse « Débit solde auto : ON » si tu suis ton compte manuellement entre deux relevés.",
      "Si tu viens de corriger ton solde manuellement d'après ton application bancaire, passe-le sur OFF le temps de cocher des factures déjà passées.",
      "Si tu décoches une facture pointée automatiquement, l'écriture et le débit sont immédiatement annulés.",
    ],
    keywords: "facture pointage debit solde auto coherence disponible reel banque doublon",
  },
  {
    id: "notifications-feedback",
    category: "security",
    question: "Où voir mes rappels et comment signaler un bug ou une idée ?",
    answer:
      "Touche la cloche en haut à droite pour voir tes rappels de rapatriements et d'échéances : ils se mettent à jour quand tu ouvres Ankora. L'envoi automatique sur écran verrouillé n'est pas encore disponible. Pour signaler un bug, une incohérence d'interface ou proposer une amélioration, ouvre Profil → Retours.",
    steps: [
      "Cloche en haut à droite : rappels de rapatriement en 1 clic et alertes de réponses.",
      "Profil → onglet Retours : choisis Bug, Idée, Cohérence ou Question puis envoie.",
      "Tes messages restent strictement privés entre toi et l'administrateur Ankora.",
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
                Scanne le QR code avec ton smartphone, ou utilise ton code PIN Windows.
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
              Aucun résultat pour « {query} ». Essaie *Passkey*, *IBAN*, *lissage* ou *Solidaris*.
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
