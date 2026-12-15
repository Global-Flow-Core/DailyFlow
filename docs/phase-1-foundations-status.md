# DailyFlow — Phase 1 : état des fondations

Dernière mise à jour : 15 décembre 2026  
Branche de travail : `integration/phase-1-foundations`

> La recette manuelle de la Phase 1 a été réalisée par l'utilisateur ; aucun problème n'a été signalé. La validation fonctionnelle est donc considérée comme réussie. La Preview Vercel du dernier commit reste à actualiser séparément.

## 1A — Tableau de bord et paramètres

### Présent dans le code
- Tableau de bord piloté par les données de l'entreprise et de l'établissement actif.
- Indicateurs financiers et graphiques affichés uniquement lorsque les permissions le permettent.
- Vue opérationnelle sans agrégats financiers pour les profils sans accès Finance.
- Historique d'activité filtré par les règles RLS.
- Personnalisation du tableau de bord : ordre des blocs, visibilité et raccourcis autorisés.
- Paramètres de l'entreprise : identité, devise, pays, fuseau horaire et établissement actif.
- Préférences individuelles d'apparence et de notifications.

## 1B — Comptes, accès et intégrations

### Présent dans le code
- Création d'entreprise avec attribution du propriétaire au compte créateur.
- Le propriétaire de l'entreprise dispose du raccourci d'autorisation complet ; ses droits ne peuvent pas être retirés par une personnalisation de rôle.
- Rôles opérationnels distincts et permissions personnalisables par entreprise.
- Menus ordinateur et mobile filtrés selon les permissions ; les routes sensibles contrôlent également l'accès côté serveur.
- Sélecteurs d'entreprise et d'établissement actif.
- Notifications visuelles et temps réel, avec préférences sonores individuelles.
- Calendrier partagé, agenda personnel et événements attribués, avec vues jour/semaine/mois/liste et rappels.
- Portail public d'avis clients avec limitation de débit côté serveur.

### Durcissements récents
- Les liens de gestion des établissements sont masqués lorsque le membre n'a pas accès au module.
- Les rappels du calendrier utilisent le fuseau horaire de l'entreprise à la création ; les vues mensuelles tiennent compte des décalages UTC.
- Les notifications d'événements collectifs respectent les permissions effectives, y compris les rôles personnalisés.
- Les événements et rappels du calendrier sont également révoqués lorsque l'adhésion d'un membre devient inactive.
- Le bouton rapide du calendrier est positionné au-dessus de la barre de navigation mobile.

## 1C — Expérience utilisateur et responsive

### Présent dans le code
- Identité visuelle DailyFlow violet et composants cohérents.
- Huit palettes personnelles : violet, bleu, émeraude, ambre, rose, turquoise, soleil et graphite.
- Modes clair, sombre et automatique.
- Styles classique, doux et minimal ; densité confortable ou compacte ; variantes de barre latérale.
- Navigation mobile dédiée, zones tactiles, états de focus visibles et prise en compte de `prefers-reduced-motion`.
- Ajustement du contraste des couleurs principales, des surfaces secondaires et des graphiques selon le thème.

## 1D — Validation et recette

### Vérifications techniques disponibles
- Les workflows GitHub CI et qualité contrôlent ESLint, TypeScript, Vitest et la compilation de production.
- La branche d'intégration dispose d'une Preview Vercel distincte de la production.
- Les migrations calendrier et sécurité de notifications ont été appliquées au projet Supabase de staging uniquement.
- Les contrôles SQL de staging ont confirmé les politiques RLS des notifications, la restriction d'exécution des fonctions privées et les permissions du propriétaire/admin.
- Recette manuelle effectuée par l'utilisateur : aucun problème signalé.
- CI du dernier commit `6d99b8c` : workflows qualité et build réussis.
- La Preview Vercel actuellement disponible correspond encore à un commit antérieur ; elle ne doit pas être utilisée comme preuve de validation du dernier code.

### Recette manuelle — terminée
- [x] Se connecter comme propriétaire et vérifier l'accès complet aux modules et permissions de son entreprise.
- [x] Tester des comptes admin, manager, employé et lecteur ; vérifier les menus, les URL directes et les actions serveur.
- [ ] Vérifier qu'un employé ne voit aucune donnée financière, abonnement ou donnée RH non autorisée.
- [ ] Basculer entre plusieurs entreprises et établissements ; vérifier l'isolation des données.
- [ ] Vérifier les chiffres du tableau de bord, les graphiques, les périodes et les préférences enregistrées.
- [ ] Tester les huit palettes, les modes clair/sombre/automatique et les styles sur iPhone et ordinateur.
- [ ] Tester les notifications temps réel, les alertes visuelles, les sons, les volumes et les permissions du navigateur.
- [ ] Tester les calendriers entreprise/personnel/équipe, les vues, les fuseaux horaires, les rappels et les droits d'accès.
- [ ] Vérifier le rate limit du portail public d'avis et le comportement lorsque la limite est atteinte.
- [ ] Vérifier l'absence d'erreurs bloquantes dans la console navigateur et dans les journaux de staging.

## Environnements protégés
- Code et commits : branche `integration/phase-1-foundations`.
- Base de données de test : `DailyFlow-Staging`.
- Production : aucune migration ni modification de schéma appliquée pendant ces travaux.
- Aucun merge vers `main` et aucun déploiement de production n'a été effectué.

## Critère de clôture

La recette manuelle a été confirmée par l'utilisateur sans problème signalé et les workflows CI du dernier commit sont réussis : la Phase 1 est validée fonctionnellement. La Preview Vercel devra être actualisée avant toute validation visuelle complémentaire sur le dernier commit. Aucun merge vers `main` ni déploiement de production n'est autorisé sans accord explicite. Les phases 2 et suivantes restent distinctes de cette clôture.
