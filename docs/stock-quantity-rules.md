# DailyFlow — Règles de quantité du stock

## Règle métier

DailyFlow traite le stock physique comme un comptage d'articles entiers :

- Stock disponible et stock réservé : nombres entiers naturels ou zéro.
- Vente, achat, retour et transfert : nombres entiers positifs.
- Mouvement d'entrée : entier positif.
- Mouvement de sortie : entier négatif dans le journal.
- Seuil d'alerte : entier naturel ou zéro.
- Objectif lié à la quantité d'un produit : entier positif.

Les prix, montants, remises, taxes et pourcentages ne sont pas des quantités de stock et conservent leurs règles monétaires. Les lignes de devis et de factures peuvent aussi représenter des prestations (heures, journées, etc.) : leurs quantités restent donc flexibles et ne modifient jamais le stock physique.

## Comportement d'une vente

La finalisation d'une vente est atomique :
1. DailyFlow vérifie le stock disponible et les réservations.
2. La quantité vendue est retirée du stock.
3. Un mouvement de sortie est ajouté à l'historique.
4. Si une étape échoue, la vente n'est pas finalisée et le stock n'est pas partiellement modifié.

## Anciennes quantités décimales

Les anciennes valeurs décimales ne sont jamais arrondies automatiquement. Le module Stock affiche « À régulariser » et demande un comptage physique réel.

Le comptage physique :
- accepte un entier positif ou zéro ;
- refuse un comptage inférieur aux quantités déjà réservées ;
- conserve l'ancienne valeur et la différence dans l'historique ;
- remplace le stock théorique par le nombre réellement compté.

Les opérations sur un produit dont le stock est encore décimal sont bloquées avec un message demandant le comptage physique.

## Contrôles techniques

Les règles sont vérifiées à plusieurs niveaux :
- formulaires et actions serveur ;
- fonctions SQL d'ajout, de vente, de transfert et de comptage ;
- contraintes PostgreSQL sur les lignes de vente, retours, comptages physiques, mouvements, transferts, seuils et niveaux de stock.

Les contraintes correspondant aux données historiques encore décimales restent non validées tant que les comptages physiques et l'historique n'ont pas été régularisés. Elles s'appliquent néanmoins aux nouvelles écritures.

## État du déploiement

Les changements de base ont été appliqués à DailyFlow-Staging uniquement. La production n'a pas été modifiée. La branche d'intégration Phase 4 et sa Pull Request restent non fusionnées.
