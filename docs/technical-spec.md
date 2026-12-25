# NestWiki — Spécification technique

Clone de WikiJS — NestJS / TypeORM / MariaDB / React / TypeScript / Tailwind / shadcn / Minio

---

## 1. Présentation du projet

**NestWiki** est une plateforme de wiki collaboratif auto-hébergée. Les utilisateurs créent des pages organisées en arborescence, chaque édition est versionnée, les médias sont stockés sur Minio.

### Objectifs fonctionnels

- Créer, éditer, organiser des pages en arborescence (dossiers/sous-pages)
- Versionner chaque modification (historique + rollback)
- Uploader et insérer des médias (images, fichiers) dans les pages
- Rechercher du contenu (full-text)
- Gérer des utilisateurs, des groupes et des permissions granulaires par page ou globales (admin / membre)

---

## 2. Stack technique

| Couche          | Techno                                                               |
| --------------- | -------------------------------------------------------------------- |
| Backend         | NestJS (Node.js, TypeScript)                                         |
| ORM             | TypeORM                                                              |
| Base de données | MariaDB 11                                                           |
| Stockage objets | RustFS (S3-compatible ; remplace Minio, dont l'édition Community a été archivée en 2026) |
| Frontend        | React + TypeScript + Vite                                            |
| UI              | TailwindCSS + shadcn/ui                                              |
| Auth            | JWT (access + refresh token)                                         |
| Recherche       | MariaDB FULLTEXT (v1) → migration Meilisearch possible (v2)          |

---

## 3. Architecture globale

```
nestwiki/
├── backend/           (NestJS)
│   ├── src/
│   │   ├── auth/
│   │   │   ├── services/
│   │   │   ├── persistances/   (entités TypeORM)
│   │   │   ├── dto/
│   │   │   │   ├── in/
│   │   │   │   └── out/
│   │   │   ├── mapper/
│   │   │   ├── filters/
│   │   │   ├── exceptions/
│   │   │   ├── auth.controller.ts
│   │   │   └── auth.module.ts
│   │   ├── users/          (même structure : services/persistances/dto/mapper/filters)
│   │   ├── pages/          (idem)
│   │   ├── versions/       (idem)
│   │   ├── media/          (idem)
│   │   ├── search/         (idem)
│   │   ├── admin/          (idem)
│   │   ├── health/
│   │   ├── common/ (guards, decorators, interceptors, filters globaux)
│   │   └── main.ts
├── frontend/          (React + Vite)
│   ├── src/
│   │   ├── pages/         (routes)
│   │   ├── components/
│   │   ├── features/      (auth, pages, editor, search, admin)
│   │   ├── lib/
│   │   └── main.tsx
├── docker-compose.yml (mariadb, minio, backend, frontend)
└── docker-compose.external.yml (backend, frontend — réutilise un mariadb/minio existants)
```

Chaque module vit directement sous `src/` (pas de dossier `modules/` intermédiaire). À l'intérieur d'un module :

- `services/` — logique métier, orchestre `persistances/` et `mapper/`
- `persistances/` — entités TypeORM (couche persistance)
- `dto/in/` et `dto/out/` — DTO de requête (validés via class-validator) et de réponse (jamais l'entity brute exposée)
- `mapper/` — conversion entity ↔ DTO
- `filters/` — exception filters spécifiques au module
- `exceptions/` — exceptions métier custom
- `<module>.controller.ts` — HTTP uniquement, ne manipule que des DTO
- `<module>.module.ts`

---

## 4. Modèle de données (entités TypeORM)

### User

| Champ        | Type                        | Notes             |
| ------------ | --------------------------- | ----------------- |
| id           | uuid                        | PK                |
| email        | varchar                     | unique            |
| passwordHash | varchar                     |                   |
| displayName  | varchar                     |                   |
| avatarUrl    | varchar nullable            | pointe vers `/api/users/:id/avatar` (servi par le backend) |
| role         | enum(admin, member)         | `admin` a accès à tout ; `member` dépend de ses permissions directes et/ou de groupe (voir `UserPermission`/`PageAccessRule` plus bas). Les anciens rôles `editor`/`reader` ont été retirés (EPIC-30), migrés vers des groupes équivalents. |
| isActive     | boolean, défaut true        | Un compte désactivé ne peut plus se connecter ni rafraîchir sa session |
| failedLoginAttempts | int                  | reset à 0 sur connexion réussie |
| lockedUntil  | datetime nullable           | verrouillage temporaire après échecs répétés |
| passwordChangedAt | datetime nullable      |                   |
| createdAt    | datetime                    |                   |
| updatedAt    | datetime                    |                   |

### Page

| Champ            | Type                  | Notes                                  |
| ---------------- | --------------------- | -------------------------------------- |
| id               | uuid                  | PK                                     |
| slug             | varchar               | unique par branche                     |
| title            | varchar               | dénormalisé depuis la version courante |
| parentId         | uuid nullable         | FK → Page (arborescence)               |
| currentVersionId | uuid nullable         | FK → PageVersion                       |
| visibility       | enum(public, private) | public = visible de tous ; private = admins/détenteurs de `page.read` sur la page (direct ou via groupe) |
| createdById      | uuid                  | FK → User                              |
| createdAt        | datetime              |                                        |
| updatedAt        | datetime              |                                        |
| deletedAt        | datetime nullable     | soft delete : la page est dans la corbeille |
| deletedById      | uuid nullable         | FK → User, auteur de la suppression    |
| deletionRootId   | uuid nullable         | id de la page sur laquelle la suppression a été demandée, partagé par toute la cascade ; restaurer ou purger agit sur ce lot |
| linksVersionId   | uuid nullable         | version dont les liens sont indexés dans `PageLink` ; différente de `currentVersionId` → réindexée au démarrage |

L'unicité du slug par branche porte sur une colonne générée `active_slug` (`slug` si la page n'est pas supprimée, `NULL` sinon) : une page en corbeille ne réserve plus son slug. `trash` est un slug racine réservé.

### PageLink

Index des liens internes, recalculé à chaque nouvelle version d'une page (création, édition, fusion, restauration de version).

| Champ        | Type          | Notes                                                                 |
| ------------ | ------------- | --------------------------------------------------------------------- |
| sourcePageId | uuid          | PK, FK → Page (`ON DELETE CASCADE`), page qui contient le lien        |
| targetPath   | varchar(700)  | PK, chemin visé en minuscules, sans ancre, query ni slash final (ex. `/documentation/guide`) |

Liens indexés : `/pages/<chemin>` et `<FRONTEND_URL>/pages/<chemin>`, en lien Markdown, définition de référence ou attribut `href`/`src`, hors code. Le chemin n'est résolu qu'à la lecture, contre l'arborescence des pages actives : un lien est cassé quand aucune page active n'a ce chemin (page déplacée, en corbeille, jamais créée), et redevient valide dès qu'une page reprend ce chemin. Les liens d'une page en corbeille ne comptent pas. Au démarrage, les pages dont `linksVersionId` ≠ `currentVersionId` sont réindexées (rattrapage, contenu écrit par `seed:content`) ; `pnpm run backfill:links` fait la même chose hors de Nest.

### PageVersion

| Champ         | Type             | Notes                       |
| ------------- | ---------------- | --------------------------- |
| id            | uuid             | PK                          |
| pageId        | uuid             | FK → Page                   |
| content       | text (markdown)  |                             |
| title         | varchar          |                             |
| authorId      | uuid             | FK → User                   |
| changeSummary | varchar nullable | message de commit façon git |
| createdAt     | datetime         | append-only, jamais modifié |

### Attachment

| Champ        | Type          | Notes              |
| ------------ | ------------- | ------------------ |
| id           | uuid          | PK                 |
| pageId       | uuid nullable | FK → Page          |
| minioKey     | varchar       | chemin objet Minio |
| filename     | varchar       |                    |
| mimeType     | varchar       |                    |
| size         | int           | bytes              |
| uploadedById | uuid          | FK → User          |
| createdAt    | datetime      |                    |

### Group / GroupMember / GroupPermission

Modèle de permissions granulaires (EPIC-30, remplace `PagePermission` et l'ancien rôle `editor`).

| Champ (Group)   | Type               | Notes             |
| --------------- | ------------------ | ----------------- |
| id              | uuid                | PK                |
| name            | varchar, unique      |                   |
| description     | varchar nullable     |                   |
| createdAt       | datetime             |                   |
| updatedAt       | datetime             |                   |

`GroupMember` (table de jointure) : PK composite `(groupId, userId)`, `createdAt`.

`GroupPermission` (table de jointure) : PK composite `(groupId, permission)` où `permission` est une `GlobalPermission` (ex. `user.manage`, `tag.create`), `createdAt`.

### UserPermission

| Champ        | Type     | Notes                                       |
| ------------ | -------- | -------------------------------------------- |
| userId        | uuid     | PK composite — FK → User                     |
| permission    | varchar  | PK composite — une `GlobalPermission`        |
| createdAt     | datetime |                                                |

Permissions globales accordées **directement** à un utilisateur, en plus de celles héritées de ses groupes.

### PageAccessRule / PageAccessExclusion

| Champ (PageAccessRule) | Type                    | Notes                                                                 |
| ------------------------ | ----------------------- | ---------------------------------------------------------------------- |
| id                        | uuid                     | PK                                                                      |
| userId                    | uuid nullable            | FK → User — bénéficiaire si la règle cible un utilisateur               |
| groupId                   | uuid nullable            | FK → Group — bénéficiaire si la règle cible un groupe                   |
| pageId                    | uuid nullable            | FK → Page ; `null` = toute la wiki                                      |
| appliesTo                 | enum(page, subtree)      | `page` = cette page seule ; `subtree` = la page et toute sa descendance |
| actions                   | json (`PageAction[]`)    | ex. `page.read`, `page.edit`, `page.manage_tags`, `page.manage_permissions`… |
| grantedById               | uuid                     | FK → User (auteur de l'octroi)                                          |
| createdAt                 | datetime                 |                                                                          |

Exactement un de `userId`/`groupId` est renseigné. `PageAccessExclusion` (PK composite `ruleId` + `pageId`) retire une sous-page précise de la couverture d'une règle `subtree`, sans affecter le reste de l'arbre. Un bénéficiaire ne peut jamais recevoir, via une règle ou une permission de groupe, plus d'actions que celui qui les accorde ne détient lui-même (vérifié à chaque création/modification, voir §5 « Groupes et permissions »).

### AdminAuditLog

| Champ        | Type              | Notes                                                    |
| ------------ | ----------------- | --------------------------------------------------------- |
| id           | uuid              | PK                                                          |
| adminId      | uuid              | FK → User                                                   |
| action       | varchar           | ex. `user.role_changed`, `user.deleted`                     |
| targetType   | varchar           | ex. `User`                                                   |
| targetId     | uuid nullable     |                                                              |
| metadata     | json nullable     | détails de l'action (ex. ancien/nouveau rôle)               |
| createdAt    | datetime          |                                                              |

### SystemSetting

| Champ  | Type    | Notes                                          |
| ------ | ------- | ----------------------------------------------- |
| key    | varchar | PK, ex. `locale`                                |
| value  | varchar | ex. `fr` / `en`                                 |

Table clé/valeur générique pour les réglages globaux (pas par utilisateur). Le premier usage est la langue de l'UI (EPIC-21), extensible à d'autres réglages système futurs.

### Tag / PageTag

| Champ          | Type    | Notes        |
| -------------- | ------- | ------------ |
| Tag.id         | uuid    | PK           |
| Tag.name       | varchar | unique       |
| PageTag.pageId | uuid    | FK composite |
| PageTag.tagId  | uuid    | FK composite |

### McpApiKey

| Champ       | Type              | Notes                                   |
| ----------- | ----------------- | --------------------------------------- |
| id          | uuid              | PK                                      |
| name        | varchar           | libellé de la clé                       |
| keyHash     | varchar           | hash de la clé, jamais stockée en clair |
| scopes      | json              | ex. `["pages:write", "tags:read"]`      |
| createdById | uuid              | FK → User (admin)                       |
| lastUsedAt  | datetime nullable |                                         |
| revokedAt   | datetime nullable |                                         |
| createdAt   | datetime          |                                         |

### McpAuditLog

| Champ        | Type             | Notes                  |
| ------------ | ---------------- | ---------------------- |
| id           | uuid             | PK                     |
| apiKeyId     | uuid             | FK → McpApiKey         |
| toolName     | varchar          | ex. `wiki_create_page` |
| input        | json             | tronqué si volumineux  |
| output       | json             | tronqué si volumineux  |
| success      | boolean          |                        |
| errorMessage | varchar nullable |                        |
| createdAt    | datetime         |                        |

### Webhook

| Champ               | Type                          | Notes                                                                 |
| ------------------- | ----------------------------- | --------------------------------------------------------------------- |
| id                  | uuid                          | PK                                                                    |
| name                | varchar(100)                  |                                                                       |
| url                 | varchar(2048)                 | `http(s)`, réseau local autorisé                                      |
| format              | enum `json\|discord\|slack`   | forme du corps envoyé                                                 |
| events              | json                          | événements écoutés, ex. `["page.created", "comment.created"]`         |
| secret              | varchar                       | `whsec_…`, stocké en clair pour signer, visible des admins, régénérable |
| enabled             | boolean                       |                                                                       |
| includePrivatePages | boolean                       | défaut `false` : les événements des pages privées sont ignorés        |
| scopePageId         | uuid nullable                 | limite aux événements de cette page et de ses descendantes            |
| consecutiveFailures | int                           | envois `failed` d'affilée ; désactivation automatique à 20            |
| disabledReason      | varchar nullable              | renseigné par la désactivation automatique                            |
| createdById         | uuid                          | FK → User (admin)                                                     |
| createdAt/updatedAt | datetime                      |                                                                       |

### WebhookDelivery

| Champ          | Type                               | Notes                                                       |
| -------------- | ---------------------------------- | ----------------------------------------------------------- |
| id             | uuid                               | PK, envoyé dans `X-NestWiki-Delivery`                       |
| webhookId      | uuid                               | FK → Webhook, suppression en cascade                        |
| event          | varchar                            | ex. `page.updated`, `webhook.test`                          |
| payload        | mediumtext                         | corps exact envoyé, figé au moment de l'événement           |
| status         | enum `pending\|success\|failed`    |                                                             |
| attempts       | int                                | 6 au maximum                                                |
| nextAttemptAt  | datetime(6) nullable               | prochaine tentative ; reprises à 1 min, 5 min, 30 min, 2 h, 6 h |
| lastStatusCode | int nullable                       |                                                             |
| lastError      | varchar nullable                   |                                                             |
| durationMs     | int nullable                       |                                                             |
| createdAt      | datetime                           | purgé après 30 jours                                        |
| deliveredAt    | datetime(6) nullable               |                                                             |

Les événements (`page.created`, `page.updated`, `page.moved`, `page.deleted`, `page.restored`, `page.published`, `comment.created`, `pages.imported`) partent des événements de domaine émis par `PagesService`, `PageTrashService`, `CommentsService` et `ImportsService` (un seul `pages.imported` par import) ; `WebhookEventsListener` les reçoit de façon asynchrone et crée les envois, que `WebhookDeliveryService` traite hors de la requête (au fil de l'eau, puis toutes les 30 s pour les reprises, qui survivent à un redémarrage). Les payloads ne contiennent jamais le contenu d'une page ou d'un commentaire : titre, chemin, URL absolue, auteur, résumé de modification. Chaque envoi est un `POST` JSON avec `User-Agent: NestWiki/<version>`, `X-NestWiki-Event`, `X-NestWiki-Delivery`, `X-NestWiki-Timestamp` et `X-NestWiki-Signature: sha256=<HMAC-SHA256(secret, timestamp + "." + corps)>` ; délai de 10 s, redirections non suivies, succès sur un code 2xx, pas de reprise sur une redirection (3xx) ni sur un 4xx autre que 408 et 429. Un événement qu'aucun webhook actif n'écoute ne déclenche aucune requête sur les pages.

---

## 5. Récapitulatif complet des endpoints API

### Auth

| Méthode | Route          | Auth | Description         |
| ------- | -------------- | ---- | ------------------- |
| POST    | /auth/register | non  | Inscription — rate limit strict + Turnstile requis (EPIC-20) |
| POST    | /auth/login    | non  | Connexion — rate limit strict + Turnstile requis, verrouillage après échecs répétés (EPIC-20) |
| POST    | /auth/refresh  | non  | Rafraîchir le token |
| PATCH   | /auth/password | oui  | Changer son mot de passe ; dépose de nouveaux cookies de session, toutes les autres sessions et les accès OAuth MCP de l'utilisateur sont coupés |

Les jetons de session portent un `type` (`access` ou `refresh`) : un jeton d'un autre type, dont les jetons OAuth MCP signés avec le même secret, est refusé comme session. À chaque requête, `JwtStrategy` (via `SessionUserResolver`) recharge l'utilisateur : compte supprimé ou désactivé, ou jeton émis avant le dernier changement de mot de passe → 401, et le rôle vient de la base, pas du jeton. Le socket temps réel est authentifié de la même façon à la connexion, déconnecté à l'expiration de son jeton (le frontend rafraîchit la session et se reconnecte), et chaque événement d'une page est revérifié pour chaque socket abonné : un socket qui a perdu `page.read` quitte la room. Après expiration d'un verrouillage de compte, le compteur d'échecs repart de zéro.

L'IP cliente utilisée pour la limitation de débit et Turnstile est l'entrée de `X-Forwarded-For` ajoutée par le reverse proxy le plus proche (la dernière par défaut, `TRUST_PROXY_HOPS` dans `backend/.env` pour plusieurs proxys en série) ; les entrées écrites par le client sont ignorées.

### Users

Toutes les routes `/admin/users` sont accessibles aux administrateurs ou à quiconque détient la permission globale `user.manage` (un admin ne peut ni se rétrograder, ni se désactiver, ni se supprimer lui-même ; le dernier administrateur actif est protégé contre ces trois actions — 409 sinon). Un détenteur de `user.manage` qui n'est pas admin ne peut pas agir sur un compte admin ; il ne peut pas non plus réinitialiser le mot de passe, changer l'email, réactiver ni supprimer un membre qui détient un droit qu'il n'a pas lui-même (permission globale ou règle d'accès, directe ou via un groupe) — 403. `GET /admin/users/:id/comments` lui renvoie `content` et `pageId` à `null` pour les commentaires posés sur une page qu'il ne peut pas lire.

| Méthode | Route                                  | Auth               | Description              |
| ------- | --------------------------------------- | ------------------- | ------------------------ |
| GET     | /users/me                              | oui                 | Profil courant, avec `permissions` (globales) et `groups` |
| PATCH   | /users/me                              | oui                 | Modifier son profil      |
| GET     | /users/:id/avatar                      | anonyme             | Image servie directement par le backend (`ETag`/304, mêmes en-têtes de sécurité que `/media/:id/raw`), sans redirection ; 404 si l'utilisateur n'a pas d'avatar, 502 si le stockage échoue |
| GET     | /admin/users                           | admin ou `user.manage` | Liste des utilisateurs — filtres `?search=&role=&groupId=&active=`, pagination ; chaque ligne inclut `groups` et `isActive` |
| POST    | /admin/users                           | admin ou `user.manage` | Créer un utilisateur — sans `password`, un mot de passe temporaire est généré et renvoyé une seule fois |
| GET     | /admin/users/:id                       | admin ou `user.manage` | Détail : infos, groupes, permissions directes, dernière connexion, verrouillage |
| PATCH   | /admin/users/:id                       | admin ou `user.manage` | Modifier `displayName`/`email`/`role` (remplace l'ancien `PATCH /:id/role`) |
| PATCH   | /admin/users/:id/status                | admin ou `user.manage` | Activer/désactiver le compte |
| POST    | /admin/users/:id/reset-password        | admin ou `user.manage` | Génère un mot de passe temporaire et invalide les sessions existantes |
| POST    | /admin/users/:id/unlock                | admin ou `user.manage` | Réinitialise les tentatives de connexion échouées et le verrouillage |
| PUT     | /admin/users/:id/groups                | admin ou `user.manage` | Remplacer les groupes de l'utilisateur |
| GET     | /admin/users/:id/effective-permissions | admin ou `user.manage` | Permissions globales + règles d'accès cumulées, avec leur origine (directe ou groupe X) |
| DELETE  | /admin/users/:id                       | admin ou `user.manage` | Supprimer un utilisateur |
| PUT     | /admin/users/:id/permissions           | admin ou `user.manage` | Remplacer les permissions globales directes |
| GET     | /admin/users/:id/access-rules          | admin ou `user.manage` | Règles d'accès directes de l'utilisateur |
| POST    | /admin/users/:id/access-rules          | admin ou `user.manage` | Créer une règle d'accès directe |
| PATCH   | /admin/users/:id/access-rules/:ruleId  | admin ou `user.manage` | Modifier une règle d'accès directe |
| DELETE  | /admin/users/:id/access-rules/:ruleId  | admin ou `user.manage` | Supprimer une règle d'accès directe |

### Pages

| Méthode | Route              | Auth             | Description               |
| ------- | ------------------ | ---------------- | ------------------------- |
| POST    | /pages             | `page.create_root` (racine) ou `page.create_child` (sur le parent) | Créer une page ; sans `visibility`, la page prend celle de son parent (`private` à la racine) ; `public` sous un parent privé exige `page.manage_visibility` sur le parent, et à la racine une règle `page.manage_visibility` sur tout le wiki sans exclusion (403 sinon) ; la réponse contient `brokenLinks` (chemins des liens internes du contenu vers une page inexistante, en corbeille ou illisible pour l'appelant), comme `PATCH /pages/:id` et `GET /pages/*path`. 413 si `content` dépasse 1 000 000 caractères |
| GET     | /pages/tree        | selon visibilité | Arborescence complète     |
| GET     | /pages/*path       | selon visibilité | Lire une page par son chemin complet (slugs des ancêtres, comme dans l'URL) |
| GET     | /pages/:id/stats   | selon visibilité | Stats d'une page (vues, dernière modification, versions, commentaires, contributeurs) — n'incrémente pas les vues |
| GET     | /pages/:id/backlinks | selon visibilité | Pages lisibles par l'appelant qui contiennent un lien vers la page (`id`, `title`, `path`, `updatedAt`, triées par titre, sans la page elle-même) ; `?subtree=true` inclut les liens vers ses sous-pages, et la page elle-même si elle pointe vers l'une d'elles |
| GET     | /admin/links/broken | admin | Liens internes cassés de tout le wiki, paginés (`page`, `limit`) : `{ items: [{ sourcePage: { id, title, path }, targetPath }], total }`, triés par chemin de la page source |
| PATCH   | /pages/:id         | `page.edit` sur la page | Éditer (nouvelle version) ; avec un `baseVersionId` périmé, fusion à 3 voies automatique, ou en cas de conflit réponse `conflict: true` avec `segments` (blocs `ok`/`conflict`), `currentVersionAuthorName`, `currentVersionCreatedAt`, `currentVersionContent` (contenu de la version courante, rechargé si l'utilisateur abandonne ses modifications) et `mergedContent` (marqueurs, conservé pour l'API/MCP), sans rien enregistrer. 413 si le nouveau `content` dépasse 1 000 000 caractères (une page existante plus longue reste lisible et peut être renommée sans toucher au contenu), ou si les deux côtés de la fusion ont trop divergé de la base |
| POST    | /pages/:id/merge-preview | `page.edit` sur la page | Prévisualiser une fusion à 3 voies (base/mine/theirs) sans sauvegarder ; en cas de conflit, renvoie aussi `segments`, `currentVersionAuthorName`, `currentVersionCreatedAt` et `currentVersionContent`. 413 dans les mêmes cas que `PATCH /pages/:id` |
| PATCH   | /pages/:id/move    | `page.move` sur la page et chacune de ses sous-pages | Déplacer dans l'arbre ; avec `updateLinks: true`, chaque page que l'appelant peut éditer et qui pointe vers la page ou une de ses sous-pages reçoit une nouvelle version aux chemins mis à jour (ancre, paramètres et code conservés). Les pages en corbeille sont corrigées aussi. Renvoie la version courante après correction, avec en plus `linksUpdated`, `pagesUpdated` et `pagesSkipped` (pages non modifiables ou en échec, laissées en liens cassés) ; un échec de correction n'annule pas le déplacement |
| DELETE  | /pages/:id         | `page.delete` sur la page | Déplacer dans la corbeille (`?cascade=true` obligatoire si la page a des enfants) |
| GET     | /pages/:id/subtree-content | selon visibilité | La page et ses sous-pages lisibles, en ordre de parcours en profondeur (`id`, `title`, `slug`, `path`, `depth`, `content`, `tags`, `updatedAt`) ; une page illisible est exclue avec son sous-arbre. Sert à l'impression PDF (`/print/*`) |
| GET     | /pages/:id/export?scope=page\|subtree | selon visibilité | Export Markdown brut : `scope=page` (défaut) → `<slug>.md` ; `scope=subtree` → `<slug>.zip` (un `.md` par page, sous-pages dans `<slug>/`, médias lisibles dans `_media/<id>-<fichier>`). En-tête YAML `title`, `tags`, `updatedAt`, `source` ; liens entre pages exportées et vers les médias réécrits en chemins relatifs, autres liens du wiki en URL absolue (`FRONTEND_URL`). Limité à 10 requêtes/min par client (comme `subtree-content`) ; 413 au-delà de 500 pages ou 200 médias ; médias lus un par un pendant l'envoi de l'archive |
| GET     | /pages/trash       | connecté         | Pages en corbeille sur lesquelles l'appelant a `page.delete` (racines de suppression : titre, ancien chemin, auteur, date, nombre de sous-pages) |
| POST    | /pages/:id/restore | `page.delete` sur la page | Restaurer une racine de suppression et son lot ; 409 si le parent est en corbeille ou si le slug a été repris |
| DELETE  | /pages/:id/purge   | admin            | Supprimer définitivement une page de la corbeille et toutes ses sous-pages supprimées (versions, commentaires, suivis). Ensuite, chaque média de ces pages encore référencé par une autre page lui est rattaché, les autres sont supprimés (objet et ligne) |
| PATCH   | /pages/:id/visibility | `page.manage_visibility` sur la page et chacune de ses sous-pages | Changer la visibilité (cascade aux enfants) |

### Groupes et permissions

Modèle de permissions granulaires (EPIC-30) : chaque bénéficiaire (utilisateur ou groupe) peut recevoir des permissions globales (`GlobalPermission`, ex. `user.manage`) et des règles d'accès aux pages (`PageAccessRule` : `pageId` ou toute la wiki, portée `page`/`subtree`, `actions` parmi `PageAction`, exclusions possibles sur des descendants). La logique d'attribution est commune aux trois points d'entrée ci-dessous ; toute mutation ajoute une entrée dans `/admin/audit-log`, et un bénéficiaire ne peut jamais se voir accorder par un tiers plus d'actions que ce tiers ne détient lui-même. Le même invariant protège les comptes et les sous-arbres : `user.manage` ne permet de prendre la main sur un compte (mot de passe, email, réactivation, suppression) que si l'acteur détient tous ses droits, et une action en cascade (supprimer, déplacer, changer la visibilité) exige le droit sur chaque sous-page. `comment.moderate` permet seulement de supprimer définitivement le commentaire d'un autre utilisateur, avec ses réponses (`DELETE /comments/:id`) ; lister ou purger les commentaires d'un compte relève de `user.manage`. Une règle `subtree` dont une exclusion vise une page en corbeille reste considérée comme restreinte.

| Méthode | Route                                   | Auth                  | Description                          |
| ------- | ---------------------------------------- | ---------------------- | ------------------------------------- |
| GET     | /admin/groups                           | admin ou `user.manage` | Liste des groupes (membres, règles)  |
| POST    | /admin/groups                           | admin ou `user.manage` | Créer un groupe                       |
| GET     | /admin/groups/:id                       | admin ou `user.manage` | Détail : membres, permissions, règles |
| PATCH   | /admin/groups/:id                       | admin ou `user.manage` | Modifier nom/description              |
| DELETE  | /admin/groups/:id                       | admin ou `user.manage` | Supprimer (cascade)                   |
| PUT     | /admin/groups/:id/members               | admin ou `user.manage` | Remplacer la liste des membres        |
| PUT     | /admin/groups/:id/permissions           | admin ou `user.manage` | Remplacer les permissions globales    |
| GET     | /admin/groups/:id/access-rules          | admin ou `user.manage` | Règles d'accès du groupe              |
| POST    | /admin/groups/:id/access-rules          | admin ou `user.manage` | Créer une règle d'accès               |
| PATCH   | /admin/groups/:id/access-rules/:ruleId  | admin ou `user.manage` | Modifier une règle d'accès            |
| DELETE  | /admin/groups/:id/access-rules/:ruleId  | admin ou `user.manage` | Supprimer une règle d'accès           |
| GET     | /pages/:id/access-rules                 | `page.manage_permissions` sur la page | Règles couvrant la page (directes + héritées, bénéficiaire nommé) |
| POST    | /pages/:id/access-rules                 | `page.manage_permissions` sur la page | Créer une règle pour un utilisateur ou un groupe |
| PATCH   | /pages/:id/access-rules/:ruleId         | `page.manage_permissions` sur la page | Modifier une règle directe (non héritée) |
| DELETE  | /pages/:id/access-rules/:ruleId         | `page.manage_permissions` sur la page | Supprimer une règle directe (non héritée) |

Voir aussi `/pages/*path` et `/pages/tree`, qui exposent respectivement `permissions` (actions effectives sur la page) et `canCreateChild` par nœud.

### Versions

| Méthode | Route                                  | Auth             | Description           |
| ------- | -------------------------------------- | ---------------- | --------------------- |
| GET     | /pages/:id/versions                    | selon visibilité | Historique            |
| GET     | /pages/:id/versions/:versionId         | selon visibilité | Une version           |
| GET     | /pages/:id/versions/diff               | selon visibilité | Diff entre 2 versions ; 422 si elles diffèrent trop pour un diff ligne à ligne (plus de 5 000 lignes modifiées ou calcul de plus de 300 ms) |
| POST    | /pages/:id/versions/:versionId/restore | `page.restore_version` sur la page | Rollback ; 413 si le contenu restauré dépasse 1 000 000 caractères |

### Médias

| Méthode | Route          | Auth             | Description                                                           |
| ------- | -------------- | ---------------- | ---------------------------------------------------------------------- |
| POST    | /media/upload  | `media.upload`   | Upload vers le stockage ; réponse avec l'URL `/raw` permanente ; 413 au-delà de 20 Mo, refusé pendant la réception |
| POST    | /media         | selon visibilité | Corps `{ pageId }` : médias d'une page. Corps sans `pageId` : médiathèque globale, filtrable (search/type) et paginée (page/limit), authentifié |
| GET     | /media/:id/url | selon visibilité | Obsolète : renvoie `{ url: <URL /raw>, expiresIn: null }`, jamais d'URL présignée. Média sans page (téléversé hors d'une page) : son auteur et les admins seulement, 404 sinon (idem `/media/:id/raw` et l'export) |
| GET     | /media/:id/raw, /media/:id/raw/:filename | selon visibilité | Fichier servi directement par le backend, sans redirection (le segment `filename` est ignoré). Anonyme accepté sur une page publique, 403 sur une page privée non lisible, 404 si le média n'existe pas, n'a pas de page (hors auteur/admin) ou manque dans le stockage, 502 `{ "error": "Storage unavailable" }` si le stockage échoue. `Range` → 206/416, `If-None-Match` → 304 (après le contrôle d'accès), `ETag`, `Last-Modified`, `Cache-Control: private, max-age=300`. `Content-Disposition` inline pour png/jpeg/gif/webp/pdf, attachment sinon ; `nosniff`, CSP restrictive (`sandbox` sauf PDF), `Cross-Origin-Resource-Policy: same-site`, pas de `X-Frame-Options` |
| DELETE  | /media/:id     | `media.delete`   | Supprimer. 409 si la version courante d'une page, corbeille comprise, contient `/media/<id>/raw` (ou l'UUID de la clé objet pour les anciennes URLs présignées) ; le message ne nomme que les pages lisibles par l'appelant et compte les autres |

### Import

| Méthode | Route            | Auth | Description |
| ------- | ---------------- | ---- | ----------- |
| POST    | /imports/preview | `page.create_child` sur `parentId` (ou `page.create_root` sans `parentId`) | Multipart : `file` (`.zip` ≤ 100 Mo ou `.md`), `parentId?`, `conflict?` (`skip` par défaut, `rename`, `update`). N'écrit rien : renvoie le plan d'import (`format` détecté `nestwiki`/`obsidian`/`markdown`, arbre des pages avec chemin final, titre, tags, nombre de liens et de médias, `action` `create`/`update`/`skip` et chemin de la page existante en `conflict` ; médias à téléverser ; tags existants/manquants ; droits `tag.create`/`media.upload` ; avertissements : liens non résolus, fichiers ignorés, tags non créables, médias sans `media.upload`, slugs renommés). Export NestWiki, coffre Obsidian (`[[wikilinks]]`, `![[inclusions]]`, notes de dossier, alias, tags, `%%commentaires%%`, `==surligné==`) et Markdown simple (liens relatifs). 400 si archive invalide ou chemin `..`/absolu ; 413 au-delà de 100 Mo, 500 Mo décompressés (contrôlés pendant la décompression), 1 000 pages, d'un chemin de plus de 1 024 caractères ou 32 dossiers imbriqués, ou d'un `.md` envoyé seul de plus de 1 000 000 octets. Limité à 30 requêtes/min ; les fichiers de type non accepté, les médias de plus de 20 Mo et les notes de plus de 1 000 000 octets ne sont pas décompressés |
| POST    | /imports         | idem `/imports/preview` | Mêmes champs que l'aperçu plus `visibility?` (`private` par défaut, `public` : mêmes conditions que `POST /pages` pour chaque page existante sous laquelle l'import crée une page, 403 sinon) et `createMissingTags?`. Recalcule le plan puis l'exécute : pages créées de parent à enfant (une version chacune, `changeSummary` « Import », auteur = l'utilisateur), `update` → nouvelle `PageVersion` seulement avec `page.edit` (sinon ignorée, raison `forbidden`), sous-pages d'une page existante seulement avec `page.create_child` sur elle. Médias téléversés si `media.upload` (liens réécrits en `/api/media/<id>/raw`), tags existants appliqués, tags absents créés si `createMissingTags` et `tag.create`. Pages, versions, médias et tags écrits dans une transaction ; en cas d'échec, rollback et suppression des objets déjà téléversés. Index des liens alimenté, un seul `page.tree.changed` et un seul `pages.imported`, journal d'activité `page.imported`. 201 + rapport : `created`/`updated` (id, chemin, titre), `skipped` (raison `exists` ou `forbidden`), `media.uploaded`, `tags.created`/`tags.skipped`, avertissements de l'aperçu, `rootPath`. 413 si une page convertie dépasserait 1 000 000 caractères (liens réécrits compris), sans rien écrire. Limité à 10 requêtes/min |

### Tags

| Méthode | Route                  | Auth     | Description                |
| ------- | ---------------------- | -------- | -------------------------- |
| POST    | /tags                  | `tag.create` | Créer un tag               |
| GET     | /tags                  | non      | Lister les tags            |
| POST    | /pages/:id/tags        | `page.manage_tags` sur la page | Associer un tag à une page |
| DELETE  | /pages/:id/tags/:tagId | `page.manage_tags` sur la page | Retirer un tag d'une page  |
| DELETE  | /tags/:id              | `tag.delete` | Supprimer un tag           |

### Recherche

| Méthode | Route      | Auth             | Description         |
| ------- | ---------- | ---------------- | ------------------- |
| GET     | /search?q= | selon visibilité | Recherche full-text |

### Aperçus de liens

| Méthode | Route             | Auth | Description |
| ------- | ----------------- | ---- | ----------- |
| GET     | /meta/pages/*path | non  | HTML minimal (balises Open Graph/Twitter + composant Discord `discord:component-embed`) d'une page publique, pour les robots d'aperçu ; carte par défaut si la page est privée ou inconnue. Servi aux robots sur `/pages/*` par `frontend/nginx.conf`. N'incrémente pas les vues |

### MCP (pilotage par IA)

| Méthode   | Route                   | Auth                 | Description                                         |
| --------- | ----------------------- | -------------------- | --------------------------------------------------- |
| POST /GET | /mcp                    | clé API MCP ou jeton OAuth (scopes) | Transport MCP (JSON-RPC), expose les tools `wiki_*` avec leurs annotations (`readOnlyHint`, `destructiveHint`) ; une session `mcp-session-id` n'accepte que la clé (ou le client OAuth et l'utilisateur) qui l'a ouverte, avec un jeton qui possède au moins tous ses scopes |
| POST      | /oauth/register         | non                  | Enregistrement dynamique d'un client OAuth : 10 `redirect_uris` au plus (2 048 caractères chacune, `https`, ou `http` vers `localhost`/`127.0.0.1`/`[::1]`), `client_name` ≤ 255 caractères ; 5 requêtes/min ; les clients jamais utilisés depuis 24 h sont purgés |
| GET       | /oauth/authorize        | session              | Valide `client_id`, `redirect_uri` et `scope` (facultatif, tous les scopes MCP par défaut, `invalid_scope` si inconnu), puis redirige vers l'écran de consentement |
| GET       | /oauth/authorize/client | session              | Pour l'écran de consentement : nom enregistré du client, hôte de redirection et scopes demandés |
| POST      | /oauth/authorize/decision | admin              | Accorder (`scope` : sous-ensemble choisi, ex. lecture seule) ou refuser l'accès ; les jetons OAuth ne portent que les scopes accordés, et le refresh est refusé si l'admin a été rétrogradé, désactivé ou a changé de mot de passe |
| POST      | /admin/mcp/api-keys     | admin                | Créer une clé API MCP                               |
| GET       | /admin/mcp/api-keys     | admin                | Lister les clés API MCP                             |
| DELETE    | /admin/mcp/api-keys/:id | admin                | Révoquer une clé                                    |
| GET       | /admin/mcp/audit-log    | admin                | Journal des actions effectuées par les IA           |

### Webhooks sortants

| Méthode | Route                                         | Auth  | Description |
| ------- | --------------------------------------------- | ----- | ----------- |
| GET     | /admin/webhooks                               | admin | Lister les webhooks, avec leur secret et leur dernier envoi (`lastDelivery` : `createdAt`, `status`, `lastStatusCode`, ou `null`) |
| POST    | /admin/webhooks                               | admin | Créer un webhook (`name`, `url`, `events`, `format?`, `includePrivatePages?`, `scopePageId?`, `enabled?`) ; secret généré ; audit `webhook.create` |
| GET     | /admin/webhooks/:id                           | admin | Lire un webhook |
| PATCH   | /admin/webhooks/:id                           | admin | Modifier un webhook ; le réactiver remet à zéro `consecutiveFailures` ; audit `webhook.update` |
| DELETE  | /admin/webhooks/:id                           | admin | Supprimer un webhook et ses envois ; audit `webhook.delete` |
| POST    | /admin/webhooks/:id/test                      | admin | Envoyer `webhook.test` immédiatement, une seule fois, et renvoyer l'envoi |
| POST    | /admin/webhooks/:id/rotate-secret             | admin | Régénérer le secret ; audit `webhook.rotate_secret` |
| GET     | /admin/webhooks/:id/deliveries                | admin | Envois paginés, du plus récent (`?status=pending\|success\|failed&page&limit`) |
| POST    | /admin/webhooks/deliveries/:deliveryId/redeliver | admin | Renvoyer un envoi : nouvel envoi au même contenu, tenté immédiatement puis repris en cas d'échec (une seule tentative pour une copie de `webhook.test`) ; 409 si le webhook est désactivé |

### Sécurité

| Méthode | Route              | Auth  | Description                        |
| ------- | ------------------- | ----- | ------------------------------------ |
| GET     | /admin/audit-log    | admin | Journal des actions admin sensibles |

### Réglages système

| Méthode | Route                  | Auth  | Description                          |
| ------- | ------------------------ | ----- | -------------------------------------- |
| GET     | /settings                | non   | Réglages publics (ex. langue de l'UI) |
| PATCH   | /admin/settings/:key     | admin | Modifier un réglage système           |
| GET     | /admin/version           | admin | Version installée et dernière release GitHub (cache 6 h, `UPDATE_CHECK=false` pour désactiver) |

---

Installation et configuration : voir le [README](../README.md). Exemple de déploiement continu (tunnel Cloudflare, `docker-compose.external.yml`) : [deployment.md](deployment.md).
