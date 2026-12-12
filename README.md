# FF autonome

Ta copie de FF qui marche **sans Claude** : dans n'importe quel navigateur, sur ordi comme sur téléphone. Elle se met à jour toute seule deux fois par jour (7 h 20 et 15 h 20, heure de Bandung) grâce à GitHub, avec l'IA gratuite de Google (Gemini) pour la partie rédigée.

## Ce qui marche

| Partie | Comment |
|---|---|
| Toutes les pages (QG, espace 3D, mode jour, bourse, anglais, budget, carrière…) | Le fichier `index.html` |
| Tes données (objectifs, portefeuille, mots d'anglais, candidatures, bibliothèque…) | Importées depuis ta sauvegarde, gardées **dans ton navigateur** |
| Fil d'actu + « Pourquoi ça compte » | Flux RSS (France 24, Le Monde, RFI, franceinfo) + Gemini |
| Brief du matin rédigé (actus, point marchés, à suivre, notion du jour) | Gemini, une fois par jour |
| Foot & mercato | L'Équipe, RMC Sport, Foot Mercato |
| Cours de tes lignes et des indices, scénarios de bourse | Yahoo Finance (Stooq en secours) + Gemini |
| Version anglaise des actus et du brief, avec traduction au survol | Gemini |
| Spot de pari (onglet Foot) | Gemini avec la recherche Google, deux fois par jour |
| « Une question ? » et « Explique-moi le contexte » | Gemini, avec ta clé gardée dans ton navigateur |
| Agenda Google | Ton adresse iCal secrète, **chiffrée** avant d'être mise en ligne |
| Lecture à voix haute | La voix de ton navigateur |

Pas repris, volontairement : le tri des mails de banque (il faudrait donner ton Gmail à un robot) et Edunex (il faudrait stocker ton mot de passe ITB). Le budget et les tâches se remplissent à la main.

## Installation (une seule fois, 15 minutes)

1. **Sauvegarde** : dans FF sur claude.ai (sur ordi), **Activité → Exporter mon QG → Sauvegarde complète (.json)**. Ce fichier contient tes données perso : **ne le mets jamais sur GitHub.**
2. **Compte GitHub** gratuit sur github.com.
3. **Dépôt** : **New repository**, nom `ff`, **Public**, **Create repository**.
4. **Fichiers** : **uploading an existing file**, glisse **tout le contenu** du dossier `ff-autonome` (dossier `.github` compris ; sur Mac, Cmd + Maj + . affiche les dossiers cachés), puis **Commit changes**.
   - Si `.github` ne passe pas : **Add file → Create new file**, nom `.github/workflows/maj.yml`, colle le contenu de `maj.yml`, **Commit**.
5. **Clé Gemini** : sur **aistudio.google.com**, connecte-toi avec ton compte Google, **Get API key → Create API key**, copie-la.
6. **Clé de l'agenda** : invente une phrase secrète longue (par exemple 5 mots au hasard). Note-la : elle sert à chiffrer ton agenda.
7. **Adresse iCal de ton agenda** : sur **calendar.google.com** (sur ordi), roue dentée → **Paramètres** → clique ton agenda à gauche → **Intégrer l'agenda** → copie **« Adresse secrète au format iCal »**. Ne la partage avec personne.
8. **Secrets GitHub** : dans ton dépôt, **Settings → Secrets and variables → Actions → New repository secret**, trois fois :
   - `GEMINI_API_KEY` = ta clé Gemini (étape 5)
   - `FF_CLE` = ta phrase secrète (étape 6)
   - `GCAL_ICS` = ton adresse iCal secrète (étape 7)
9. **Autorisations** : **Settings → Actions → General → Workflow permissions** → **Read and write permissions** → **Save**.
10. **Site** : **Settings → Pages → Branch : main**, dossier **/ (root)** → **Save**. Ton adresse s'affiche après une minute : `https://<ton-pseudo>.github.io/ff/`.
11. **Première mise à jour** : onglet **Actions → Mise à jour de FF → Run workflow**. Compte 3 à 5 minutes (le robot fait des pauses pour rester dans l'offre gratuite de Gemini).
12. **Dans FF autonome** (ton adresse), **Activité → Exporter mon QG** :
    - **Importer une sauvegarde (.json)** → le fichier de l'étape 1 ;
    - **Réglages de FF autonome** → colle ta clé Gemini et ta phrase secrète d'agenda → **Enregistrer**.
13. **Ta photo** : en mode jour, clique le carré « + Ajoute ta photo ». Elle reste sur ton appareil.

Sur téléphone : ouvre ton adresse, « Ajouter à l'écran d'accueil », puis refais l'étape 12 (chaque navigateur garde ses propres données).

## Bon à savoir

- **Le dépôt est public.** On n'y met que du public (actus, cours, liste de tes actions dans `config/tickers.json`) et ton agenda **chiffré** : sans ta phrase secrète, il est illisible. Tes données perso ne vont jamais sur GitHub.
- **Gemini gratuit** : Google peut utiliser ce que tu lui envoies pour améliorer ses produits. Ici, ce ne sont que des actus publiques, et tes questions dans « Une question ? ». N'y mets rien de privé. Les limites de l'offre gratuite changent de temps en temps : si un jour la partie IA échoue (ligne rouge dans Actions avec « 429 » ou « quota »), le reste continue de marcher.
- **Changer de modèle Gemini** : si Google renomme ses modèles, modifie `config/ia.json` (`"modele"`) sur GitHub, et le champ « Modèle Gemini » dans les réglages de la page.
- **Couper le spot de pari** : `"spot_de_pari": false` dans `config/ia.json`.
- **Changer les sources** : `config/feeds.json` (flux RSS), `config/tickers.json` (tes actions, symboles Yahoo Finance), `config/indices.json` (indices).
- **Sauvegarde** de temps en temps avec « Sauvegarde complète », au cas où tu vides ton navigateur.
- **Une mise à jour échoue ?** Onglet Actions : la ligne rouge dit quel flux, quel cours ou quelle étape n'a pas répondu. Les autres parties continuent.
