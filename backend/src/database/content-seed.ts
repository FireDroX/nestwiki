import 'dotenv/config';
import { DataSource, IsNull } from 'typeorm';
import { Page } from '../pages/entities/page.entity.js';
import { PageVersion } from '../pages/entities/page-version.entity.js';
import { PageTag } from '../tags/entities/page-tag.entity.js';
import { Tag } from '../tags/entities/tag.entity.js';
import { User } from '../users/entities/user.entity.js';
import {
  loadChangelog,
  parseChangelog,
  renderReleaseNotesPage,
} from './release-notes.js';

interface PageSeed {
  slug: string;
  title: string;
  content?: string;
  tags?: string[];
  children?: PageSeed[];
}

interface TagSeed {
  name: string;
  color: string;
}

const TAG_SEED: TagSeed[] = [
  { name: 'documentation', color: '#3b82f6' },
  { name: 'guide', color: '#6366f1' },
  { name: 'installation', color: '#22c55e' },
  { name: 'configuration', color: '#f59e0b' },
  { name: 'api', color: '#a855f7' },
  { name: 'changelog', color: '#14b8a6' },
  { name: 'mcp', color: '#ec4899' },
];

const PAGE_TREE_SEED: PageSeed[] = [
  {
    slug: 'documentation',
    title: 'Documentation',
    content: `<style>
.doc-hero {
  border: 1px solid var(--border);
  border-radius: calc(var(--radius) * 2);
  background: var(--card);
  padding: 1.75rem 2rem;
  margin: 1rem 0 1.75rem;
}
.doc-hero h1 {
  margin: 0 0 0.5rem;
  font-size: 1.6rem;
}
.doc-hero p {
  margin: 0;
  color: var(--muted-foreground);
}
.doc-link-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.75rem;
  margin: 1.25rem 0;
}
.doc-link-card {
  display: block;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.9rem 1rem;
  text-decoration: none;
  color: var(--foreground);
  background: var(--background);
  transition: border-color 0.15s ease, transform 0.15s ease;
}
.doc-link-card:hover {
  border-color: var(--primary);
  transform: translateY(-1px);
}
.doc-link-card strong {
  display: block;
  color: var(--primary);
  margin-bottom: 0.2rem;
}
.doc-link-card span {
  font-size: 0.85rem;
  color: var(--muted-foreground);
}
</style>

<div class="doc-hero">
  <h1>Documentation NestWiki</h1>
  <p>Tout ce qu'il faut pour installer, configurer, déployer et utiliser NestWiki — utilisez l'arborescence à gauche pour naviguer, ou les raccourcis ci-dessous.</p>
</div>

<div class="doc-link-grid">
  <a class="doc-link-card" href="/pages/documentation/guide-demarrage">
    <strong>Guide de démarrage</strong>
    <span>Installer, configurer et lancer NestWiki en local</span>
  </a>
  <a class="doc-link-card" href="/pages/documentation/guide-demarrage/deploiement">
    <strong>Déploiement</strong>
    <span>Mise en production avec Docker Compose et CI/CD</span>
  </a>
  <a class="doc-link-card" href="/pages/documentation/endpoints">
    <strong>Endpoints</strong>
    <span>Référence complète de l'API REST</span>
  </a>
  <a class="doc-link-card" href="/pages/documentation/apercus-de-liens">
    <strong>Aperçus de liens</strong>
    <span>Cartes Discord et Open Graph de chaque page</span>
  </a>
  <a class="doc-link-card" href="/pages/documentation/mcp">
    <strong>Intégration MCP</strong>
    <span>Piloter le wiki depuis un assistant IA</span>
  </a>
  <a class="doc-link-card" href="/pages/documentation/marquages-disponibles">
    <strong>Marquages disponibles</strong>
    <span>Markdown, HTML/CSS et LaTeX dans le contenu d'une page</span>
  </a>
  <a class="doc-link-card" href="/pages/documentation/retroliens-liens-casses">
    <strong>Rétroliens et liens cassés</strong>
    <span>Pages qui pointent ici et liens vers des pages introuvables</span>
  </a>
  <a class="doc-link-card" href="/pages/documentation/webhooks">
    <strong>Webhooks</strong>
    <span>Prévenir Discord, Slack ou n8n des changements du wiki</span>
  </a>
  <a class="doc-link-card" href="/pages/documentation/importer-obsidian-markdown">
    <strong>Importer depuis Obsidian ou Markdown</strong>
    <span>Créer des pages depuis un coffre, un dossier ou un export</span>
  </a>
  <a class="doc-link-card" href="/pages/documentation/notes-de-version">
    <strong>Notes de version</strong>
    <span>Historique de tous les changements</span>
  </a>
</div>`,
    tags: ['documentation'],
    children: [
      {
        slug: 'guide-demarrage',
        title: 'Guide de démarrage',
        tags: ['guide', 'documentation'],
        content: `<style>
.step-grid {
  display: grid;
  gap: 0.9rem;
  margin: 1.25rem 0;
}
.step-card {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
  padding: 1rem 1.25rem;
}
.step-number {
  flex-shrink: 0;
  width: 2rem;
  height: 2rem;
  border-radius: 999px;
  background: var(--primary);
  color: var(--primary-foreground);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
}
.step-card h3 {
  margin: 0 0 0.35rem;
  font-size: 1rem;
}
.step-card p {
  margin: 0;
  color: var(--muted-foreground);
}
</style>

# Guide de démarrage

Ce guide couvre l'installation locale, la configuration, et le déploiement en production de NestWiki, de bout en bout.

## Vue d'ensemble

NestWiki est un monorepo pnpm avec deux packages : \`backend/\` (NestJS + TypeORM + MariaDB) et \`frontend/\` (React + Vite). Les pages [Installation](/pages/documentation/guide-demarrage/installation), [Configuration](/pages/documentation/guide-demarrage/configuration) et [Déploiement](/pages/documentation/guide-demarrage/deploiement) détaillent chaque étape ; ce qui suit résume le parcours local complet.

## Étapes

<div class="step-grid">

<div class="step-card">
<div class="step-number">1</div>
<div>
<h3>Installation</h3>
<p>Cloner le dépôt, installer les dépendances, démarrer MariaDB et Minio via Docker. Voir <a href="/pages/documentation/guide-demarrage/installation">Installation</a>.</p>
</div>
</div>

<div class="step-card">
<div class="step-number">2</div>
<div>
<h3>Configuration</h3>
<p>Copier et renseigner les trois fichiers <code>.env</code> (racine, <code>backend/</code>, <code>frontend/</code>). Voir <a href="/pages/documentation/guide-demarrage/configuration">Configuration</a>.</p>
</div>
</div>

<div class="step-card">
<div class="step-number">3</div>
<div>
<h3>Migrations</h3>
<p>Appliquer le schéma de base de données avec <code>cd backend && pnpm run migration:run</code>.</p>
</div>
</div>

<div class="step-card">
<div class="step-number">4</div>
<div>
<h3>Compte administrateur</h3>
<p>Renseignez <code>ADMIN_EMAIL</code>, <code>ADMIN_PASSWORD</code> et <code>ADMIN_DISPLAY_NAME</code> dans <code>backend/.env</code> : le premier admin est créé automatiquement au premier démarrage.</p>
</div>
</div>

<div class="step-card">
<div class="step-number">5</div>
<div>
<h3>Démarrage</h3>
<p>Deux terminaux depuis la racine du dépôt : <code>pnpm run back:dev</code> (backend sur :3000) et <code>pnpm run front:dev</code> (frontend sur :5173).</p>
</div>
</div>

<div class="step-card">
<div class="step-number">6</div>
<div>
<h3>Connexion</h3>
<p>Ouvrir <a href="http://localhost:5173">http://localhost:5173</a> et se connecter avec le compte créé à l'étape 4, ou s'inscrire via la page d'inscription.</p>
</div>
</div>

</div>

## Éditer à plusieurs

Si quelqu'un enregistre la page pendant que vous l'éditez, ses modifications sont fusionnées automatiquement avec les vôtres tant qu'elles ne touchent pas les mêmes lignes. Dans le cas contraire, un écran de résolution affiche chaque bloc en conflit côte à côte (votre version / la sienne), avec les actions « Garder la mienne », « Garder la leur » et « Garder les deux ». « Appliquer » remet le résultat dans l'éditeur pour relecture avant d'enregistrer, et « Abandonner mes modifications » reprend la version enregistrée.

## Exporter une page

Le bouton « Exporter » d'une page propose :

- **PDF (cette page)** : ouvre l'impression du navigateur, qui enregistre la page en PDF avec le même rendu que sur le site (encadrés, formules, diagrammes, code coloré). Les sections repliables sont dépliées et le thème clair est utilisé le temps de l'impression.
- **PDF avec les sous-pages** : ouvre un nouvel onglet avec une page de garde, un sommaire et chaque sous-page lisible à la suite, puis lance l'impression.
- **Markdown brut (.md)** : le texte source de la page, précédé d'un en-tête (titre, tags, date, adresse d'origine). Les liens vers le wiki et les images pointent vers l'adresse complète de l'instance.
- **Markdown avec les sous-pages (.zip)** : une archive avec un fichier par page (les sous-pages dans un dossier du même nom) et les images utilisées dans \`_media/\`. Les liens entre pages exportées deviennent des liens relatifs entre fichiers.

Seules les pages que vous pouvez lire sont exportées. Une archive est limitée à 500 pages et 200 images : au-delà, exportez une partie plus petite de l'arborescence.

## Étapes suivantes

- Créez votre première page depuis le bouton "Nouvelle page" de la barre latérale.
- Consultez [Marquages disponibles](/pages/documentation/marquages-disponibles) pour écrire du Markdown, du HTML/CSS ou des formules LaTeX dans vos pages.
- Consultez la page [Endpoints](/pages/documentation/endpoints) pour la référence complète de l'API.
- Pour mettre NestWiki en production, voir [Déploiement](/pages/documentation/guide-demarrage/deploiement).`,
        children: [
          {
            slug: 'installation',
            title: 'Installation',
            tags: ['installation'],
            content: `<style>
.callout {
  display: flex;
  gap: 0.75rem;
  border: 1px solid var(--border);
  border-left: 4px solid var(--primary);
  border-radius: var(--radius);
  background: var(--card);
  padding: 0.9rem 1.1rem;
  margin: 1.1rem 0;
}
.callout-icon {
  font-size: 1.1rem;
  line-height: 1.4;
}
.callout strong {
  color: var(--primary);
}
</style>

# Installation

## Prérequis

- Node.js 22+, [pnpm](https://pnpm.io/) (version pinnée dans le champ \`packageManager\` de \`package.json\`)
- Docker + Docker Compose (pour MariaDB et Minio)

<div class="callout">
  <span class="callout-icon">💡</span>
  <span><strong>Astuce.</strong> Les trois fichiers <code>.env</code> ne sont jamais commités — copiez chaque <code>.env.example</code> et renseignez les valeurs avant de lancer <code>docker compose</code>, sinon le démarrage échoue faute de variables.</span>
</div>

## Installation locale (développement)

\`\`\`bash
git clone <url-du-dépôt>
cd wiki

# MariaDB + Minio
docker compose up -d

# Copier les 3 fichiers .env.example -> .env et renseigner les valeurs
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

pnpm install

cd backend
pnpm run migration:run    # crée le schéma
pnpm run seed:admin       # premier admin (ADMIN_* de backend/.env), aussi créé au démarrage
pnpm run seed:content     # arborescence de doc/notes de version/FAQ
cd ..

pnpm run back:dev   # terminal 1 — backend sur :3000
pnpm run front:dev  # terminal 2 — frontend sur :5173
\`\`\`

Passez à la page [Configuration](/pages/documentation/guide-demarrage/configuration) pour le détail des trois fichiers \`.env\`, ou à [Déploiement](/pages/documentation/guide-demarrage/deploiement) pour la mise en production.

![Aperçu du tableau de bord](https://placehold.co/480x240?text=Dashboard)`,
          },
          {
            slug: 'configuration',
            title: 'Configuration',
            tags: ['configuration'],
            content: `<style>
.config-table th {
  color: var(--primary);
  text-align: left;
}
.config-table code {
  background: var(--muted);
  padding: 0.1rem 0.35rem;
  border-radius: calc(var(--radius) * 0.5);
}
</style>

# Configuration

La configuration se fait via trois fichiers \`.env\` distincts, chacun avec un \`.env.example\` à copier :

<table class="config-table">
<thead><tr><th>Fichier</th><th>Rôle</th></tr></thead>
<tbody>
<tr><td><code>.env</code> (racine)</td><td>Identifiants MariaDB/Minio pour <code>docker-compose.yml</code></td></tr>
<tr><td><code>backend/.env</code></td><td>Port, URL du frontend (CORS), connexion DB, connexion Minio</td></tr>
<tr><td><code>frontend/.env</code></td><td><code>VITE_API_URL</code>, URL de base de l'API backend (préfixe <code>/api</code> inclus)</td></tr>
</tbody>
</table>

Une fois les trois fichiers renseignés, démarrez les serveurs de développement :

\`\`\`bash
pnpm run back:dev   # backend sur http://localhost:3000
pnpm run front:dev  # frontend sur http://localhost:5173
\`\`\``,
          },
          {
            slug: 'deploiement',
            title: 'Déploiement',
            tags: ['installation', 'configuration'],
            content: `<style>
.callout {
  display: flex;
  gap: 0.75rem;
  border: 1px solid var(--border);
  border-left: 4px solid var(--primary);
  border-radius: var(--radius);
  background: var(--card);
  padding: 0.9rem 1.1rem;
  margin: 1.1rem 0;
}
.callout.callout-warning {
  border-left-color: var(--destructive);
}
.callout-icon {
  font-size: 1.1rem;
  line-height: 1.4;
}
.callout strong {
  color: var(--primary);
}
.callout-warning strong {
  color: var(--destructive);
}
</style>

# Déploiement

## Docker Compose en production

Deux versions du \`docker-compose\` sont disponibles :

- **\`docker-compose.yml\`** — version complète (\`mariadb\`, \`minio\`, \`backend\`, \`frontend\`), pour un serveur vierge qui n'a encore ni base de données ni stockage objet. Usage manuel uniquement (\`docker compose up -d --build\`), non branché sur le déploiement continu.
- **\`docker-compose.external.yml\`** — version allégée (\`backend\`, \`frontend\` seulement), pour réutiliser un MariaDB et un Minio déjà existants sur le serveur (ex. mutualisés avec d'autres apps) plutôt que d'en relancer une paire dédiée. Le backend rejoint les réseaux Docker **externes** où vivent déjà ces conteneurs, nommés par \`DATABASE_NETWORK\` et \`STORAGE_NETWORK\` dans le \`.env\` racine (\`mariadb-network\` par défaut, ou des réseaux \`--internal\` dédiés pour isoler le backend des autres conteneurs) ; le frontend reste seul avec le backend et ne voit ni la base ni le stockage. **C'est celle-ci qu'utilise \`.github/workflows/deploy.yml\`** (\`docker compose -f docker-compose.external.yml pull\` puis \`up -d\`) — le déploiement continu part donc du principe que le mariadb/minio cible existe déjà sur le serveur ; adapter le workflow si un déploiement doit un jour repartir de la version complète.

\`backend\`/\`frontend\` se construisent depuis \`backend/Dockerfile\`/\`frontend/Dockerfile\` (contexte = racine du dépôt, pour le workspace pnpm) dans les deux cas. \`backend/Dockerfile\` exécute \`backend/entrypoint.sh\` au démarrage du conteneur, avec \`node\` directement sur le code compilé (l'image ne contient ni pnpm ni les sources TypeScript) : migrations, création du premier admin depuis \`ADMIN_*\` s'il n'en existe aucun, seed du contenu (documentation et notes de version), puis le serveur. Si une étape échoue, le conteneur ne démarre pas (\`set -e\`), plutôt que de tourner sur un schéma ou un contenu incohérent. Toutes les étapes sont idempotentes : redémarrer sans changement ne fait rien.

<div class="callout callout-warning">
  <span class="callout-icon">⚠️</span>
  <span><strong>Images/médias affichés dans les pages.</strong> Images, PDF et avatars sont servis par le backend lui-même (<code>/api/media/&lt;id&gt;/raw</code>, <code>/api/users/&lt;id&gt;/avatar</code>) après contrôle des droits : <code>MINIO_ENDPOINT</code> n'a besoin d'être joignable que depuis le backend (ex. le nom du service Docker), aucun hôte de stockage public ni tunnel dédié n'est requis.</span>
</div>

<div class="callout">
  <span class="callout-icon">🔗</span>
  <span><strong>Réécrire les anciens liens médias (une fois, après la mise à jour 1.6.0).</strong> Les images et fichiers insérés avant les liens stables contiennent une URL présignée qui expire au bout de 7 jours. Lancer d'abord <code>pnpm run rewrite:media-urls --base-url https://&lt;votre-wiki&gt; --dry-run</code> (rien n'est écrit, le rapport liste les remplacements), puis la même commande sans <code>--dry-run</code> : chaque URL devient <code>/api/media/&lt;id&gt;/raw</code> et chaque page modifiée reçoit une nouvelle version, l'historique restant intact. Dans le conteneur : <code>node dist/database/run-media-urls-rewrite.js --base-url https://&lt;votre-wiki&gt; [--dry-run]</code>. Le script est idempotent.</span>
</div>

**Sur le serveur, une seule fois (version complète) :**

\`\`\`bash
git clone <url-du-dépôt> /chemin/vers/nestwiki
cd /chemin/vers/nestwiki
cp .env.example .env               # MARIADB_*, MINIO_*, VITE_*
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
# éditer les 3 .env — en particulier backend/.env : DB_HOST=mariadb et
# MINIO_ENDPOINT=minio (les noms des services docker-compose, pas
# localhost comme en dev local)
docker compose up -d --build
\`\`\`

Les ports \`3000\` et \`8080\` sont publiés sur \`BIND_ADDRESS\` (\`127.0.0.1\` par défaut) : seul un reverse proxy ou un tunnel tournant sur le serveur les atteint. \`BIND_ADDRESS=0.0.0.0\` dans le \`.env\` racine pour les exposer sur toutes les interfaces. Les ports de MariaDB (\`3306\`) et du stockage (\`9000\`) suivent \`BACKING_BIND_ADDRESS\`, \`127.0.0.1\` par défaut lui aussi : ne le changer que si une autre machine doit les joindre directement. La console web du stockage (\`9001\`) est désactivée sauf avec \`RUSTFS_CONSOLE_ENABLE=true\`.

Le frontend envoie une Content-Security-Policy (scripts du site et de Cloudflare Turnstile uniquement). Pour afficher le wiki dans une iframe sur un autre site, lister les sites autorisés dans \`CSP_FRAME_ANCESTORS\` du \`.env\` racine, guillemets doubles compris : \`CSP_FRAME_ANCESTORS="'self' https://example.org"\` (\`'self'\` par défaut). Un proxy placé devant ne doit pas remplacer cet en-tête.

La limitation de débit et Turnstile identifient le visiteur par la dernière entrée de \`X-Forwarded-For\`, celle qu'ajoute le proxy devant le backend. Si un tunnel ou un autre reverse proxy est placé devant le nginx du frontend, mettre \`TRUST_PROXY_HOPS=2\` dans \`backend/.env\`, sinon tous les visiteurs partagent la même limite.

**Version allégée (mariadb/minio déjà existants) :**

\`\`\`bash
git clone <url-du-dépôt> /chemin/vers/nestwiki
cd /chemin/vers/nestwiki
cp .env.example .env               # BIND_ADDRESS, DATABASE_NETWORK, STORAGE_NETWORK
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
# backend/.env : DB_HOST/MINIO_ENDPOINT doivent pointer vers les noms de
# conteneur réels de vos mariadb/minio existants (pas
# localhost) ; DB_USERNAME/DB_PASSWORD/DB_DATABASE et MINIO_ACCESS_KEY/
# MINIO_SECRET_KEY/MINIO_BUCKET doivent correspondre à des identifiants
# déjà valides sur ces instances (ce fichier n'y crée rien pour vous)
docker compose -f docker-compose.external.yml up -d --build
\`\`\`

Si Minio n'existe pas encore et que vous voulez le lancer à part (sans compose), une seule fois sur le serveur :

\`\`\`bash
docker run -d --name minio --network mariadb-network --restart unless-stopped \\
  -e MINIO_ROOT_USER=<clé-accès> -e MINIO_ROOT_PASSWORD=<clé-secrète> \\
  -p 127.0.0.1:9000:9000 -v minio-data:/data \\
  minio/minio server /data
\`\`\`

<div class="callout">
  <span class="callout-icon">💡</span>
  <span>Ces trois fichiers <code>.env</code> ne sont <strong>jamais commités</strong> (<code>.gitignore</code>) : sur un premier <code>git clone</code> sans eux, <code>docker compose up</code> échoue (variables manquantes) — c'est attendu, pas un bug. Une fois créés à la main comme ci-dessus, tous les déploiements suivants (manuels ou automatiques via CI/CD) fonctionnent.</span>
</div>

## Aperçus de liens (Discord, Slack, X…)

Les robots d'aperçu de lien n'exécutent pas le JavaScript : servis par la SPA, ils verraient la même carte par défaut pour toutes les pages. \`frontend/nginx.conf\` les repère donc par leur \`User-Agent\` (\`Discordbot\`, \`Twitterbot\`, \`Slackbot\`, \`facebookexternalhit\`, \`LinkedInBot\`, \`WhatsApp\`, \`TelegramBot\`…) et, **uniquement sur \`/pages/*\`**, réécrit la requête en interne vers \`/api/meta/pages/*\` sur le backend. L'URL vue par le robot reste \`/pages/<chemin>\` (pas de redirection), les humains reçoivent toujours la SPA, et toutes les autres routes gardent la carte par défaut de \`index.html\`. Les réponses portent \`Vary: User-Agent\` pour qu'un cache intermédiaire ne serve pas la version robot à un humain (ou l'inverse).

Le backend construit les URLs absolues de la carte (\`og:url\`, boutons) à partir de \`FRONTEND_URL\` : en production, cette variable doit donc être l'URL publique réelle du wiki.

<div class="callout">
  <span class="callout-icon">💡</span>
  <span>Si le frontend est un jour servi autrement que par ce conteneur nginx (CDN, autre reverse proxy), cette règle est à reproduire sur le nouveau point d'entrée, sinon les aperçus retombent sur la carte par défaut. Pour vérifier : <code>curl -A "Discordbot/2.0" https://&lt;hôte&gt;/pages/documentation</code> doit renvoyer le HTML des balises meta, et la même commande sans <code>-A</code> la SPA. Discord garde les aperçus en cache : après un changement, ajoutez un paramètre à l'URL (ex. <code>?v=2</code>) pour forcer un nouvel aperçu.</span>
</div>

## CI/CD

- \`.github/workflows/ci.yml\` — lint, tests (backend + frontend) et build des deux images Docker, en parallèle, sur chaque PR et chaque push vers \`main\` ; l'image backend est démarrée contre une vraie base pour vérifier migrations et seeds. Sur \`main\`, les images testées sont poussées sur GHCR puis taguées \`latest\`. Voir la page [Notes de version](/pages/documentation/notes-de-version) pour le détail des jobs.
- \`.github/workflows/deploy.yml\` — se déclenche uniquement quand \`ci.yml\` vient de réussir pour un push sur \`main\` de ce dépôt (\`workflow_run\`, jamais pour une PR, même venue d'un fork) : se connecte en SSH au serveur via un tunnel Cloudflare en vérifiant sa clé d'hôte, avance le clone sur le commit testé, puis \`docker compose pull && up -d\` avec les images de cette version.

Le déploiement passe par un tunnel Cloudflare (\`cloudflared\`) plutôt que d'exposer SSH publiquement, et ce hostname est protégé par une application Cloudflare Access : le runner s'y authentifie avec un service token, faute de pouvoir faire la connexion dans un navigateur. À configurer une fois, côté [Cloudflare Zero Trust](https://one.dash.cloudflare.com/) :

1. **Tunnel** — créer un tunnel \`cloudflared\` sur le serveur, avec une route publique (Public Hostname) vers \`ssh://localhost:22\`.
2. **Access** — créer une application Access (type self-hosted) sur ce hostname, un service token (Access → Service Auth), et une règle de l'application en action **Service Auth** qui autorise ce token.
3. **Clé SSH** — générer une paire de clés dédiée au déploiement (\`ssh-keygen -t ed25519 -C "nestwiki-deploy"\`, sans passphrase) et ajouter la clé **publique** à \`~/.ssh/authorized_keys\` de l'utilisateur de déploiement sur le serveur.

Puis, secrets du dépôt GitHub (Settings → Secrets and variables → Actions) :

| Secret | Contenu |
| --- | --- |
| \`CF_ACCESS_CLIENT_ID\` | Client ID du service token Access (étape 2) |
| \`CF_ACCESS_CLIENT_SECRET\` | Client Secret du service token Access (étape 2) |
| \`DEPLOY_SSH_PRIVATE_KEY\` | Clé **privée** générée à l'étape 3 |
| \`DEPLOY_SSH_HOSTNAME\` | Hostname public du tunnel (étape 1) |
| \`DEPLOY_SSH_HOST_KEY\` | Clé d'hôte publique du serveur (contenu de \`/etc/ssh/ssh_host_ed25519_key.pub\`) |
| \`DEPLOY_SSH_USER\` | Utilisateur SSH sur le serveur |
| \`DEPLOY_PATH\` | Chemin absolu du clone git sur le serveur (ex. \`/opt/nestwiki\`) |

\`deploy.yml\` passe les deux secrets Access à \`cloudflared access ssh\` (le \`ProxyCommand\` SSH) par les variables \`TUNNEL_SERVICE_TOKEN_ID\`/\`TUNNEL_SERVICE_TOKEN_SECRET\` du job \`deploy\`. Sans application Access devant le hostname, ces deux secrets peuvent rester vides.

\`deploy.yml\` ne configure ni ne modifie la protection de branche \`main\` (statut check requis pour bloquer un merge sur test cassé) — c'est un réglage du dépôt GitHub (Settings → Branches), pas quelque chose qu'un fichier de workflow puisse exprimer.`,
          },
        ],
      },
      {
        slug: 'endpoints',
        title: 'Endpoints',
        tags: ['api'],
        content: `# Endpoints

La documentation ci-dessous est générée automatiquement à partir des routes réellement exposées par le backend (schéma OpenAPI de \`/api/docs-json\`).

<api-reference></api-reference>`,
      },
      {
        slug: 'apercus-de-liens',
        title: 'Aperçus de liens',
        tags: ['documentation'],
        content: `# Aperçus de liens

Quand vous collez le lien d'une page du wiki dans Discord, Slack, X, WhatsApp ou Telegram, la plateforme affiche un aperçu propre à cette page plutôt que la carte générique de NestWiki.

## Ce que montre l'aperçu

Sur **Discord**, une carte aux couleurs du wiki :

- le **titre** de la page ;
- son **fil d'Ariane** (ex. \`Documentation › Guide de démarrage › Installation\`), omis pour une page racine ;
- ses **tags** (8 au maximum, puis \`+N\`) ;
- ses **statistiques** : nombre de vues, de versions, de commentaires et de contributeurs ;
- la **date et l'auteur de la dernière modification** ;
- deux boutons : **Ouvrir la page** et **Modifier**.

Le bouton « Modifier » est affiché à tout le monde, mais il mène à l'éditeur, qui vérifie toujours les droits : un visiteur sans le droit \`page.edit\` sur la page ne pourra pas la modifier (connexion demandée s'il n'est pas connecté).

Les **autres plateformes** utilisent les balises Open Graph : titre de la page, une description du type \`Documentation › Installation · 2 tags · 1 240 vues\` (la partie tags disparaît quand la page n'en a aucun) et l'image habituelle de NestWiki.

## Pages privées

Seules les pages **publiques** ont un aperçu détaillé. Le lien d'une page privée (ou d'une page qui n'existe pas) affiche la carte générique de NestWiki : ni son titre, ni ses tags, ni ses statistiques ne sont divulgués, même si la personne qui colle le lien y a accès. De même, le fil d'Ariane d'une page publique n'affiche jamais ses pages parentes privées.

## Fonctionnement

Les robots des plateformes n'exécutent pas le JavaScript de l'application. Le serveur web du frontend les reconnaît donc à leur \`User-Agent\` et, sur les adresses \`/pages/...\` uniquement, leur sert à la place un petit document HTML généré par le backend (\`GET /api/meta/pages/<chemin>\`). Ce document contient les balises Open Graph et un composant Discord (\`<script id="discord:component-embed">\`) que seul Discord interprète. Les visiteurs humains, eux, reçoivent toujours l'application normale. La configuration côté serveur, la commande pour vérifier ce que reçoit un robot et l'astuce pour forcer un nouvel aperçu malgré le cache des plateformes sont décrites dans la page [Déploiement](/pages/documentation/guide-demarrage/deploiement), section « Aperçus de liens ».

Les statistiques de la carte viennent du même calcul que l'endpoint \`GET /api/pages/<id>/stats\`, et générer un aperçu ne compte pas comme une vue.

## Limites

- Les plateformes **gardent les aperçus en cache** : après une modification de la page, un lien déjà partagé peut montrer l'ancien aperçu.
- L'image de l'aperçu est la même pour toutes les pages.`,
      },
      {
        slug: 'mcp',
        title: 'Intégration MCP',
        tags: ['mcp'],
        content: `<style>
.callout {
  display: flex;
  gap: 0.75rem;
  border: 1px solid var(--border);
  border-left: 4px solid var(--destructive);
  border-radius: var(--radius);
  background: var(--card);
  padding: 0.9rem 1.1rem;
  margin: 1.1rem 0;
}
.callout-icon {
  font-size: 1.1rem;
  line-height: 1.4;
}
.callout strong {
  color: var(--destructive);
}
.scope-badge {
  display: inline-block;
  font-family: monospace;
  font-size: 0.8rem;
  font-weight: 600;
  background: var(--primary);
  color: var(--primary-foreground);
  border-radius: calc(var(--radius) * 0.6);
  padding: 0.1rem 0.5rem;
}
</style>

# Intégration MCP

NestWiki expose un serveur [MCP](https://modelcontextprotocol.io/) (Model Context Protocol) permettant à un assistant IA compatible (Claude Desktop, Claude Code, etc.) de piloter le wiki directement : créer et modifier des pages, gérer des tags, des utilisateurs, uploader des médias et lancer des recherches.

## 1. Créer une clé API

Seul un compte **admin** peut créer une clé, depuis [Administration → Clés API MCP](/admin/mcp/api-keys) ou via l'API :

\`\`\`bash
curl -X POST http://localhost:3000/api/admin/mcp/api-keys \\
  -H "Authorization: Bearer <votre-token-jwt-admin>" \\
  -H "Content-Type: application/json" \\
  -d '{ "name": "Claude Desktop", "scopes": ["pages:read", "pages:write"] }'
\`\`\`

<div class="callout">
  <span class="callout-icon">⚠️</span>
  <span>La clé en clair n'est affichée <strong>qu'une seule fois</strong>, à la création — copiez-la immédiatement, elle n'est plus jamais récupérable ensuite (seuls son nom, ses scopes et sa dernière utilisation restent visibles). Une clé peut être révoquée à tout moment depuis la même page.</span>
</div>

## 2. Scopes disponibles

Chaque clé porte un ou plusieurs scopes, qui déterminent les tools visibles et utilisables :

<table>
<thead><tr><th>Scope</th><th>Donne accès à</th></tr></thead>
<tbody>
<tr><td><span class="scope-badge">pages:read</span></td><td>Lire des pages, lister l'arborescence, rechercher</td></tr>
<tr><td><span class="scope-badge">pages:write</span></td><td>Créer, modifier, publier, supprimer des pages</td></tr>
<tr><td><span class="scope-badge">tags:read</span></td><td>Lister les tags</td></tr>
<tr><td><span class="scope-badge">tags:write</span></td><td>Créer des tags, (dé)taguer une page</td></tr>
<tr><td><span class="scope-badge">users:read</span></td><td>Lister les utilisateurs</td></tr>
<tr><td><span class="scope-badge">users:write</span></td><td>Créer un utilisateur, modifier son rôle</td></tr>
<tr><td><span class="scope-badge">media:read</span></td><td>Obtenir l'adresse permanente d'un média</td></tr>
<tr><td><span class="scope-badge">media:write</span></td><td>Uploader une image</td></tr>
<tr><td><span class="scope-badge">search:read</span></td><td>Rechercher (<code>pages:read</code> suffit aussi)</td></tr>
</tbody>
</table>

Un tool nécessitant un scope absent de la clé n'apparaît même pas dans \`tools/list\`.

## 3. Se connecter avec un client MCP

Le serveur écoute sur \`POST/GET/DELETE /api/mcp\` (transport HTTP streamable, avec gestion de session via l'en-tête \`Mcp-Session-Id\`) et attend la clé API en en-tête \`Authorization: Bearer <clé>\`.

**Avec Claude Code** (CLI \`claude mcp add\`) :

\`\`\`bash
claude mcp add --transport http nestwiki http://localhost:3000/api/mcp \\
  --header "Authorization: Bearer <votre-clé-api-mcp>"
\`\`\`

**Avec un autre client** supportant un serveur MCP distant en HTTP (Claude Desktop, etc.), via un fichier de configuration (adapter la syntaxe exacte au client utilisé) :

\`\`\`json
{
  "mcpServers": {
    "nestwiki": {
      "url": "http://localhost:3000/api/mcp",
      "headers": {
        "Authorization": "Bearer <votre-clé-api-mcp>"
      }
    }
  }
}
\`\`\`

Une fois connecté, le client peut lister les tools disponibles (\`tools/list\`) puis les appeler (\`tools/call\`) — seuls les tools couverts par les scopes de la clé apparaissent.

## 4. Tools disponibles

**Formatage** (aucun scope requis)

| Tool | Rôle |
| --- | --- |
| \`wiki_get_formatting_guide\` | Renvoyer le guide complet du formatage supporté dans les pages ([Marquages disponibles](/pages/documentation/marquages-disponibles)) |

Ce même guide est envoyé dans les instructions du serveur à la connexion : la plupart des clients le donnent directement à l'IA, qui sait alors quelle syntaxe utiliser (encadrés, Mermaid, LaTeX, liens internes, images…).

**Pages** (\`pages:read\`/\`pages:write\`)

| Tool | Rôle |
| --- | --- |
| \`wiki_create_page\` | Créer une page (slug, titre, contenu, page parente, visibilité) |
| \`wiki_update_page\` | Modifier titre/contenu (crée une nouvelle version) |
| \`wiki_get_page\` | Récupérer une page par son chemin complet (ex. \`docs/guide\`) |
| \`wiki_get_backlinks\` | Lister les pages qui contiennent un lien vers une page (par id ou chemin complet) |
| \`wiki_list_pages\` | Lister l'arbre entier, ou les enfants directs d'une page |
| \`wiki_delete_page\` | Déplacer une page dans la corbeille (\`cascade\` obligatoire si elle a des enfants) |
| \`wiki_list_trash\` | Lister les pages de la corbeille que la clé peut restaurer |
| \`wiki_restore_page\` | Restaurer une page de la corbeille, avec les sous-pages supprimées en même temps |
| \`wiki_set_page_visibility\` | Changer la visibilité d'une page (public/private), en cascade sur les enfants |

**Tags** (\`tags:read\`/\`tags:write\`)

| Tool | Rôle |
| --- | --- |
| \`wiki_create_tag\` | Créer un tag |
| \`wiki_list_tags\` | Lister tous les tags |
| \`wiki_tag_page\` | Associer un tag existant à une page |
| \`wiki_untag_page\` | Retirer un tag d'une page |

**Utilisateurs** (\`users:read\`/\`users:write\`)

| Tool | Rôle |
| --- | --- |
| \`wiki_create_user\` | Créer un compte (mot de passe temporaire généré, jamais renvoyé) |
| \`wiki_list_users\` | Lister les utilisateurs (paginé) |
| \`wiki_update_user_role\` | Modifier le rôle d'un utilisateur |

**Médias** (\`media:read\`/\`media:write\`)

| Tool | Rôle |
| --- | --- |
| \`wiki_upload_image\` | Uploader une image (transmise en base64) sur une page ; renvoie \`embedUrl\`, l'adresse permanente à écrire dans le contenu |
| \`wiki_get_media_url\` | Obtenir l'adresse d'un média existant : \`embedUrl\` et \`url\`, la même adresse permanente (pour une page privée, elle demande une session) |

**Recherche** (\`search:read\` ou \`pages:read\`)

| Tool | Rôle |
| --- | --- |
| \`wiki_search\` | Rechercher des pages existantes par mot-clé |

## 5. Journal d'audit

Chaque appel de tool (succès ou échec) est tracé — clé utilisée, tool, entrée/sortie (tronquées), statut, message d'erreur. Consultable, filtrable par clé API, depuis [Administration → Journal d'activité MCP](/admin/mcp/audit-log).`,
      },
      {
        slug: 'gestion-utilisateurs-groupes-acces',
        title: 'Gérer les utilisateurs, groupes et accès',
        tags: ['documentation', 'guide'],
        content: `<style>
.callout {
  display: flex;
  gap: 0.75rem;
  border: 1px solid var(--border);
  border-left: 4px solid var(--primary);
  border-radius: var(--radius);
  background: var(--card);
  padding: 0.9rem 1.1rem;
  margin: 1.1rem 0;
}
.callout-icon {
  font-size: 1.1rem;
  line-height: 1.4;
}
</style>

# Gérer les utilisateurs, groupes et accès

NestWiki n'a que deux rôles globaux : **admin** (accès à tout, sans exception) et **membre**. Tout le reste — qui peut créer des tags, uploader des médias, modérer les commentaires, gérer les autres utilisateurs, ou lire/éditer telle page précise — est accordé au cas par cas, directement à un utilisateur ou à un groupe.

<div class="callout">
  <span class="callout-icon">💡</span>
  <span>Un utilisateur cumule toujours <strong>ses droits propres</strong> et <strong>ceux de tous les groupes dont il est membre</strong>. Retirer un droit accordé par un groupe ne se fait qu'en quittant le groupe ou en modifiant les droits du groupe lui-même.</span>
</div>

## 1. Permissions globales et permissions par page

Deux familles de droits existent :

- **Permissions globales** — valables sur tout le wiki, indépendamment d'une page précise : \`user.manage\` (gérer les comptes, groupes et leurs accès), \`page.create_root\` (créer une page à la racine), \`tag.create\`/\`tag.delete\`, \`media.upload\`/\`media.delete\`, \`comment.moderate\` (supprimer définitivement le commentaire de quelqu'un d'autre, avec ses réponses).
- **Permissions par page** — accordées sur une page précise, avec une portée : *cette page uniquement* ou *cette page et toutes ses sous-pages* (avec possibilité d'exclure certaines sous-pages de la couverture). Actions possibles : lire, modifier, créer des sous-pages, supprimer, déplacer, gérer la visibilité, gérer les tags, restaurer une version, et gérer les permissions de la page elle-même.

## 2. Les groupes (\`/admin/groups\`)

Un groupe regroupe des utilisateurs pour leur accorder des droits en une fois (ex. « Éditeurs », « Modérateurs »). Réservé aux admins ou à quiconque détient \`user.manage\`.

Depuis la fiche d'un groupe : onglet **Membres** (ajouter/retirer des utilisateurs), **Permissions globales** (cases à cocher), **Accès aux pages** (arborescence du wiki avec cases à cocher à trois états — cocher une page accorde l'accès à toute sa sous-arborescence, décocher une sous-page l'exclut sans toucher au reste).

## 3. Les utilisateurs (\`/admin/users\`)

Depuis la fiche d'un utilisateur, en plus des infos de base (nom, e-mail, rôle, activation, réinitialisation de mot de passe) : onglet **Groupes** (quels groupes il rejoint), **Permissions globales** (droits directs — ceux hérités d'un groupe apparaissent cochés et grisés avec le nom du groupe), **Accès aux pages** (mêmes règles directes que pour un groupe, avec les pages déjà couvertes par un groupe signalées par un badge), et **Permissions effectives** : la vue en lecture seule de tout ce que l'utilisateur peut faire, avec l'origine de chaque droit (direct, ou via tel groupe).

## 4. Depuis une page : le panneau « Accès »

Pas besoin d'accès admin pour partager une page précise : quiconque détient \`page.manage_permissions\` sur une page voit un bouton **Accès** dans sa vue, qui ouvre un panneau listant qui peut faire quoi sur cette page.

- Les règles **directes** (créées depuis cette page) sont éditables et supprimables ici.
- Les règles **héritées** d'une page ancêtre ou d'une portée « tout le wiki » sont affichées en lecture seule, avec un lien vers la page d'origine — elles ne se modifient que depuis là où elles ont été créées.
- Ajouter un accès se fait en une recherche (utilisateur ou groupe), un choix de portée (cette page seule, ou cette page et ses sous-pages) et une sélection d'actions — limitée à ce que vous détenez vous-même sur cette page, pour éviter toute escalade.

## 5. Supprimer et restaurer une page : la corbeille

Quiconque détient \`page.delete\` sur une page voit un bouton **Supprimer** dans sa vue. Une page qui a des sous-pages les emporte avec elle, après confirmation (il faut alors aussi pouvoir supprimer chacune d'elles).

Une page supprimée n'est pas effacée : elle part dans la **corbeille** (menu utilisateur → Corbeille), qui liste les pages que vous avez le droit de supprimer, avec leur ancien chemin, qui les a supprimées et quand.

- **Restaurer** remet la page à sa place, avec les sous-pages supprimées en même temps qu'elle. Si sa page parente est elle-même dans la corbeille, restaurez d'abord la parente. Si une autre page a pris son adresse entre-temps, renommez ou déplacez celle-ci avant de restaurer.
- **Supprimer définitivement** est réservé aux admins : la page, son historique et ses commentaires sont effacés, ainsi que les médias téléversés sur elle. Un média qu'une autre page affiche encore est conservé et rattaché à cette page.
- L'adresse d'une page en corbeille est libre : on peut créer une nouvelle page au même endroit.
- Une image utilisée par une page de la corbeille ne peut pas être supprimée de la médiathèque, pour que la restauration ne casse pas la page.

## 6. La règle anti-escalade

Quelle que soit l'interface utilisée, une règle simple s'applique partout : **vous ne pouvez jamais accorder à quelqu'un d'autre plus de droits que vous n'en avez vous-même** — ni en lui donnant un accès direct, ni en l'ajoutant à un groupe qui en détient davantage que vous. Toute tentative renvoie une erreur plutôt que de silencieusement échouer ou de réduire la demande.

La même règle protège les comptes et les sous-pages :

- avec \`user.manage\` sans être admin, vous ne pouvez réinitialiser le mot de passe, changer l'e-mail, réactiver ou supprimer un compte que si vous détenez tous ses droits (directs et hérités de ses groupes) ; ses commentaires sur des pages que vous ne pouvez pas lire apparaissent masqués ;
- déplacer une page ou changer sa visibilité demande ce droit sur chacune de ses sous-pages, comme la suppression ;
- une nouvelle page prend la visibilité de sa page parente si vous n'en choisissez pas ; la rendre publique sous une page privée demande de pouvoir gérer la visibilité de cette page parente.

Toutes ces actions sont tracées dans le [journal d'audit](/admin/audit-log).`,
      },
      {
        slug: 'marquages-disponibles',
        title: 'Marquages disponibles',
        tags: ['guide', 'documentation'],
        content: `<style>
.markup-example {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  margin: 1rem 0 1.5rem;
  background: var(--border);
}
.markup-example > div {
  background: var(--background);
  padding: 1rem;
  min-width: 0;
}
.markup-example .markup-label {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted-foreground);
  margin-bottom: 0.5rem;
  font-weight: 700;
}
.markup-example pre {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 0.8rem;
}
@media (max-width: 640px) {
  .markup-example {
    grid-template-columns: 1fr;
  }
}
.mode-badge {
  display: inline-block;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  border-radius: 999px;
  padding: 0.15rem 0.65rem;
  margin-left: 0.4rem;
  vertical-align: middle;
}
.mode-badge.pages-only {
  background: var(--primary);
  color: var(--primary-foreground);
}
.deny-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0.75rem 0;
}
.deny-list code {
  background: var(--destructive);
  color: white;
  padding: 0.15rem 0.5rem;
  border-radius: calc(var(--radius) * 0.6);
  font-size: 0.8rem;
}
</style>

# Marquages disponibles

Le contenu d'une page est écrit en Markdown. Les pages (mais pas les commentaires — voir l'encart ci-dessous) supportent en plus du HTML et du CSS arbitraires, et des formules mathématiques en LaTeX. <span class="mode-badge pages-only">Pages uniquement</span>

> [!NOTE]
> Les fonctionnalités marquées <span class="mode-badge pages-only">Pages uniquement</span> sur cette page (HTML/CSS libre, LaTeX) ne s'appliquent qu'au **contenu des pages**, réservé aux comptes editor/admin. Les **commentaires** restent en Markdown restreint pour tous les utilisateurs authentifiés.

## Markdown de base

La syntaxe [CommonMark](https://commonmark.org/) + [GFM](https://github.github.com/gfm/) habituelle fonctionne partout (pages et commentaires) : titres, listes, tableaux, blocs de code, liens, images, citations, texte barré, cases à cocher.

<div class="markup-example">
<div>
<div class="markup-label">Markdown</div>
<pre>#### Titre
- **gras**, *italique*, ~~barré~~
- [lien](https://exemple.fr)
- \`code en ligne\`
| A | B |
|---|---|
| 1 | 2 |</pre>
</div>
<div>
<div class="markup-label">Rendu</div>

#### Titre

- **gras**, *italique*, ~~barré~~
- [lien](https://exemple.fr)
- \`code en ligne\`

| A | B |
|---|---|
| 1 | 2 |

</div>
</div>

## Liens entre pages

<span class="mode-badge pages-only">Pages uniquement</span>

Pour pointer vers une autre page du wiki, écrivez son chemin complet depuis la racine : \`[Installation](/pages/documentation/guide-demarrage/installation)\`, éventuellement suivi d'une ancre (\`/pages/documentation#endpoints\`). L'adresse complète de l'instance (\`https://<instance>/pages/...\`) fonctionne aussi. Ces liens alimentent la section « Pages qui pointent ici » de la page visée.

Un lien vers une page introuvable (jamais créée, déplacée ou mise à la corbeille) est **souligné en pointillés rouges**, avec l'infobulle « Page introuvable » ; il reste cliquable. Voir [Rétroliens et liens cassés](/pages/documentation/retroliens-liens-casses) pour le détail.

## Fichiers PDF

Un lien vers un fichier \`.pdf\` est affiché comme un lecteur PDF intégré : \`[rapport.pdf](https://exemple.fr/rapport.pdf)\`. Il en va de même pour un fichier du wiki (\`/api/media/<id>/raw\`) dont le texte du lien se termine par \`.pdf\`. Un PDF envoyé depuis l'éditeur ou choisi dans la médiathèque porte déjà son nom dans l'adresse : le lecteur reste affiché même si vous changez le texte du lien.

## Ancres et sommaire

<span class="mode-badge pages-only">Pages uniquement</span>

Chaque titre d'une page reçoit une ancre dérivée de son texte : \`## Guide de démarrage\` devient \`#guide-de-démarrage\` (minuscules, espaces remplacés par des tirets, ponctuation retirée ; un titre en double reçoit \`-1\`, \`-2\`…). Survolez un titre et cliquez sur l'icône de lien qui apparaît pour obtenir l'adresse de la section, à partager ou à utiliser dans un lien : \`[voir l'installation](#installation)\`. Un \`id\` écrit à la main dans un titre HTML (\`<h2 id="mon-ancre">\`) est conservé.

Dès qu'une page compte au moins deux titres de niveau 1 à 3, un **sommaire** « Sur cette page » est généré automatiquement, présenté en arborescence : dans une colonne à droite sur grand écran, avec la section en cours de lecture mise en évidence, ou dans un bloc repliable au-dessus du contenu sur les écrans plus petits.

## Encadrés

Une citation qui commence par \`[!NOTE]\`, \`[!TIP]\`, \`[!IMPORTANT]\`, \`[!WARNING]\` ou \`[!CAUTION]\` devient un encadré coloré (même syntaxe que GitHub). Le texte écrit après le marqueur, sur la même ligne, remplace le titre par défaut. Fonctionne aussi dans les commentaires.

<div class="markup-example">
<div>
<div class="markup-label">Markdown</div>
<pre>&gt; [!TIP]
&gt; Utilisez la recherche pour retrouver une page.

&gt; [!WARNING] Migration requise
&gt; Lancez la migration avant de redémarrer.</pre>
</div>
<div>
<div class="markup-label">Rendu</div>

> [!TIP]
> Utilisez la recherche pour retrouver une page.

> [!WARNING] Migration requise
> Lancez la migration avant de redémarrer.

</div>
</div>

Les cinq types disponibles :

> [!NOTE]
> Information utile, même en survolant la page.

> [!TIP]
> Conseil pour faire mieux ou plus vite.

> [!IMPORTANT]
> Information indispensable pour réussir.

> [!WARNING]
> Point qui demande une attention immédiate.

> [!CAUTION]
> Risque ou conséquence négative d'une action.

## HTML et balises custom

<span class="mode-badge pages-only">Pages uniquement</span>

N'importe quelle balise HTML peut être écrite directement dans le contenu, y compris des balises custom inconnues (ex. pour styliser un composant maison). Seules ces balises sont retirées, ainsi que tout attribut \`on*\` (\`onclick\`, etc.) et tout attribut dont la valeur est une URL \`javascript:\` :

<div class="deny-list">
<code>&lt;script&gt;</code>
<code>&lt;iframe&gt;</code>
<code>&lt;frame&gt;</code>
<code>&lt;object&gt;</code>
<code>&lt;embed&gt;</code>
<code>&lt;applet&gt;</code>
<code>&lt;form&gt;</code>
<code>&lt;base&gt;</code>
<code>&lt;link&gt;</code>
<code>&lt;meta&gt;</code>
<code>&lt;set&gt;</code>
<code>&lt;animate&gt;</code>
<code>&lt;animateMotion&gt;</code>
<code>&lt;animateTransform&gt;</code>
<code>&lt;discard&gt;</code>
</div>

Les dessins SVG restent possibles, mais sans animation SVG (\`<set>\`, \`<animate>\`…) : utiliser des animations CSS dans un bloc \`<style>\` à la place.

<div class="markup-example">
<div>
<div class="markup-label">Markdown</div>
<pre>&lt;mon-badge&gt;Nouveau&lt;/mon-badge&gt;
&lt;div style="color: var(--primary); font-weight: 700"&gt;
  Du HTML avec un style inline.
&lt;/div&gt;</pre>
</div>
<div>
<div class="markup-label">Rendu</div>

<mon-badge>Nouveau</mon-badge>

<div style="color: var(--primary); font-weight: 700">
  Du HTML avec un style inline.
</div>

</div>
</div>

## CSS scopé à la page

<span class="mode-badge pages-only">Pages uniquement</span>

Un bloc \`<style>\` écrit dans le contenu s'applique — mais uniquement au contenu de **cette page**. Techniquement, le CSS est automatiquement enveloppé dans la règle native [\`@scope\`](https://developer.mozilla.org/fr/docs/Web/CSS/@scope), pour qu'un sélecteur générique comme \`p { color: red }\` ne puisse jamais affecter la sidebar, la barre du haut, ou une autre page. Un bloc mal formé (accolade, parenthèse ou crochet non refermé, chaîne ou commentaire non terminé) est ignoré en entier.

<div class="markup-example">
<div>
<div class="markup-label">Markdown</div>
<pre>&lt;style&gt;
.exemple-carte {
  border: 2px solid var(--primary);
  border-radius: 999px;
  padding: 0.5rem 1rem;
  display: inline-block;
}
&lt;/style&gt;
&lt;div class="exemple-carte"&gt;Carte stylée&lt;/div&gt;</pre>
</div>
<div>
<div class="markup-label">Rendu</div>

<style>
.exemple-carte {
  border: 2px solid var(--primary);
  border-radius: 999px;
  padding: 0.5rem 1rem;
  display: inline-block;
}
</style>

<div class="exemple-carte">Carte stylée</div>

</div>
</div>

## Formules LaTeX

<span class="mode-badge pages-only">Pages uniquement</span>

Les formules mathématiques s'écrivent entre doubles dollars : \`$$formule$$\` — en ligne dans une phrase, ou seule sur son propre paragraphe pour un rendu centré en bloc. Rendu via [KaTeX](https://katex.org/).

> [!NOTE]
> Seul le double dollar \`$$...$$\` est reconnu — pas de simple dollar \`$...$\`, qui n'offre aucune protection fiable contre les faux positifs (un prix comme "5 $ ou 10 $" serait interprété comme une formule).

<div class="markup-example">
<div>
<div class="markup-label">Markdown</div>
<pre>Formule d'Euler : $$e^{i\\pi} + 1 = 0$$
$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$</pre>
</div>
<div>
<div class="markup-label">Rendu</div>

Formule d'Euler : $$e^{i\\pi} + 1 = 0$$

$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$

</div>
</div>

## Diagrammes Mermaid

<span class="mode-badge pages-only">Pages uniquement</span>

Un bloc de code dont le langage est \`mermaid\` est dessiné comme un diagramme : organigramme, séquence, classes, états, entité-relation, Gantt… Voir la [documentation Mermaid](https://mermaid.js.org/intro/) pour la syntaxe de chaque type. Le diagramme suit le thème clair ou sombre, et une syntaxe invalide affiche l'erreur avec le code source. Dans un commentaire, le bloc reste un simple bloc de code.

Pour rendre un nœud cliquable, ajouter \`click A href "https://exemple.fr"\` (ou un chemin comme \`/pages/documentation\` vers une page du wiki, ou une adresse \`mailto:\`) : le lien s'ouvre dans le même onglet, ou dans un nouvel onglet avec \`_blank\` après l'adresse. Les liens \`javascript:\` et les actions \`click … call\` sont ignorés : un diagramme ne peut pas exécuter de code.

<div class="markup-example">
<div>
<div class="markup-label">Markdown</div>
<pre>\`\`\`mermaid
flowchart LR
  A[Brouillon] --> B{Relu ?}
  B -- oui --> C[Publié]
  B -- non --> A
\`\`\`</pre>
</div>
<div>
<div class="markup-label">Rendu</div>

\`\`\`mermaid
flowchart LR
  A[Brouillon] --> B{Relu ?}
  B -- oui --> C[Publié]
  B -- non --> A
\`\`\`

</div>
</div>

## Récapitulatif

| Marquage | Pages | Commentaires |
| --- | --- | --- |
| Markdown / GFM | ✅ | ✅ |
| Encadrés (\`> [!NOTE]\`…) | ✅ | ✅ |
| Ancres sur les titres et sommaire | ✅ | ❌ |
| Liens internes signalés quand la page est introuvable | ✅ | ❌ |
| HTML arbitraire (sauf balises interdites) | ✅ | ❌ (HTML très restreint) |
| CSS (\`<style>\`, scopé) | ✅ | ❌ |
| LaTeX (\`$$...$$\`) | ✅ | ❌ |
| Diagrammes Mermaid | ✅ | ❌ |`,
      },
      {
        slug: 'retroliens-liens-casses',
        title: 'Rétroliens et liens cassés',
        tags: ['documentation', 'guide'],
        content: `# Rétroliens et liens cassés

NestWiki tient un index des liens entre pages. Il sert à afficher, sous chaque page, les pages qui pointent vers elle, et à repérer les liens vers des pages qui n'existent pas ou plus.

## Ce qui compte comme un lien interne

- Un lien Markdown (\`[texte](/pages/...)\`), une définition de référence (\`[ref]: /pages/...\`) ou un attribut HTML \`href\`/\`src\` dont l'adresse commence par \`/pages/\` ou par l'adresse complète de l'instance suivie de \`/pages/\`.
- L'ancre (\`#section\`), les paramètres (\`?x=1\`), la barre finale et la casse sont ignorés : \`/pages/Documentation/#endpoints\` compte comme un lien vers \`/pages/documentation\`.
- Ne comptent pas : les liens écrits dans un bloc de code ou du code en ligne, les liens externes, les médias et les liens vers une section de la même page (\`#ancre\`).

Seule la version actuelle d'une page est indexée : un lien retiré dans une nouvelle version disparaît de l'index.

## Pages qui pointent ici

Sous le contenu d'une page, avant les commentaires, la section « Pages qui pointent ici » liste les pages qui contiennent un lien vers elle, avec leur fil d'Ariane. Vous n'y voyez que les pages que vous avez le droit de lire, et une page mise à la corbeille n'y figure plus. La section est masquée quand aucune page ne pointe vers celle-ci.

La même liste est disponible par l'API (\`GET /api/pages/:id/backlinks\`, avec \`?subtree=true\` pour inclure les liens vers les sous-pages) et par l'outil MCP \`wiki_get_backlinks\`.

## Quand un lien est cassé

Un lien est cassé quand aucune page ne se trouve à son chemin : la page n'a jamais été créée, elle a été déplacée ailleurs dans l'arborescence sans mettre à jour ses liens, ou elle est dans la corbeille. Il redevient valide de lui-même dès qu'une page reprend ce chemin, par exemple quand la page est restaurée depuis la corbeille.

## Déplacer une page sans casser ses liens

Une page est adressée par son chemin complet : la déplacer change son adresse et celle de toutes ses sous-pages. Dans l'éditeur, sous « Page parente », NestWiki indique combien de pages contiennent des liens vers la page ou ses sous-pages (la page elle-même comprise si elle pointe vers ses sous-pages), avec la case « Mettre à jour ces liens au déplacement », cochée par défaut.

Case cochée, chaque page concernée reçoit, juste après le déplacement, une nouvelle version avec les chemins corrigés :

- l'ancre et les paramètres sont conservés, et une adresse complète de l'instance reste une adresse complète ;
- le code (blocs et code en ligne) n'est jamais modifié ;
- les liens entre pages du sous-arbre déplacé sont corrigés aussi ;
- une page qui contient plusieurs liens concernés ne reçoit qu'une seule nouvelle version, à votre nom, avec le résumé « Liens mis à jour après le déplacement de « titre » ». L'historique garde l'ancienne version, comme pour toute modification.

Les pages en corbeille sont corrigées aussi, pour que leurs liens restent valides si elles sont restaurées. Seules les pages que vous avez le droit de modifier sont corrigées. Les autres gardent leurs liens, désormais cassés : la notification qui suit le déplacement les compte, et elles apparaissent dans l'onglet « Liens cassés ». Aucune redirection n'est créée depuis l'ancien chemin.

Par l'API, \`PATCH /api/pages/:id/move\` accepte \`updateLinks: true\` (désactivé par défaut) et renvoie \`linksUpdated\`, \`pagesUpdated\` et \`pagesSkipped\`.

Un lien vers une page privée que vous n'avez pas le droit de lire est signalé de la même façon : NestWiki ne révèle pas qu'elle existe.

## Où voir les liens cassés

- **Dans la page** : le lien est souligné en pointillés rouges, avec l'infobulle « Page introuvable ». Il reste cliquable.
- **À l'enregistrement** : un avertissement liste les chemins introuvables. Il n'empêche pas l'enregistrement.
- **Administration → Liens cassés** (administrateurs) : tous les liens cassés du wiki, avec la page source (lien vers son éditeur) et le chemin visé. Aussi disponible par l'API : \`GET /api/admin/links/broken\`.`,
      },
      {
        slug: 'webhooks',
        title: 'Webhooks',
        tags: ['documentation', 'guide', 'api'],
        content: `# Webhooks

Un webhook prévient un autre service (Discord, Slack, n8n, un script maison…) quand quelque chose change dans le wiki : NestWiki envoie une requête \`POST\` signée à l'adresse de votre choix pour chaque événement coché.

Les webhooks se gèrent dans **Administration → Webhooks** (administrateurs uniquement), ou par l'API \`/api/admin/webhooks\`. Les adresses du réseau local (\`http://192.168.1.20:5678/…\`) sont acceptées.

## Créer un webhook

1. **Administration → Webhooks → Nouveau webhook**.
2. Donnez un nom et collez l'adresse. Une adresse \`discord.com/api/webhooks/…\` ou \`hooks.slack.com/…\` sélectionne d'elle-même le format Discord ou Slack ; sinon le format JSON est utilisé.
3. Cochez les événements à envoyer, ou « Tout cocher ».
4. Optionnel : limitez le webhook au sous-arbre d'une page. Seuls les événements de cette page et de ses sous-pages seront envoyés.
5. Optionnel : cochez « Inclure les pages privées ». Sans cette case, les événements des pages privées ne sont jamais envoyés.
6. Sur la fiche du webhook, cliquez sur « Envoyer un test » pour vérifier que le service répond.

> [!WARNING] Pages privées
> Avec « Inclure les pages privées », les titres et chemins des pages privées partent vers le service externe. Le contenu des pages et des commentaires, lui, n'est jamais envoyé, quel que soit le réglage.

## Événements

| Événement | Quand | Données (\`data\`) |
| --- | --- | --- |
| \`page.created\` | Une page est créée | \`page\` |
| \`page.updated\` | Une nouvelle version est enregistrée, y compris par une restauration de version ou une mise à jour des liens après un déplacement |\`page\`, \`versionId\`, \`changeSummary\` (ou \`null\`) |
| \`page.moved\` | Une page est déplacée sous une autre page parente | \`page\`, \`fromPath\`, \`toPath\` |
| \`page.deleted\` | Une page est mise à la corbeille | \`page\`, \`descendantCount\` (sous-pages emportées avec elle) |
| \`page.restored\` | Une page sort de la corbeille | \`page\` |
| \`page.published\` | Une page privée devient publique | \`page\` |
| \`comment.created\` | Un commentaire est ajouté | \`page\`, \`commentId\` |
| \`pages.imported\` | Un import de pages se termine | \`pageCount\` (pages créées et mises à jour), \`createdCount\`, \`updatedCount\`, \`page\` (page racine de l'import, si elle existe) |
| \`webhook.test\` | Bouton « Envoyer un test » | \`message\` |

\`page\` décrit la page concernée : \`id\`, \`title\`, \`path\` (chemin complet, ex. \`/documentation/webhooks\`) et \`url\` (adresse absolue de la page). Un événement sans page, comme un import à la racine, n'est envoyé qu'aux webhooks qui ne sont pas limités à un sous-arbre.

## Format JSON

Le corps est une enveloppe JSON :

\`\`\`json
{
  "id": "0b6c0f4e-2c1a-4b8e-9f3d-5a7e1c2d3b4a",
  "event": "page.updated",
  "occurredAt": "2026-10-22T08:30:00.000Z",
  "instance": { "url": "https://wiki.example.com", "version": "1.3.4" },
  "actor": { "id": "5f1e…", "displayName": "Alice" },
  "data": {
    "page": {
      "id": "9a2b…",
      "title": "Installation",
      "path": "/documentation/guide-demarrage/installation",
      "url": "https://wiki.example.com/pages/documentation/guide-demarrage/installation"
    },
    "versionId": "c3d4…",
    "changeSummary": "Ajout de la section Docker"
  }
}
\`\`\`

\`actor\` est l'utilisateur à l'origine de l'événement, ou \`null\` s'il est inconnu. \`instance.url\` vient de la variable \`FRONTEND_URL\` du serveur.

Chaque requête porte ces en-têtes :

| En-tête | Valeur |
| --- | --- |
| \`Content-Type\` | \`application/json\` |
| \`User-Agent\` | \`NestWiki/<version>\` |
| \`X-NestWiki-Event\` | le nom de l'événement |
| \`X-NestWiki-Delivery\` | l'identifiant de l'envoi (le même à chaque reprise) |
| \`X-NestWiki-Timestamp\` | l'heure de la tentative, en secondes Unix |
| \`X-NestWiki-Signature\` | \`sha256=<signature>\` |

## Formats Discord et Slack

- **Discord** : le corps est un message de webhook Discord, envoyé sous le nom « NestWiki », avec un embed : titre « Page modifiée : Installation » qui pointe vers la page, description (résumé de modification, ancien et nouveau chemin, nombre de sous-pages), couleur selon l'événement, auteur, adresse du wiki et heure.
- **Slack** : le corps est un message Slack (\`text\` et \`blocks\` en mrkdwn) avec le même titre cliquable, la même description et, en dessous, l'auteur et l'adresse du wiki.

Dans ces deux formats, l'enveloppe JSON n'est pas envoyée, mais les en-têtes et la signature restent les mêmes.

## Vérifier la signature

Chaque webhook a son secret (\`whsec_…\`), visible sur sa fiche. La signature est un HMAC-SHA256, en hexadécimal, de la chaîne \`<timestamp>.<corps>\` : la valeur de \`X-NestWiki-Timestamp\`, un point, puis le corps de la requête **tel qu'il a été reçu**, octet pour octet. Calculez-la sur le corps brut, avant tout décodage JSON.

Exemple avec Node.js et Express :

\`\`\`js
import express from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';

const SECRET = process.env.NESTWIKI_WEBHOOK_SECRET;
const MAX_AGE_SECONDS = 300;
const app = express();

app.post('/nestwiki', express.raw({ type: 'application/json' }), (req, res) => {
  const timestamp = req.get('X-NestWiki-Timestamp') ?? '';
  const signature = req.get('X-NestWiki-Signature') ?? '';
  const expected =
    'sha256=' +
    createHmac('sha256', SECRET)
      .update(timestamp + '.' + req.body.toString('utf8'))
      .digest('hex');

  const valid =
    signature.length === expected.length &&
    timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  const fresh = Math.abs(Date.now() / 1000 - Number(timestamp)) < MAX_AGE_SECONDS;
  if (!valid || !fresh) {
    return res.sendStatus(401);
  }

  const event = JSON.parse(req.body.toString('utf8'));
  console.log(event.event, event.data.page?.title);
  res.sendStatus(204);
});

app.listen(3001);
\`\`\`

Refuser un timestamp trop ancien empêche de rejouer une requête interceptée. Si le secret a fuité, régénérez-le depuis la fiche du webhook : l'ancien cesse immédiatement de fonctionner, pensez à reporter le nouveau dans le service qui reçoit les envois.

## Envois, reprises et désactivation automatique

- Les envois partent toujours en arrière-plan : ils ne ralentissent jamais l'enregistrement d'une page.
- Un envoi réussit quand le service répond par un code 2xx en moins de 10 secondes. Les redirections ne sont pas suivies : une réponse 3xx est un échec immédiat, sans reprise. Utilisez l'adresse finale (souvent en \`https://\`).
- En cas d'échec, NestWiki réessaie **après 1 min, 5 min, 30 min, 2 h puis 6 h**, soit 6 tentatives au plus. Les reprises survivent à un redémarrage du serveur.
- Pas de reprise sur une réponse 4xx (l'adresse ou la requête est refusée), sauf 408 et 429.
- Après **20 envois consécutifs en échec** (toutes reprises épuisées), le webhook est **désactivé automatiquement** : la liste l'affiche « Désactivé automatiquement » et les envois en attente sont abandonnés. Corrigez le problème puis réactivez-le en le modifiant : le compteur d'échecs repart de zéro. Un envoi réussi remet aussi le compteur à zéro.
- Le bouton « Envoyer un test » ne fait qu'une tentative, sans reprise, et ne compte pas dans les échecs.

## Journal des envois

La fiche d'un webhook liste ses envois, du plus récent au plus ancien, filtrables par statut (en attente, réussi, échec) : date, événement, code HTTP, durée, nombre de tentatives et prochaine tentative. Cliquez sur un envoi pour voir le contenu exact envoyé et la dernière erreur. « Renvoyer » crée un nouvel envoi au même contenu, tenté immédiatement puis repris en cas d'échec ; le renvoi d'un test ne fait, comme le test, qu'une tentative. Un webhook désactivé ne peut pas renvoyer d'envoi : réactivez-le d'abord. Les envois sont gardés 30 jours.

Les créations, modifications, suppressions et régénérations de secret sont inscrites au journal d'audit.

## Recette : Discord

1. Dans Discord, ouvrez **Paramètres du salon → Intégrations → Webhooks → Nouveau webhook**, puis **Copier l'URL du webhook**.
2. Dans NestWiki, **Administration → Webhooks → Nouveau webhook** : collez l'adresse, le format Discord est sélectionné tout seul.
3. Cochez par exemple \`page.created\`, \`page.updated\` et \`comment.created\`, puis cliquez sur « Envoyer un test » sur la fiche : un message « Test du webhook NestWiki » arrive dans le salon.

Slack fonctionne de la même façon avec l'adresse d'une application « Incoming Webhooks » (\`https://hooks.slack.com/services/…\`).

## Recette : n8n

1. Dans n8n, créez un workflow qui commence par un nœud **Webhook** : méthode \`POST\`, un chemin de votre choix (ex. \`nestwiki\`).
2. Copiez son adresse (« Test URL » pendant la mise au point, « Production URL » une fois le workflow activé) et créez dans NestWiki un webhook au format **JSON** avec cette adresse.
3. Cliquez sur « Envoyer un test » : n8n reçoit l'événement \`webhook.test\`.
4. Dans les nœuds suivants, l'enveloppe est disponible dans \`{{ $json.body }}\` : par exemple \`{{ $json.body.event }}\` pour le nom de l'événement et \`{{ $json.body.data.page.url }}\` pour l'adresse de la page. Un nœud **Switch** sur \`{{ $json.body.event }}\` permet de traiter chaque événement différemment.

Les en-têtes, dont la signature, sont dans \`{{ $json.headers }}\`. Pour vérifier la signature dans n8n, activez l'option « Raw Body » du nœud Webhook et appliquez la méthode décrite plus haut dans un nœud Code ou Crypto.`,
      },
      {
        slug: 'importer-obsidian-markdown',
        title: 'Importer depuis Obsidian ou Markdown',
        tags: ['documentation', 'guide'],
        content: `# Importer depuis Obsidian ou Markdown

L'assistant d'import crée d'un coup toute une arborescence de pages à partir d'un coffre Obsidian, d'un dossier de fichiers Markdown ou d'un export NestWiki. Il s'ouvre depuis le menu de votre avatar (**Importer**) ou depuis une page (**Importer ici**, à côté d'« Exporter ») : les pages importées sont alors créées sous cette page.

Il faut le droit de créer des sous-pages sur la page de destination, ou de créer des pages racines pour importer à la racine du wiki.

## Les étapes

1. **Fichier** : glissez une archive \`.zip\` ou un fichier \`.md\`, puis choisissez la destination.
2. **Aperçu** : NestWiki lit l'archive sans rien créer et affiche l'arbre des pages avec leur chemin final. Les pages qui existent déjà au même endroit sont signalées, et les avertissements sont regroupés : liens non résolus, fichiers ignorés, tags qui ne seront pas créés, médias, adresses renommées.
3. **Import** : choisissez les options puis lancez l'import. La barre indique l'envoi du fichier, puis la création des pages.
4. **Rapport** : nombre de pages créées, mises à jour et ignorées, médias et tags, avec un bouton pour ouvrir la page importée.

## Formats acceptés

- **Coffre Obsidian** : zippez le dossier du coffre. Le dossier \`.obsidian/\` et les fichiers cachés sont ignorés.
- **Dossier Markdown** : des fichiers \`.md\` organisés en dossiers, avec des liens relatifs entre eux (\`../autre.md\`, \`./image.png\`, avec ou sans extension).
- **Export NestWiki** : l'archive produite par « Exporter → Markdown avec les sous-pages (.zip) », ou un seul fichier \`.md\`.

## Arborescence, titres et adresses

- Chaque dossier devient une page parente. Son contenu vient de sa note de dossier si elle existe : \`Projet/Projet.md\`, \`Projet.md\` à côté du dossier \`Projet/\`, ou \`index.md\` / \`README.md\` dans le dossier. Sinon la page contient seulement son titre.
- Le titre vient du \`title\` du frontmatter, sinon du premier titre \`# \`, sinon du nom du fichier. Le frontmatter est retiré du contenu, et une note qui ne commence pas par \`# Titre\` le reçoit.
- L'adresse de chaque page est tirée du nom du fichier ou du dossier (\`Été à Paris.md\` → \`ete-a-paris\`). Un nom réservé (\`trash\`, \`tags\`…) ou un doublon au même niveau reçoit un suffixe \`-2\`, \`-3\`, listé dans les avertissements.

## Conversion Obsidian → NestWiki

| Obsidian | Dans NestWiki |
| --- | --- |
| \`[[Note]]\`, \`[[Note\\|texte]]\` | Lien vers le chemin complet de la page importée |
| \`[[Note#Titre]]\`, \`[[#Titre]]\` | Lien vers la section, ancre au format NestWiki |
| \`![[image.png]]\` | Image téléversée dans la médiathèque |
| \`![[image.png\\|300]]\` | \`<img width="300">\` (largeur conservée) |
| \`![[Note]]\` (inclusion) | Lien vers la page |
| \`![[document.pdf]]\` | Lien vers le fichier, affiché en lecteur PDF |
| Note de dossier | Contenu de la page parente |
| \`aliases\` du frontmatter | Noms de plus pour retrouver la note dans les liens |
| \`tags\` du frontmatter et \`#tag\` dans le texte | Tags de la page (hors code et titres) |
| \`==surligné==\` | \`<mark>surligné</mark>\` |
| \`%%commentaire%%\` | Retiré |
| \`> [!note]\` | Encadré, déjà compatible |

Un lien \`[[Note]]\` est résolu comme dans Obsidian : par le nom de fichier s'il est unique dans le coffre, sinon par la note la plus proche dans l'arborescence. Un lien vers un fichier absent de l'archive est laissé tel quel et listé dans « Liens non résolus ».

## Médias

Les images et fichiers utilisés par au moins une note (PNG, JPEG, GIF, WebP, PDF, texte, Word, Excel, ZIP, 20 Mo maximum chacun) sont téléversés dans la médiathèque, et leurs liens sont réécrits vers \`/api/media/<id>/raw\`. Les autres fichiers sont ignorés et listés. Sans le droit de téléverser des médias, aucun média n'est importé et le lien d'origine reste dans la page.

## Pages qui existent déjà

Quand une page existe déjà au même chemin, trois choix :

- **Garder la page existante** (par défaut) : elle n'est pas modifiée, et les sous-pages de l'archive sont importées sous elle.
- **Importer sous un autre nom** : la page importée reçoit un suffixe \`-2\`, et les liens de l'archive pointent vers ce nouveau chemin.
- **Ajouter une nouvelle version** : la page existante reçoit une version « Import » avec le contenu de l'archive. L'historique garde l'ancienne version. Une page que vous ne pouvez pas modifier est ignorée et signalée dans le rapport.

Les nouvelles pages sont privées par défaut ; l'option « Publiques » les rend lisibles par tout le monde. Les tags absents du wiki sont créés si vous cochez « Créer les tags manquants » (droit de créer des tags requis), sinon ils sont ignorés et signalés.

## Tout ou rien

L'import se fait en une seule fois : si une étape échoue, aucune page n'est créée et les fichiers déjà envoyés sont supprimés. Un import déclenche un seul webhook \`pages.imported\` et apparaît dans le journal d'activité.

## Limites

- Archive de 100 Mo maximum, 500 Mo une fois décompressée, 1 000 pages maximum.
- Une archive qui contient des chemins dangereux (\`..\`, chemin absolu) est refusée, et les liens symboliques sont ignorés.

## Aller-retour export → import

Exporter une page avec ses sous-pages puis importer l'archive redonne la même arborescence, les mêmes titres, tags et liens entre pages, avec les images. Réimporter la même archive au même endroit retrouve les pages déjà importées : gardez-les, ou ajoutez-leur une nouvelle version pour les mettre à jour.`,
      },
      {
        slug: 'notes-de-version',
        title: 'Notes de version',
        tags: ['changelog'],
        content: renderReleaseNotesPage(parseChangelog(loadChangelog())),
      },
    ],
  },
];

const dataSource = new DataSource({
  type: 'mysql',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  timezone: 'Z',
  synchronize: false,
  entities: [User, Page, PageVersion, Tag, PageTag],
});

async function resolveContentAuthorId(dataSource: DataSource): Promise<string> {
  const userRepository = dataSource.getRepository(User);
  const [oldest] = await userRepository.find({
    order: { createdAt: 'ASC' },
    take: 1,
  });
  if (!oldest) {
    throw new Error(
      'No user found in database — create an admin user before running the content seed.',
    );
  }
  return oldest.id;
}

async function seedTags(dataSource: DataSource): Promise<Map<string, string>> {
  const tagRepository = dataSource.getRepository(Tag);
  const tagIdByName = new Map<string, string>();

  for (const seed of TAG_SEED) {
    let tag = await tagRepository.findOneBy({ name: seed.name });
    if (!tag) {
      tag = await tagRepository.save(
        tagRepository.create({ name: seed.name, color: seed.color }),
      );
      console.log(`Created tag "${seed.name}".`);
    } else if (tag.color !== seed.color) {
      tag.color = seed.color;
      tag = await tagRepository.save(tag);
      console.log(`Updated color of tag "${seed.name}".`);
    }
    tagIdByName.set(seed.name, tag.id);
  }

  return tagIdByName;
}

async function seedPageTags(
  dataSource: DataSource,
  pageId: string,
  tagNames: string[],
  tagIdByName: Map<string, string>,
): Promise<void> {
  const pageTagRepository = dataSource.getRepository(PageTag);

  for (const tagName of tagNames) {
    const tagId = tagIdByName.get(tagName);
    if (!tagId) {
      continue;
    }

    const existing = await pageTagRepository.findOneBy({ pageId, tagId });
    if (!existing) {
      await pageTagRepository.save(pageTagRepository.create({ pageId, tagId }));
      console.log(`Tagged page "${pageId}" with "${tagName}".`);
    }
  }
}

async function seedPage(
  dataSource: DataSource,
  seed: PageSeed,
  parentId: string | null,
  authorId: string,
  tagIdByName: Map<string, string>,
): Promise<Page> {
  const pageRepository = dataSource.getRepository(Page);
  const versionRepository = dataSource.getRepository(PageVersion);

  let page = await pageRepository.findOneBy({
    slug: seed.slug,
    parentId: parentId === null ? IsNull() : parentId,
  });
  const content = seed.content ?? `# ${seed.title}`;

  if (!page) {
    page = await pageRepository.save(
      pageRepository.create({
        slug: seed.slug,
        title: seed.title,
        parentId,
        visibility: 'public',
        commentsEnabled: false,
        createdById: authorId,
      }),
    );

    const version = await versionRepository.save(
      versionRepository.create({
        pageId: page.id,
        title: seed.title,
        content,
        authorId,
      }),
    );

    page.currentVersionId = version.id;
    await pageRepository.save(page);
    console.log(`Created page "${seed.slug}".`);
  } else {
    const currentVersion = page.currentVersionId
      ? await versionRepository.findOneBy({ id: page.currentVersionId })
      : null;
    const contentChanged =
      currentVersion?.content !== content || page.title !== seed.title;
    const commentsSettingChanged = page.commentsEnabled !== false;

    if (commentsSettingChanged) {
      page.commentsEnabled = false;
    }

    if (contentChanged) {
      const version = await versionRepository.save(
        versionRepository.create({
          pageId: page.id,
          title: seed.title,
          content,
          authorId,
          changeSummary: 'Content seed update',
        }),
      );

      page.title = seed.title;
      page.currentVersionId = version.id;
    }

    if (contentChanged || commentsSettingChanged) {
      page = await pageRepository.save(page);
      console.log(
        contentChanged
          ? `Updated page "${seed.slug}".`
          : `Disabled comments on page "${seed.slug}".`,
      );
    } else {
      console.log(`Page "${seed.slug}" already up to date, skipping.`);
    }
  }

  if (seed.tags?.length) {
    await seedPageTags(dataSource, page.id, seed.tags, tagIdByName);
  }

  for (const child of seed.children ?? []) {
    await seedPage(dataSource, child, page.id, authorId, tagIdByName);
  }

  return page;
}

async function run(): Promise<void> {
  await dataSource.initialize();

  const authorId = await resolveContentAuthorId(dataSource);
  const tagIdByName = await seedTags(dataSource);
  for (const root of PAGE_TREE_SEED) {
    await seedPage(dataSource, root, null, authorId, tagIdByName);
  }

  await dataSource.destroy();
  console.log('Content seed complete.');
}

run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
