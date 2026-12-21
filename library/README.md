# Bibliothèque de la communauté

Définitions partagées par les utilisateurs d'OPlanFeu, à ajouter à un dossier depuis l'appli (bouton « Bibliothèque de la communauté… » dans Modèles d'appareils, Baies et Consoles).

- `models/` : modèles d'appareils réseau et DMX (switch, node, merger, splitter, gradateur…) — ports Ethernet, PoE, SFP, sorties et entrées DMX, univers, U, puissance, administrable ;
- `racks/` : baies — hauteur en U, largeur et profondeur ;
- `consoles/` : consoles — modèle, paramètres, extensions, univers, ports Ethernet et DMX, protocoles ;
- `packs/` : lots envoyés par « Tout partager… » — `{ "oplanfeu": 1, "cat": "pack", "author": "…", "items": [ définitions ] }`.

Une définition déjà présente (même catégorie, même fabricant, même nom) est ignorée à la construction de l'index, avec un avertissement.

Un fichier JSON par définition, par exemple `models/netgear-gs108.json` :

```json
{
  "oplanfeu": 1,
  "cat": "model",
  "name": "GS108",
  "maker": "Netgear",
  "kind": "switch",
  "eth": 8,
  "power": 5
}
```

## Proposer une définition

Dans l'appli, le bouton ⇪ d'une ligne ouvre GitHub avec le fichier prêt : « Propose new file » puis « Create pull request » (un compte GitHub suffit, GitHub crée la copie du dépôt). Le mainteneur relit et accepte ; l'action « Bibliothèque » vérifie le fichier (`node tools/library-index.mjs --check`) et, une fois sur `main`, refait `index.json`, que l'appli lit.

Sans compte GitHub : « Envoyer à la bibliothèque » passe par le relais (`tools/library-relay/`), qui ouvre la pull request à la place de l'utilisateur. Son adresse est dans `relay.json`.
