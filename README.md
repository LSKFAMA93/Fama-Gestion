# Fama-Gestion

Application web de gestion du budget personnel. Elle rassemble les revenus, les dépenses, l'épargne, les projets et les emprunts d'un particulier. Elle n'est pas destinée à un usage commercial.

La devise affichée est le franc CFA BCEAO (XOF). Les anciennes données en euros sont converties une fois au premier chargement, au taux fixe de 1 EUR = 655,957 XOF.

## Fonctionnalités

- Tableau de bord mensuel : solde net suivi, revenus, dépenses, épargne, évolution sur six mois et répartition des dépenses par catégorie.
- Transactions : ajout, modification, suppression et filtres par mois, type, catégorie ou libellé.
- Projets : montant cible, épargne déjà constituée, versement mensuel, échéance, progression et estimation du nombre de versements restants.
- Emprunts personnels : créancier, motif, montant initial, capital restant dû, mensualité, prochaine échéance et date de fin prévue.
- Remboursements : chaque règlement réduit le capital restant dû et est enregistré comme dépense dans les transactions. La dernière échéance est plafonnée au montant restant.
- Thème clair ou sombre et mise en page adaptée aux mobiles.
- Persistance locale dans le navigateur, sans compte ni serveur.

## Démarrer

Prérequis : Node.js et npm.

```sh
npm install
npm run dev
```

Vérifier le projet avant diffusion :

```sh
npm run lint
npm run build
```

## Publication et installation sur téléphone Android

### Option 1 : Installer l'application native Android (fichier APK)

L'application est configurée avec **Capacitor** pour générer un fichier `.apk` installable directement sur n'importe quel smartphone Android :

1. **Via GitHub Actions (Automatique, sans rien installer sur votre PC)** :
   - À chaque `git push` sur `main` (ou manuellement dans l'onglet **Actions** → **Build Android APK** → **Run workflow**), GitHub compile automatiquement votre APK.
   - Rendez-vous sur la page GitHub du projet, cliquez sur l'onglet **Actions**, puis sur le dernier build terminé.
   - En bas de page dans **Artifacts**, téléchargez l'archive **Fama-Gestion-Android-APK** contenant le fichier `app-debug.apk`.
   - Transférez l'APK sur votre téléphone (ou téléchargez-le directement depuis le navigateur de votre téléphone).
   - Touchez le fichier `.apk` pour l'installer (si Android vous le demande, autorisez l'installation depuis cette source dans les paramètres de sécurité).

2. **Via Android Studio (en local)** :
   ```sh
   npm run build:android
   npm run cap:open
   ```
   Dans Android Studio : Menu **Build** → **Build Bundle(s) / APK(s)** → **Build APK(s)**.

---

### Option 2 : Installation web PWA directe (sans fichier APK)

Chaque push sur `main` lance également le workflow `.github/workflows/deploy.yml` qui publie le site sur GitHub Pages :

<https://lskfama93.github.io/Fama-Gestion/>

Ouvrez cette adresse sur votre téléphone :
- **Sur Android (Chrome)** : touchez les 3 points en haut à droite, puis sélectionnez **Installer l'application** ou **Ajouter à l'écran d'accueil**.
- **Sur iPhone / iPad (Safari)** : touchez l'icône **Partager**, puis **Sur l'écran d'accueil**.

## Stockage et confidentialité

Les transactions, projets et emprunts sont enregistrés dans `localStorage` sous la clé `fama-gestion-data-v2`. Ils restent sur le navigateur et l'appareil utilisés ; ils ne sont ni synchronisés ni sauvegardés sur un serveur. Effacer les données du site dans le navigateur les supprimera. Les anciennes données en euros (`fama-gestion-data-v1`) sont converties en XOF lors de leur migration et leur clé est ensuite supprimée. Les données d'exemple initiales sont fournies pour explorer l'interface et peuvent être supprimées.

## Structure

- `src/App.jsx` : interface, calculs, graphiques et interactions.
- `src/App.css` : présentation responsive et thèmes.
- `src/index.css` : règles globales.
- `src/main.jsx` : point d'entrée React.