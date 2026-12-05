# Ankora — Gestion budgétaire mobile-first (v2)

Application PWA pensée **100 % mobile-first** avec design Apple sombre, base PostgreSQL sous Docker prête pour **Supabase**.

## Démarrage rapide

```bash
# 1. Lancer la base PostgreSQL locale (Docker)
npm run db:up

# 2. Installer les dépendances (si pas déjà fait)
npm install

# 3. Démarrer l'application
npm run dev
```

Ouvrez ensuite [http://localhost:3000](http://localhost:3000).

## Fonctionnalités clés

- **Vue Mensuelle & Annuelle** avec assistant de répartition automatique (Compte Principal → Compte Épargne & Revolut).
- **Double poche sur le Compte Épargne** : séparation claire entre *Provisions engagées* (lissage) et *Épargne libre*.
- **Lissage intelligent** des charges trimestrielles, semestrielles et annuelles (taxes voiture, poubelles, égouts, assurances…).
- **Engagements & Crédits modulables** (ex. plan d'apurement SPF Finances Belgique à paliers renégociables).
- **Espace Impôts Belgique (Tax-on-web)** : suivi des déductions fiscales, justificatifs et export CSV / impression.
- **Import CSV bancaire** intégré (prêt pour Enable Banking en phase 2).
- **Nom modifiable** directement dans les réglages de l'application.

## Migration vers Supabase

1. Exécutez `db/init.sql` dans le **SQL Editor** de votre projet Supabase.
2. Remplacez `DATABASE_URL` dans `.env.local` par votre chaîne de connexion PostgreSQL Supabase.
