# Contenu vivant — `content/live.json`

Ce fichier est lu par l'app à chaque ouverture, sans cache HTTP. Pour publier une saison, un événement ou des notes de version, il suffit de modifier ce fichier : le code de l'app ne change pas. L'app embarque une copie de secours, utilisée hors ligne.

## Schéma (version 1)

| Clé | Rôle |
|---|---|
| `schema` | Toujours `1`. Un autre numéro est ignoré, et la copie de secours reste utilisée. |
| `version` | Version publiée. Si elle est plus récente que la dernière vue par le joueur, le panneau « Nouveautés » s'ouvre une fois. |
| `flags` | Interrupteurs : `season`, `pass`, `events`, `oath`, `notes`. Passer un drapeau à `false` coupe la fonction sans déploiement. |
| `notes[]` | Notes de version `{v, date, title, items[]}`, de la plus récente à la plus ancienne. Les 4 premières s'affichent. |
| `seasons[]` | Saisons `{id, num, name, start, end, color, tagline, tierXp, titles, events[]}`. Les dates sont au format AAAA-MM-JJ, bornes incluses. |
| `seasons[].titles` | Titres exclusifs par palier, par exemple `{"10": "…", "20": "…", "30": "…"}`. |
| `seasons[].events[]` | Événements `{id, name, start, end, desc, bonus}`. `bonus` vaut `{xp: 10}` pour un bonus global, ou `{stat: "ang", xp: 20}` pour un seul attribut. |

Identifiants des attributs : `drt` (Droit ou Études), `ang` (Anglais ou Langues), `fin` (Finance ou Carrière), `for` (Physique), `cul` (Culture), `dis` (Discipline).

## Règles

- Ne jamais réutiliser l'`id` d'une saison : la progression du passe et le Serment y sont rattachés.
- Les saisons ne se chevauchent pas.
- Avant de publier, valider le JSON avec `python3 -c "import json;json.load(open('content/live.json'))"`.
