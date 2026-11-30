# Dashboard du conseil de classe

Application locale pour projeter, en conseil de classe, un écran lisible par élève (à 3 m et plus) :
moyennes par pôle, comparaison avec la fin de 3e, mots-clés des appréciations (idées
regroupées, en vert ou rouge, marquées « 3e » si déjà relevées en 3e), synthèse des appréciations du
trimestre, assiduité du trimestre : absences, retards et passages à l'infirmerie (en rouge au-delà de 10 demi-journées d'absence, de 5 retards ou de 5 passages), moyenne hors options, sections et LVC.

Photos : bouton « Photos » (ou glisser-déposer), plusieurs fichiers à la fois nommés « NOM Prénom.jpg » ;
elles restent dans le navigateur. Une vue d'ensemble de la classe ouvre la présentation.

## Utilisation

1. Télécharger le dépôt (bouton **Code → Download ZIP**) et le décompresser.
2. Ouvrir `index.html` dans Chrome, Edge ou Firefox (double-clic). Aucune installation, aucun serveur, fonctionne hors ligne.
3. **Importer depuis Pronote** : le favori « 📋 Extraire Pronote », lancé sur « Bilan périodique de l'élève et de la classe »,
   récupère notes, appréciations, photos, absences, retards et infirmerie ; coller son résultat dans l'appli.
   Au T1 seulement, la fin de 3e (absente de Pronote) se lit dans le classeur « Suivi des élèves » (.xlsx), depuis la même fenêtre.
4. Dans le tableau : corriger une moyenne si besoin (case jaune = corrigée à la main ; un nouvel import ne l'écrase pas).
5. Cliquer sur un élève : rédiger la synthèse des appréciations (une ligne par point, la matière entre parenthèses),
   ajouter une photo ; l'aperçu se met à jour en direct.
6. **▶ Présenter** : plein écran, `←` `→` pour naviguer, `L` pour la liste des élèves, `Échap` pour revenir à l'admin.

### Mettre à jour depuis Pronote (juste avant le conseil)

Bouton **Coller depuis Pronote** : glisser une fois le favori « 📋 Extraire Pronote » dans la barre de favoris.
Ensuite, dans Pronote (Bilan périodique de l'élève et de la classe, classe et trimestre choisis), cliquer sur ce favori : il passe d'un élève
à l'autre en lecture seule, puis va chercher les photos (Trombinoscope) et l'assiduité (Récapitulatif des absences,
retards et passages à l'infirmerie), en environ 1 minute, et affiche un texte à copier. Le coller dans l'appli met à jour les
moyennes, les appréciations, les photos, les absences, retards et passages à l'infirmerie. Le classeur n'est plus
nécessaire que pour les données de 3e (à importer une fois). Si le favori est bloqué, le même script
peut être collé dans la console du navigateur (F12).

Les synthèses et corrections manuelles sont conservées. « Tout effacer » supprime toutes les données du navigateur.

## Confidentialité

- Les données (notes, appréciations, photos) sont stockées **uniquement dans le navigateur** de l'ordinateur
  (IndexedDB). Rien n'est envoyé sur Internet.
- **Sauvegarder (.json)** exporte tout dans un fichier, pour changer d'ordinateur ou garder une copie.
  Ce fichier contient des données d'élèves : ne pas le mettre dans le dépôt (le `.gitignore` l'exclut).
- Le dépôt ne contient que le code.

## Structure

| Fichier | Rôle |
|---|---|
| `js/config.js` | Pôles, correspondance des matières Pronote 2nde ↔ 3e, liste des mots-clés et synonymes (à adapter) |
| `js/import-xlsx.js` | Lecture du classeur d'extraction Pronote |
| `js/model.js` | Calculs : moyennes par pôle, moyennes de classe, profil |
| `js/present.js` | Rendu des écrans (1920×1080) |
| `js/pronote.js` | Extracteur à lancer dans Pronote + import du texte collé |
| `js/app.js` | Admin, stockage, présentation |
| `vendor/xlsx.core.min.js` | SheetJS 0.18.5 (Apache 2.0) pour lire les .xlsx |

Les moyennes sont non pondérées (l'extract ne contient pas les coefficients).

## À venir

- Photos des élèves depuis Pronote.
