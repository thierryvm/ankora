# Ankora — Vrai disponible, lissage de factures & impôts (Belgique)

**Ankora** est une application web progressive (**PWA**) mobile-first conçue pour piloter son budget en Belgique en toute clarté : connaître son **vrai disponible** après factures en attente, lisser ses charges annuelles sans mauvaise surprise, suivre ses plans **SPF Finances** et préparer sa déclaration **Tax-on-web / MyMinfin**.

🌐 **Application en ligne :** [https://ankora.be](https://ankora.be)

---

## Fonctionnalités principales

### 1. Pilotage budgétaire & Vrai disponible
- **Disponible réel aujourd'hui** : solde des comptes courants + **Portefeuille Espèces** moins les factures encore à passer ce mois-ci, isolé par compte (ex. Belfius Principal + Revolut + Espèces).
- **Plan mensuel interactif** : anneau de répartition (*donut*) réactif au survol et au clic, synchronisé avec les 5 postes (*Fixes*, *Lissage*, *SPF / Crédits*, *Épargne cible*, *Budget mois cible*).
- **Projection sur 12 mois (`Annuel`)** : graphique interactif, vue détaillée mois par mois avec rapatriements d'épargne compacts et cascade complète au clic.
- **Analyse & Santé financière** : score de santé sur 100, courbe de **vélocité du mois** (avec explication claire du rythme, du repère journalier et de la tendance fin de mois), règle indicative 50/30/20, ce qu'il te reste chaque mois et enveloppes mensuelles variables.

### 2. Factures mensuelles & Lissage intelligent
- **Pointage rapide avec débit automatique anti-doublon** : cocher une facture fixe *Payée* débite automatiquement le compte lié (option **Débit solde auto : ON/OFF** avec garde anti-doublon si déjà importée par CSV/PDF) et annule proprement au dépointage.
- **Enveloppes lissées** pour les charges trimestrielles, semestrielles et annuelles (taxes auto, poubelles, égouts, eau, assurances, abonnements).
- **Double poche sur le compte Épargne** : séparation nette entre *Provisions engagées* (lissage) et *Épargne libre*.

### 3. Multi-comptes, Portefeuille Espèces & Import CSV / PDF
- **Cartes bancaires réalistes** (Belfius, Revolut, CBC/KBC, ING, BNP Paribas Fortis, etc.) avec puce EMV, ondes NFC, couleurs bancaires fidèles et jauge *Prov. / Libre* pour l'épargne.
- **Portefeuille Espèces (argent liquide)** : carte dédiée activable en 1 clic dans *Comptes* pour suivre les **retraits DAB** (bibliothèque 1-tap *Point CASH Batopin*, *bpost*, *Crelan*, *Belfius*, *BNP*, *ING*, *CBC/KBC*, *Argenta*) comme transferts sans double comptage, puis ventiler chaque achat payé en liquide et connaître en temps réel ce qu'il reste en poche.
- **Saisie IBAN sécurisée** : formatage automatique en blocs de 4 caractères (`BE68 5390 0754 7034`), validation bancaire officielle **ISO 13616 (Mod-97)**, affichage masqué avec révélation temporaire 15 s / copie 1 tap, et garde-fou bloquant la saisie accidentelle de numéros de carte à 16 chiffres ou de codes CVV.
- **Journal des dépenses par mois & Import CSV / PDF** : filtres par période, périmètre (*Dépenses courantes* / *Toutes les opérations*), compte et catégorie, **import de relevés bancaires `.CSV` et `.PDF`** avec nettoyage automatique des libellés DAB, routage vers le *Portefeuille Espèces* et déduplication, plus **projets d'épargne** (cagnottes).

### 4. SPF Finances & Préparation fiscale belge
- **Engagements & plans d'apurement SPF** à paliers modulables (mensualités + solde final renégociable avec alertes de révision).
- **Espace Impôts (Tax-on-web)** : suivi des postes déductibles belges (codes officiels copiables en 1 clic, justificatifs, export CSV et synthèse PDF).
- **Auditeur de déclaration / PDS MyMinfin (PDF)** : analyse en mémoire sur le serveur, sans rien enregistrer, d'une proposition de déclaration simplifiée (PDS) ou déclaration PDF pour repérer les oublis (ex. pension alimentaire code 1390) et exporter la version corrigée.

### 5. Expérience PWA complète & Hors-ligne (`v3`)
- **Mode hors-ligne complet** : Service Worker (`public/sw.js`) avec cache `Cache-First` pour les assets statiques, `Network-First` avec repli hors-ligne pour les pages, et **zéro mise en cache** des routes `/api/*` dans le cache partagé.
- **File d'attente IndexedDB + synchronisation automatique** (`src/lib/offline-sync.ts`) : permet d'encoder une dépense ou de pointer une facture sans réseau avec mise à jour optimiste immédiate, puis rejeu FIFO automatique au retour de la connexion (purge complète à la déconnexion).
- **Synchronisation multi-appareils** (PC ↔ PWA iPhone/Android) au retour au premier plan (`visibilitychange` / `focus`), persistance de l'onglet actif au rafraîchissement (`#comptes`, `#depenses`, `#factures`, `#impots`), et lien rapide `/?quick=1` pour raccourci écran verrouillé.
- **Avatar de profil recadrable** : import JPEG, PNG, WebP et **photos iPhone `.HEIC` / `.HEIF`** converties côté serveur en mémoire (`libheif-js` + `jpeg-js`).

---

## Authentification & Sécurité

- **Passkeys (WebAuthn)** : connexion biométrique sans mot de passe (Face ID, Touch ID, Windows Hello) via `@simplewebauthn/server` & `@simplewebauthn/browser`.
- **Connexion avec Google** : flux OAuth 2.0 **PKCE S256** avec vérification 2FA si activée.
- **Double authentification (2FA TOTP)** native compatible Dashlane, Google Authenticator et Apple Mots de passe (QR code local, tolérance de dérive d'horloge et 8 codes de secours à usage unique).
- **Durcissement OWASP Top 10:2025** :
  - Mots de passe hachés (`scrypt`), sessions `HttpOnly` / `SameSite=Lax` hachées en base, révocation des autres sessions au changement de mot de passe.
  - Chiffrement applicatif **AES-256-GCM** des champs sensibles (IBAN, secrets TOTP).
  - Protection anti-CSRF (`Sec-Fetch-Site` + contrôle `Origin`/`Host`) et blocage périmétrique des fichiers sensibles dans `src/proxy.ts`.
  - En-têtes de sécurité stricts (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`), validation **Zod v4**, conformité **RGPD** (export JSON/CSV, suppression transactionnelle du compte, gestion/reset des cookies) et isolation par utilisateur : le serveur filtre chaque requête par compte, et l'accès direct aux tables est fermé (**PostgreSQL RLS**).
- **SEO & Guides statiques** : 4 pages piliers dédiées (`/vrai-disponible-budget`, `/lissage-factures-annuelles`, `/simulateur-reste-a-vivre`, `/budget-spf-finances-tax-on-web`), `sitemap.xml`, `robots.txt` et `llms.txt`.

---

## Stack technique

- **Framework** : Next.js `16.5` (App Router, Turbopack, `src/proxy.ts`) · React `19` · TypeScript `6.0`
- **Style** : Tailwind CSS `4` · Lucide Icons
- **Base de données** : PostgreSQL (`16` avec Docker en local · `17` avec **Supabase** en production, schéma dédié `ankora_v2`)
- **Validation & Sécurité** : Zod `4` · `@simplewebauthn` · `qrcode`
- **Médias & Documents** : `libheif-js` (WASM) + `jpeg-js` (HEIC) · `unpdf` (audit PDF MyMinfin)
- **Observabilité** : `@vercel/analytics` & `@vercel/speed-insights` (actifs uniquement en production Vercel)

---

## Démarrage en local

### Prérequis
- Node.js `24` (version du site en ligne ; `20.9` au minimum)
- Docker Desktop (pour PostgreSQL local)

### Installation

```bash
# 1. Installer les dépendances
npm install

# 2. Configurer les variables d'environnement locales (.env.local)
# (voir la section Variables d'environnement ci-dessous)

# 3. Démarrer PostgreSQL local (Docker)
npm run db:up

# 4. Lancer le serveur de développement
npm run dev
```

L'application est ensuite accessible sur [http://localhost:3000](http://localhost:3000).

### Scripts disponibles

| Commande | Description |
| --- | --- |
| `npm run dev` | Démarre Next.js en mode développement sur le port `3000` |
| `npm run build` | Compile l'application de production et vérifie TypeScript |
| `npm run start` | Lance le build de production localement sur le port `3000` |
| `npm test` | Tests rapides, dont celui qui bloque les données réelles (dépôt public) |
| `npm run lint` | Contrôle la qualité du code (les erreurs bloquent, les avertissements restent à traiter) |
| `npm run typecheck` | Vérifie les types TypeScript |
| `npm run test:e2e` | Parcours complets dans un navigateur (build et base locale requis) |
| `npm run db:up` | Démarre le conteneur PostgreSQL local via Docker Compose |
| `npm run db:down` | Arrête le conteneur PostgreSQL local |
| `npm run db:reset` | Réinitialise complètement la base PostgreSQL locale (données effacées) |

---

## Variables d'environnement (`.env.local`)

Copiez `.env.example` vers `.env.local` : chaque variable y est expliquée. Ne commitez jamais `.env.local`.

---

## Déploiement (Vercel + Supabase)

1. Initialisez le schéma PostgreSQL sur Supabase avec `db/init.sql`. RLS est activé sur chaque table, sans règle d'ouverture : seul le serveur lit les données.
2. Renseignez les variables d'environnement dans **Vercel → Project Settings → Environment Variables** (`DATABASE_URL`, `ANKORA_ENCRYPTION_KEY`, `ANKORA_DB_SCHEMA`, et clés publiques Supabase si Google Sign-In est activé).
3. Ouvrez une pull request : une fois les contrôles au vert, sa fusion dans `main` met le site en ligne (les branches `claude/*` et `dependabot/**` ne sont pas déployées, voir `vercel.json`). Les changements de schéma s'appliquent seuls au premier démarrage (`src/lib/schema-sql.ts`). La route `/api/health` permet de vérifier l'état de l'instance et de la connexion base de données.
