# Module RH · phase 1 : base et droits

Migration : `supabase/migrations/20270102170000_hr_foundations.sql`. Elle ajoute des tables et n’en modifie aucune. API : `/api/hr`.

| Table | Contenu |
|---|---|
| `hr_departments` | Services et responsable de service |
| `hr_profiles` | Service, responsable, embauche, objectifs ; complète `membres` |
| `hr_compensation` | Salaires par date d’effet, en FCFA entiers, jamais écrasés |
| `hr_salary_access` | Comptes habilités à voir les salaires |
| `hr_audit` | Historique en ajout seul, sans montant |

## Droits (fonction `hr_can`)
| Profil | Dossiers | Salaires |
|---|---|---|
| Direction générale | tous, modification | tous, modification, habilitations |
| RH | tous, modification | si habilité ; jamais modification du sien |
| Comptabilité | tous, lecture | lecture si habilitée |
| Responsable | son équipe, lecture | le sien |
| Employé et autres | le sien | le sien |

Les tables et fonctions ne sont accessibles qu’au serveur. Sans droit, la clé `salary` est absente de la réponse.
`/api/pilot` (contrats, préparation de paie, conditions mensuelles) garde ses règles actuelles jusqu’à la phase 5.

## Reprise
Services d’après la fonction, embauche d’après le premier contrat signé, salaire d’après les contrats actifs. À vérifier après application.

## Application
1. Sauvegarder la base. 2. Appliquer la migration sur une copie et contrôler. 3. Appliquer en production. 4. Déployer ce dépôt, puis TV+ Gestion.
Retour arrière : redéployer la version précédente ; les nouvelles tables peuvent rester sans effet.

## Tests
`node --test tests/hr-api.test.mjs` et `node tests/hr-foundations-qa.mjs` (PostgreSQL en mémoire, données fictives).

## Constat en production (2 janvier 2027, lecture seule)
Aucun contrat salarié ni paie enregistrés : la reprise crée les services, mais ni date d’embauche ni salaire. Aucun compte n’a la fonction RH. La structure de `gestion_roster` et `gestion_journal` est désormais versionnée (`20270102120000_gestion_roster_baseline.sql`).
