# Indicateurs de la console Manguifi

Chaque indicateur n'a qu'une seule fonction de calcul. Toutes les valeurs
excluent l'organisation interne, les entreprises de démonstration et les archives.

## Cockpit

| Indicateur | Formule | Fichier |
|---|---|---|
| MRR | Somme, pour les abonnements `ACTIF`, du prix mensuel équivalent (annuel ÷ 12) | `indicators.ts` › `computeMrr` |
| ARR | MRR × 12 | `indicators.ts` › `computeArr` |
| Évolution | (valeur actuelle − valeur d'il y a 30 jours) ÷ valeur d'il y a 30 jours. Absent sans instantané | `cockpit.ts` › `changePct` |
| Score de santé | Moyenne pondérée de cinq composantes, poids 25/25/20/20/10 | `cockpit.ts` › `computeHealthScore` |
| Croissance (composante) | 50 + 2 × croissance du MRR sur 30 jours, borné à 0-100 | `cockpit.ts` › `componentScores` |
| Rétention (composante) | 100 − désabonnement mensuel | |
| Encaissement (composante) | Encaissé sur 30 jours ÷ (encaissé + en attente) | |
| Activation (composante) | Entreprises ayant pointé ÷ entreprises réelles | |
| Incidents (composante) | 100 − 20 × incidents critiques non résolus, borné à 0 | |
| Donnée absente | Compte pour 50 (neutre), jamais pour 0 ni 100 | |
| Projection d'objectif | Valeur actuelle ÷ jour du mois × nombre de jours du mois | `cockpit.ts` › `goalProgress` |
| Pointages par quart d'heure | Nombre de pointages par tranche de 15 minutes (UTC) | `cockpit.ts` › `quarterOfDay` |

## Finances (lot 4, partie 1)

| Règle | Formule | Fichier |
|---|---|---|
| Conversion | Montant × taux (EUR 655,957 ; USD 600 par défaut) | `finance.ts` › `toFcfa` |
| Rythme mensuel | Mensuelle : montant. Annuelle : montant ÷ 12. Ponctuelle : 0 | `finance.ts` › `monthlyEquivalent` |
| Alerte d'échéance | Échéance dans les 7 jours | `finance.ts` › `isDueSoon` |

## Indicateurs existants (lot 2)

Conversion, désabonnement, entonnoir, santé client : voir `indicators.ts` et
`indicatorsData.ts`. Les limites actuelles sont décrites dans l'audit de l'étape 0.

## Clients (lot 5)

| Indicateur | Formule | Fichier |
|---|---|---|
| Score de santé client | Pondération 30 / 25 / 15 / 15 / 10 / 5 : couverture des employés (7 j), régularité (semaine écoulée ÷ moyenne des 4 précédentes), dernière connexion admin, paiement, incidents 30 j, ancienneté. Donnée absente = 50 | `clientHealth.ts` › `computeClientHealth` |
| Statut | Vert ≥ 70 · orange 40 à 69 · rouge < 40 | `clientHealth.ts` › `clientStatus` |
| Régularité | Pointages de la semaine ÷ moyenne des 4 semaines précédentes, plafonné à 100 % | `clientHealth.ts` › `regularityPct` |
| Alertes de départ | Baisse > 30 % des pointages sur 2 semaines ; aucun admin depuis 14 j (entreprise > 14 j) ; retard de paiement > 7 j ; ticket ouvert > 5 j | `clientHealth.ts` › `riskAlerts` |
| Rétention par cohorte | Part des entreprises inscrites le mois M ayant pointé en M+k. Vide si le recul manque ou si la cohorte compte moins de 5 entreprises | `segments.ts` › `retentionByCohort` |
| Comptes fantômes | 1 − employés ayant pointé sur 30 j ÷ employés créés (entreprises ≥ 5 employés) | `segments.ts` › `ghostRatio` |
| Potentiel de montée en gamme | Prix de la formule suivante − prix actuel mensuel, pour les clients à 80 % de leur limite | `segments.ts` › `upgradePotential` |
| Analyse par secteur | Conversion = entreprises payantes ÷ entreprises dont l'essai est terminé ; groupes de moins de 5 masqués | `segments.ts` › `sectorSummary` |
| Temps d'activation | Médiane, en jours, entre l'inscription et le premier site, employé, pointage | `productData.ts` |
| Utilisation | Part des entreprises ayant produit un événement sur 30 j | `productData.ts` |

Les événements produit (`ProductEvent`) ne contiennent aucune donnée personnelle
et sont supprimés au-delà de 13 mois, par la tâche quotidienne.
