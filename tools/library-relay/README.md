# Relais de la bibliothèque

Pour que n'importe qui puisse envoyer ses définitions (modèles d'appareils, baies, consoles) **sans compte GitHub** : l'appli les envoie à ce petit relais, qui les vérifie puis ouvre lui-même une pull request sur le dépôt avec ton jeton. Tu relis et tu acceptes comme d'habitude ; l'action « Bibliothèque » refait l'index.

Le relais ne fait que ça : il n'a accès qu'au dépôt, refuse ce qui n'est pas une définition valide (même vérification que l'index, `tools/library-schema.mjs`), limite les envois par adresse IP (10 par heure par défaut) et n'accepte que les demandes venant de l'appli (`ALLOW_ORIGIN`).

## 1. Le jeton GitHub

GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → *Generate new token* :

- *Repository access* : **Only select repositories** → `OPlanFeu` ;
- *Permissions* : **Contents : Read and write**, **Pull requests : Read and write** (rien d'autre) ;
- une date d'expiration (à renouveler).

## 2a. Sur Cloudflare Workers (gratuit)

Depuis ce dossier, avec un compte Cloudflare :

```sh
npx wrangler login
npx wrangler deploy                    # réglages dans wrangler.toml (dépôt, branche, origine permise, limite)
npx wrangler secret put GITHUB_TOKEN   # colle le jeton
```

`wrangler deploy` affiche l'adresse du relais, par exemple `https://oplanfeu-library-relay.<ton-compte>.workers.dev`.

## 2b. Ou sur ton serveur (Node 18 ou plus)

```sh
GITHUB_TOKEN=… REPO=mart1ver/OPlanFeu ALLOW_ORIGIN=https://mart1ver.github.io PORT=8787 node tools/library-relay/server.mjs
```

derrière ton proxy HTTPS (le relais doit être en `https://`), par exemple `https://ton-serveur/oplanfeu-relais/` → `http://localhost:8787/`. Pour le garder en route : un service systemd ou pm2.

## 3. Dire à l'appli où il est

Mets son adresse dans `library/relay.json` sur `main` :

```json
{ "url": "https://oplanfeu-library-relay.ton-compte.workers.dev" }
```

Dès que GitHub Pages a republié, les fenêtres de partage proposent **« Envoyer à la bibliothèque »** (sans compte) ; « Avec mon compte GitHub… » reste pour ceux qui en ont un. Avec une adresse vide, seul le passage par GitHub est proposé.

## Vérifier

`curl https://…/` répond `{"ok":true,"service":"oplanfeu-library-relay"}`.
