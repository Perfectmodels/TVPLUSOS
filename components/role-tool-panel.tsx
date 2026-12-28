"use client";
import Link from "next/link";
import {NavigationIcon} from "@/components/navigation-icon";
import type {NavigationItem} from "@/lib/navigation";
import {ROLE_DESKS} from "@/lib/role-desks";
import type {RoleKey} from "@/lib/types";
import styles from "./role-tool-panel.module.css";

const captions:Record<string,string>={
 "/rapports":"Résultats par période et activité des équipes",
 "/rapports/journalistes":"Reportages produits et effectivement diffusés",
 "/production/supervision":"Alertes et état des éditions",
 "/production/emissions":"Programmation et historique des émissions",
 "/production/conducteurs":"Préparer et organiser les séquences",
 "/production/edition":"Suivre les sujets jusqu’à l’antenne",
 "/production/regie":"Chronométrage et enchaînement en direct",
 "/production/presentateur":"Textes, préparation et prompteur",
 "/production/public":"Réactions et informations du public",
 "/production/invites":"Invitations et parcours des intervenants",
 "/production/scanner/accueil":"Valider les arrivées",
 "/production/scanner/maquillage":"Valider la préparation des invités",
 "/production/scanner/plateau":"Confirmer l’accès au plateau",
 "/redaction?tab=conferences":"Ordre du jour, propositions et arbitrages",
 "/redaction?tab=decisions":"Suivre les décisions éditoriales",
 "/redaction?tab=missions":"Missions, consignes et affectations",
 "/redaction/suivi":"Avancement réel des sujets",
 "/redaction/repertoire":"Sources et contacts éditoriaux",
 "/veille":"Informations à examiner",
 "/numerique/planning":"Réception, diffusions et bilan quotidien",
 "/collaborateurs":"Dossiers du personnel et organigramme",
 "/dashboard/rh":"Présences et dossiers RH",
 "/pointage":"Registre des présences",
 "/numerique":"Calendrier et publications numériques",
 "/cms":"Rédaction et gestion des contenus",
 "/archives":"Recherche documentaire et droits",
 "/equipes":"Collaborateurs et disponibilités",
};
const icons:Record<string,string>={reports:"rapports",overview:"overview",newsroom:"redaction",tasks:"redaction",editorial:"redaction",writing:"production",timeline:"production",presenter:"antenne",guests:"collaborateurs",digital:"digital",cms:"digital",archives:"mediatheque"};
export function RoleToolPanel({role,tools}:{role:RoleKey;tools:NavigationItem[]}){
 const [heading,intro]=ROLE_DESKS[role];
 return <section className={styles.panel} aria-label="Fonctionnalités de ce rôle">
   <header className={styles.heading}><div><h2>{heading}</h2><p>{intro}</p></div></header>
   {tools.length?<div className={styles.grid}>{tools.map((tool,i)=><Link key={tool.href} href={tool.href} data-primary={i===0} className={styles.tool}><span className={styles.icon}><NavigationIcon name={tool.module?icons[tool.module]??"overview":"collaborateurs"}/></span><span className={styles.copy}><strong>{tool.label}</strong><small>{captions[tool.href]??"Ouvrir l’outil métier"}</small></span><span className={styles.arrow} aria-hidden="true">→</span></Link>)}</div>:<p className="text-sm text-slate-600">Aucun outil supplémentaire n’est autorisé pour cet espace. Les tâches métier restent disponibles ci-dessous.</p>}
 </section>
}
