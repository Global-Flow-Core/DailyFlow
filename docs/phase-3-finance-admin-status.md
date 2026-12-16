# DailyFlow — Phase 3 : Finances et administration

Dernière mise à jour : 15 décembre 2026  
Branche : `integration/phase-3-finance-admin`

## État

**Phase 3 en cours — audit et consolidation.** La branche contenait déjà une première implémentation financière lors de son ouverture. Le travail continue à partir de ce code existant : aucune réécriture globale.

Un défaut a été corrigé pendant l'audit : la validation des dates personnalisées de la page Finances utilisait une expression régulière incorrectement échappée, ce qui rejetait les dates valides. La validation utilise maintenant le motif ISO correct. Les formulaires de factures et devis ont été étendus aux lignes multiples avec remises et taxes ; des vues A4 imprimables permettent l'enregistrement PDF depuis le navigateur.

Une migration de staging a été ajoutée et appliquée à `DailyFlow-Staging` : journal d'audit et RPC d'annulation des factures non réglées. Aucun changement de production, merge vers `main` ou déploiement manuel.

## Fonctionnalités déjà présentes dans le code

### Finances et trésorerie
- Vue financière avec encaissements des ventes, paiements de factures, autres revenus et dépenses.
- Solde net de trésorerie calculé à partir des flux réellement encaissés/enregistrés.
- Filtres par mois, trimestre, année, 12 derniers mois et période personnalisée.
- Sélection d'un établissement et comparaison consolidée lorsque le forfait l'autorise.
- Courbes de tendance basées sur les données réelles.
- Répartition des dépenses par catégorie et mouvements récents.
- Estimation indicative basée sur les trois derniers mois complets, explicitement présentée comme une estimation.

### Dépenses et autres revenus
- Enregistrement sécurisé par établissement, catégorie, description, montant, date, mode de paiement et référence.
- Historique des opérations et totaux affichés.
- Filtres serveur par dates, catégorie et mode de paiement sur les historiques de dépenses et revenus (jusqu'à 200 résultats filtrés).
- Les revenus hors ventes et hors règlements de factures restent séparés pour éviter les doubles comptages.

### Budgets
- Création de budgets par catégorie, établissement et période.
- Archivage contrôlé des budgets actifs, avec confirmation, conservation de l'historique et des dépenses réelles.
- Modification du plafond et de la note d'un budget actif, avec journal d'audit avant/après consultable.
- Réalisé calculé à partir des dépenses réelles correspondantes.
- Indicateurs d'utilisation, dépassements et détection des périodes qui se chevauchent.

### Factures
- Création et numérotation automatique par établissement.
- Lignes de facture stockées séparément.
- Paiements partiels et suivi du solde restant.
- Historique des règlements et statuts.
- Annulation des factures non réglées uniquement, après confirmation ; la base refuse l'annulation si un paiement a déjà été reçu.
- Journal d'audit des annulations avec acteur, horodatage et état avant/après, consultable avec `finance.read`.

### Devis
- Création et numérotation automatique.
- Suivi des statuts envoyé, accepté, refusé, annulé et converti.
- Conversion atomique d'un devis accepté en facture.

### Rapports
- Rapport financier filtrable par période et établissement.
- Encaissements, dépenses, mouvement net et tendances calculés à partir des données réelles.
- Comparaison multi-établissements conditionnée par les droits de l'utilisateur et les fonctionnalités du forfait.

## Sécurité et règles métier à préserver

- Toutes les lectures sont limitées à l'organisation et aux établissements accessibles.
- Les routes vérifient les permissions de lecture du module.
- Les opérations de création passent par des actions serveur et des RPC contrôlées.
- `finance.read` protège les montants et les données financières.
- `finance.manage` est requis pour créer les opérations financières.
- Les montants sont stockés en unités monétaires mineures entières avec le code devise.
- Les ventes, les paiements de factures et les autres revenus ne doivent jamais être additionnés deux fois.
- Les droits du propriétaire de l'entreprise restent complets ; les employés ne doivent pas voir les données financières sans permission explicite.

### Sécurisation du retour intégral des ventes — 16 décembre 2026
- Le point d'entrée `refund_completed_sale` est maintenant un wrapper public `SECURITY INVOKER` ; le traitement atomique est dans `private.refund_completed_sale_internal`.
- Les contrôles métier existants sont conservés : `sales.update`, `finances.read`, accès à l'établissement, remboursement unique, annulation des paiements encaissés et réintégration du stock.
- L'exécution anonyme est refusée ; le test Phase 2 vérifie les droits, le wrapper et le helper.
- Migration `20261216140000_private_sale_refund_helper.sql` appliquée à Staging uniquement.

### Comparaison financière avec la période précédente — 16 décembre 2026
- Le rapport refuse désormais d'afficher une comparaison ou une courbe partielle si une des requêtes de période échoue ; cela évite de présenter des graphiques incomplets comme s'ils étaient exhaustifs.
- La page Rapports calcule automatiquement une période précédente de durée identique, immédiatement antérieure à la période sélectionnée.
- Les encaissements, sorties et mouvement net affichent leur écart absolu par rapport à cette période précédente, pour le même établissement ou le même périmètre multi-établissements.
- Les deux périodes sont interrogées via la RPC sécurisée et les mêmes filtres d'accès ; aucune donnée fictive n'est ajoutée.

### Prise en compte des remboursements de ventes dans les rapports — 16 décembre 2026
- L'audit a détecté que les paiements des ventes remboursées étaient retirés des encaissements, mais que les remboursements correspondants n'étaient pas ajoutés aux sorties : le mouvement net pouvait donc être surestimé.
- La RPC de rapport inclut maintenant les remboursements positifs de `sale_returns`, datés selon le fuseau horaire de l'organisation, avec leurs nombres d'opérations. Les remboursements de factures restent séparés.
- La page Rapports additionne les deux types de remboursements aux sorties et dans la courbe de trésorerie, tout en les détaillant séparément.
- Migration `20261216130000_include_sale_refunds_in_finance_reports.sql` appliquée à Staging uniquement.

### Durcissement des RPC de devis — 16 décembre 2026
- `create_quote`, `update_quote_status` et `convert_quote_to_invoice` sont maintenant des wrappers publics `SECURITY INVOKER`.
- Les traitements avec privilèges sont déplacés dans `private.create_quote_internal`, `private.update_quote_status_internal` et `private.convert_quote_to_invoice_internal`, avec les contrôles d'identité, `finance.manage`, d'accès établissement et de validité du devis conservés.
- Les tests vérifient les trois wrappers, les trois helpers privés, les droits d'exécution et la protection contre l'acceptation d'un devis expiré.
- Migration `20261216120000_private_quote_helpers.sql` appliquée à Staging uniquement.

### Durcissement des RPC de facturation et de conversion — 16 décembre 2026
- `create_invoice` et `convert_quote_to_invoice` sont désormais des wrappers publics `SECURITY INVOKER`.
- Leurs traitements privilégiés sont dans `private.create_invoice_internal` et `private.convert_quote_to_invoice_internal`. Les contrôles existants d'identité, de permission `finance.manage`, d'accès établissement et de validation métier restent dans les helpers.
- Les accès anonymes aux helpers privés sont révoqués ; les utilisateurs authentifiés passent par les wrappers contrôlés.
- Migration `20261216110000_private_invoice_creation_helpers.sql` appliquée à Staging uniquement. Les tests de sécurité des factures et devis ont été adaptés.

### Durcissement de la RPC de rapports financiers — 16 décembre 2026
- La fonction publique `get_finance_report_summary` est maintenant un wrapper `SECURITY INVOKER` avec `search_path` vide.
- L'agrégation privilégiée a été déplacée dans `private.get_finance_report_summary_internal`, qui conserve les contrôles d'identité, `finance.read`, `sales.read`, les dates et les établissements accessibles.
- L'accès anonyme est révoqué ; l'exécution authentifiée est conservée pour l'application. Le schéma `private` n'est pas exposé par l'API Data.
- Migration `20261216100000_private_finance_report_helper.sql` appliquée à Staging uniquement. Le test de sécurité vérifie séparément le wrapper public et le helper privé.

### Calcul monétaire exact et conversion devis-factures — 16 décembre 2026

- Les montants saisis dans les actions financières sont désormais convertis en unités mineures par arithmétique entière (`BigInt`), sans multiplication flottante ni arrondi implicite.
- Les saisies sont refusées si elles dépassent la précision de la devise ou la plage entière sûre de JavaScript ; les remises à zéro restent autorisées.
- L'aperçu des lignes de factures/devis applique les mêmes règles d'arrondi par ligne que PostgreSQL : quantité au millième, montant brut arrondi, remise, puis taxe en points de base.
- La conversion d'un devis accepté en facture utilise maintenant la date locale de l'organisation pour l'expiration, la date d'émission et l'année de numérotation. Le fuseau invalide retombe sur `Africa/Abidjan`.
- Migration `20261216200000_quote_conversion_organization_timezone.sql` appliquée à Staging uniquement.
- Le test `phase3_invoice_reconciliation_scenarios.sql` vérifie les arrondis par ligne, les totaux des factures/devis, la conversion d'un devis valable jusqu'à la date locale courante, la date d'émission/d'échéance de la facture convertie et le refus d'une double conversion.
- Les tests unitaires de `parseMajorToMinor` couvrent les devises sans décimales, les devises à deux décimales, les précisions excessives, les formats invalides et les dépassements de plage.

## Travaux restant à terminer avant la recette finale

- [x] Éditeur multi-lignes pour les factures et devis (jusqu'à 100 lignes par document).
- [x] Remises et taxes par ligne, recalculées et validées côté serveur avec arrondis en unités monétaires mineures.
- [x] Vue imprimable A4 des factures, devis et avoirs, avec action « Imprimer / Enregistrer en PDF » du navigateur. Les impressions de factures intègrent les avoirs et remboursements associés. Le PDF est produit par la fonction d'impression du navigateur, pas par un moteur PDF serveur.
- [x] Annulation sécurisée des factures non réglées uniquement, avec confirmation utilisateur et journal d'audit (acteur, date, valeurs avant/après).
- [x] Émission d'avoirs partiels ou totaux sur les factures émises, avec numérotation dédiée et motif obligatoire ; la facture d'origine et ses règlements restent conservés.
- [x] Enregistrement des remboursements réellement effectués, rattachés à un avoir, avec mode, date et référence ; plafonds vérifiés en base selon les paiements nets et le montant crédité.
- [x] Recalcul du solde à encaisser et du statut après avoir/remboursement ; les paiements ultérieurs ne peuvent pas dépasser le nouveau solde.
- [x] Conservation de l'historique : une facture ayant un avoir ne peut plus être annulée ; la correction passe par un avoir.
- [x] Historique d'audit affichant les valeurs avant/après pour les annulations, avoirs et remboursements.
- [x] Archivage sécurisé des budgets actifs avec contrôle `finance.manage` et conservation de l'historique.
- [x] Modification encadrée du plafond et de la note, sans changer la catégorie ni la période, avec historique avant/après. Les budgets archivés ne sont pas modifiables.
- [x] Validation stricte des dates calendaires pour les dépenses et autres revenus (refus des dates impossibles, pas seulement du format ISO).
- [x] Filtres de période, catégorie et mode de paiement dans les historiques de dépenses et revenus.
- [x] Filtres de recherche par numéro, statuts et périodes dans les historiques de factures et devis.
- [x] Bloquer les remboursements antidatés avant les encaissements disponibles, et les remboursements antidatés avant un remboursement déjà enregistré.
- [x] Refuser les paiements datés avant l'émission de la facture.
- [x] Vérifier les cas de factures échues, paiements partiels et paiements excédentaires dans un scénario transactionnel avec `ROLLBACK`.
- [x] Indexer les clés étrangères des journaux d'audit financiers et des remboursements.
- [x] Tests de sécurité SQL des tables d'avoirs/remboursements, des privilèges directs, des RPC et de la configuration \`SECURITY DEFINER\` / \`search_path\` vide.
- [x] Refuser côté base l'acceptation d'un devis expiré, même par appel direct de la RPC ; conserver le refus et l'annulation possibles après expiration.
- [x] Renforcer les tests automatisés des calculs monétaires et conversions devis-facture : tests unitaires de conversion décimale exacte et scénarios SQL transactionnels de calculs par ligne, conversion de devis, dates, permissions et rapprochement.
- [x] Vérifier le rapprochement des encaissements et remboursements de factures sur deux établissements et le périmètre consolidé ; vérifier l'isolation des budgets et dépenses par établissement.
- [ ] Recette manuelle sur iPhone et ordinateur.

## Recette manuelle à effectuer après développement

- [ ] Créer plusieurs dépenses et revenus dans différents établissements et vérifier l'isolation.
- [ ] Vérifier les filtres de période, y compris une période personnalisée valide et une période invalide.
- [ ] Vérifier que les rapports ne comptent pas deux fois les ventes ou paiements de factures.
- [ ] Créer un budget, enregistrer des dépenses et vérifier le réalisé et les dépassements.
- [ ] Créer une facture avec plusieurs lignes, remises et taxes ; vérifier les arrondis.
- [ ] Enregistrer plusieurs paiements partiels et vérifier le solde.
- [ ] Vérifier qu'une facture non réglée peut être annulée avec confirmation et qu'une trace d'audit est visible.
- [ ] Vérifier qu'une facture partiellement payée ou payée ne peut pas être annulée.
- [ ] Imprimer une facture et un devis en PDF depuis iPhone et ordinateur, puis vérifier la mise en page A4.
- [ ] Créer un devis, changer son statut, le convertir et vérifier qu'une seule facture est créée.
- [ ] Vérifier les accès du propriétaire, d'un gestionnaire autorisé et d'un employé sans permission financière.
- [ ] Vérifier les URL directes, l'isolation entre entreprises et l'isolation entre établissements.
- [ ] Vérifier les devis expirés, les factures échues et les tentatives de paiement supérieur au solde.
- [ ] Refaire les parcours principaux sur iPhone et ordinateur.

## Environnements

- Code : `integration/phase-3-finance-admin`.
- Supabase de staging : `DailyFlow-Staging` (`katjcbyrkredpfytafue`).
- Les migrations `20261215210000_cancel_unpaid_invoices_with_audit.sql`, `20261215230000_archive_budgets_with_permission.sql` et `20261215240000_audit_budget_target_updates.sql` sont appliquées à DailyFlow-Staging uniquement ; elles ajoutent le journal d'audit des annulations de factures, l'archivage sécurisé des budgets et l'historique des modifications de plafonds.
- Variables Vercel `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` configurées uniquement pour la Preview de `integration/phase-3-finance-admin`, pointant vers DailyFlow-Staging.
- Variables de production et projet Supabase de production non modifiés.
- Aucun déploiement manuel Vercel, aucun merge vers `main`, aucun déploiement de production.

## Critère de clôture

La Phase 3 ne sera clôturée qu'après implémentation des éléments restants, réussite des contrôles automatisés et recette manuelle réussie par l'utilisateur sur la Preview. La présence des pages dans la navigation ne suffit pas à déclarer la phase terminée.


## Correctifs d'accès Produits / Stock / Calendrier — 15 décembre 2026

- Restauration du droit de lecture sur la colonne opérationnelle `products.low_stock_threshold`, utilisée par les pages Produits et Stock. Les colonnes financières sensibles restent protégées.
- Restauration du droit d'exécution de `private.is_active_org_member(uuid, uuid)` pour le rôle `authenticated`, nécessaire à l'évaluation des politiques RLS du calendrier. Le schéma `private` n'est pas exposé par l'API Data.
- Migration appliquée et vérifiée sur DailyFlow-Staging uniquement. Vérifications SQL : lecture du seuil de stock = autorisée ; exécution du helper RLS calendrier = autorisée ; lecture de `calendar_events` = autorisée.
- Production inchangée. Validation visuelle des pages encore à effectuer sur la Preview par l'utilisateur.


## Expiration des devis selon le fuseau horaire de l'entreprise — 16 décembre 2026

- L'audit a détecté une divergence possible entre la date UTC de PostgreSQL et la date métier locale utilisée par l'entreprise pour afficher l'expiration des devis.
- La page Devis calcule maintenant la date du jour dans le fuseau horaire de l'organisation, avec repli sur Africa/Abidjan si le fuseau configuré est invalide.
- La RPC interne `private.update_quote_status_internal` applique la même règle côté base, en validant le fuseau depuis `pg_timezone_names` et en comparant `valid_until` à la date locale. Le wrapper public `SECURITY INVOKER` reste inchangé.
- Migration `20261216190000_quote_expiry_organization_timezone.sql` appliquée à Staging uniquement.
- Le test `phase3_quote_security.sql` vérifie le garde-fou, l'usage de la date locale et l'absence de `current_date` dans cette décision. Test exécuté avec succès sur Staging.

## Rapprochement transactionnel des factures et budgets — 16 décembre 2026

- `supabase/tests/phase3_invoice_reconciliation_scenarios.sql` vérifie les factures échues, paiements partiels, refus de trop-perçu, paiements antérieurs à l'émission, avoirs remboursés en plusieurs versements, refus des remboursements antidatés/excessifs et impossibilité d'utiliser un encaissement futur pour financer un remboursement passé.
- Le même scénario rapproche les encaissements, remboursements et nombres d'opérations sur deux établissements et sur le périmètre consolidé.
- `supabase/tests/phase3_budget_reconciliation_scenarios.sql` vérifie les chevauchements de budgets, l'agrégation des dépenses réelles, l'isolation entre établissements, l'audit des modifications de plafond et la conservation des réalisés après archivage.
- Les deux scripts ont été exécutés avec succès sur Staging. Ils utilisent des transactions terminées par `ROLLBACK` ; aucun enregistrement QA n'est conservé.
- La page Finances inclut désormais les remboursements de ventes dans les sorties, le solde net, les tendances, les comparaisons et le nombre de mouvements. Les remboursements de ventes récents sont listés lorsque le rôle dispose du droit historique `finances.read`.
- Les historiques de remboursements de factures et de ventes utilisent des bornes temporelles UTC calculées à partir du fuseau de l'entreprise et une borne supérieure exclusive, afin de ne pas omettre les opérations du dernier jour.
- Les libellés de dates des périodes restent des dates calendaires fixes, sans décalage de jour selon le fuseau du serveur ; le calcul de la date courante utilise un repli sûr si le fuseau configuré est invalide.
- Les requêtes des mouvements récents échouent explicitement si une source ne peut pas être chargée, au lieu de présenter un historique partiel.

## Protection des devis expirés — 16 décembre 2026

- La RPC `update_quote_status` verrouille désormais le devis avant changement de statut et refuse explicitement le passage à `accepted` si `valid_until` est antérieur à la date courante.
- Le refus et l'annulation d'un devis envoyé restent possibles après expiration afin de permettre le nettoyage du suivi commercial.
- La page affiche aussi les devis déjà acceptés mais dont la date de validité est dépassée comme « Expiré » et masque l'action de conversion.
- L'action serveur présente un message explicite lorsqu'une acceptation est rejetée par la base.
- Migration `20261216000000_prevent_accepting_expired_quotes.sql` appliquée à DailyFlow-Staging uniquement.
- Le test SQL `phase3_quote_security.sql` confirme RLS, privilèges RPC, configuration `SECURITY DEFINER` / `search_path` vide et présence du garde-fou d'expiration.
- Aucun changement de production, aucun merge et aucun déploiement.


## Correctif des permissions du rapport financier — 16 décembre 2026

- L'audit a détecté une faute de frappe dans la RPC `get_finance_report_summary` : elle vérifiait `finances.read` au lieu du droit existant `finance.read`, ce qui bloquait l'accès même aux utilisateurs autorisés.
- Migration `20261216090000_fix_finance_report_permission_code.sql` appliquée à DailyFlow-Staging uniquement. Le contrôle conserve aussi `sales.read`, l'accès limité aux établissements autorisés, les dates bornées et les remboursements dans les sorties.
- Le test de sécurité du rapport vérifie maintenant explicitement le nom exact du droit et rejette l'ancien nom erroné.
- Production inchangée ; aucun merge ni déploiement.

## Avoirs et remboursements — 16 décembre 2026

- Migration \`20261216010000_invoice_credit_notes_and_refunds.sql\` appliquée à DailyFlow-Staging uniquement.
- Les avoirs disposent d'une numérotation dédiée par établissement et année (\`AVO-...\`), d'un motif, d'une date et d'un montant strictement positif.
- Un avoir ne peut pas dépasser le montant restant de la facture après les avoirs précédents.
- Un remboursement est toujours lié à un avoir et ne peut dépasser ni le solde remboursable de cet avoir, ni le trop-perçu réel après déduction des avoirs et remboursements antérieurs.
- Le registre initial des paiements reste intact ; les remboursements sont des sorties séparées. Le solde de facture est calculé à partir du total diminué des avoirs et du paiement net après remboursements.
- La RPC d'enregistrement des paiements a été mise à jour pour refuser les paiements au-delà du nouveau solde.
- Les rapports Finances et Rapports incluent les remboursements dans les sorties de trésorerie, les tendances, les comparaisons multi-établissements, les projections et les mouvements récents, sans les mélanger aux dépenses ordinaires. Migration `20261216070000_include_invoice_refunds_in_finance_reports.sql`.
- Les factures entièrement créditées prennent le statut \`credited\`. Les factures avec avoir ne peuvent plus être annulées ; migration \`20261216020000_prevent_cancelling_invoices_with_credit_notes.sql\`.
- L'interface Factures affiche les avoirs, remboursements, nouveaux soldes et formulaires de gestion réservés à \`finance.manage\`.
- Le test SQL \`phase3_invoice_security.sql\` passe sur staging. La validation visuelle et les scénarios fonctionnels avec données de test restent à faire.
- Production inchangée ; aucun merge ni déploiement.

- Migration corrective \`20261216060000_fix_invoice_payment_output_column_ambiguity.sql\` : qualification des colonnes dans le calcul des paiements pour éviter toute ambiguïté PL/pgSQL avec le nom de sortie \`invoice_id\`.
