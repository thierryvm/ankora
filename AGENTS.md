# Règles du projet Ankora (V2)

À lire par tout agent (Claude, Gemini, Codex) avant de toucher au code.

## Ne jamais faire

- Mettre une vraie donnée de budget ou une information personnelle dans le dépôt : il est **public**. Montants d'exemple inventés et ronds. `tests/no-real-data.test.mjs` bloque les retours.
- Écrire un secret dans le code. Tout passe par les variables décrites dans `.env.example`.
- Pousser directement sur `main` : une branche, une pull request, les contrôles au vert, puis la fusion.
- Supprimer une fonctionnalité ou changer le design sans l'accord de Thierry.
- Reprendre du code de la V1 (branche `backup-v1`) ou la déployer.

## Argent : chaque opération compte une seule fois

- Toute écriture qui touche un solde passe par `runOnce` (`src/lib/db-transaction.ts`) : une transaction SQL et une clé `Idempotency-Key`.
- Verrouiller la ligne lue (`FOR UPDATE`) avant de calculer la suivante.
- `applyMovement` applique ou annule un mouvement ; `transactions.balance_applied` dit si le solde a bougé. Ne jamais le deviner d'après les notes.
- Un bouton envoie l'état voulu (`paid`, `expected_due_date`), pas « inverser ».

## Sécurité

- Valider chaque entrée côté serveur avec Zod ; filtrer chaque requête par `user_id`.
- Actions sensibles du compte : `requireConfirmedIdentity` (`src/lib/identity.ts`).
- Essais répétés : `isThrottled` (`src/lib/auth-throttle.ts`).
- Une adresse e-mail n'est une preuve que si `users.email_verified` est vrai.
- Les réponses d'erreur ne montrent jamais de détail interne.

## Base de données

- `db/init.sql` crée la base locale ; `src/lib/schema-sql.ts` ajoute la suite, une seule fois par version. Tout y est ajout seulement et peut être relancé sans danger.
- Activer RLS sur chaque nouvelle table.

## Avant une pull request

```bash
npm run lint && npm run typecheck && npm test
npm run build && npm run test:e2e   # base locale : npm run db:up
```

Un bug corrigé vient avec un test qui échouait avant. Fichiers de 200 lignes environ, une responsabilité chacun, zéro `any`. Commits en anglais (`fix: …`, `feat: …`) qui disent ce qui est réglé, jamais comment exploiter une faille encore ouverte.
