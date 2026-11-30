/**
 * Registre des modules de la console. Ajouter un module = ajouter une entrée
 * ici. Chaque module déclare son domaine (permissions.ts) : le menu n'affiche
 * que les modules auxquels le membre a droit.
 */

import { canUseArea, type ConsoleArea, type ConsoleSubRoleValue } from "./permissions";

export type ConsoleRole = "SUPER_ADMIN";

export type ConsoleModule = {
  key: string;
  label: string;
  href: string;
  /** Étape de construction où le module est livré (null = pas encore prévu). */
  step: number | null;
  roles: ConsoleRole[];
  /** Domaine de droits requis pour voir et utiliser le module. */
  area: ConsoleArea;
};

export const CONSOLE_MODULES: ConsoleModule[] = [
  { key: "dashboard", label: "Vue d'ensemble", href: "/console", step: 4, roles: ["SUPER_ADMIN"], area: "any" },
  { key: "companies", label: "Entreprises", href: "/console/entreprises", step: 5, roles: ["SUPER_ADMIN"], area: "any" },
  { key: "users", label: "Utilisateurs", href: "/console/utilisateurs", step: 6, roles: ["SUPER_ADMIN"], area: "support" },
  { key: "errors", label: "Erreurs", href: "/console/erreurs", step: 3, roles: ["SUPER_ADMIN"], area: "support" },
  { key: "audit", label: "Audit", href: "/console/audit", step: 2, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "health", label: "Santé", href: "/console/sante", step: 7, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "indicators", label: "Indicateurs", href: "/console/indicateurs", step: null, roles: ["SUPER_ADMIN"], area: "billing" },
  { key: "clients", label: "Clients", href: "/console/clients", step: null, roles: ["SUPER_ADMIN"], area: "support" },
  { key: "communication", label: "Communication", href: "/console/communication", step: null, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "tickets", label: "Tickets", href: "/console/tickets", step: null, roles: ["SUPER_ADMIN"], area: "support" },
  { key: "promos", label: "Codes promo", href: "/console/promos", step: null, roles: ["SUPER_ADMIN"], area: "billing" },
  { key: "finances", label: "Finances", href: "/console/finances", step: null, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "reglages", label: "Réglages", href: "/console/reglages", step: null, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "rentabilite", label: "Rentabilité", href: "/console/rentabilite", step: null, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "segments", label: "Segments", href: "/console/segments", step: null, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "produit", label: "Analyse produit", href: "/console/produit", step: null, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "securite", label: "Sécurité", href: "/console/securite", step: null, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "exploitation", label: "Exploitation", href: "/console/exploitation", step: null, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "barometre", label: "Baromètre", href: "/console/barometre", step: null, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "prospects", label: "Prospects", href: "/console/prospects", step: null, roles: ["SUPER_ADMIN"], area: "owner" },
  { key: "retours", label: "Retours clients", href: "/console/retours", step: null, roles: ["SUPER_ADMIN"], area: "billing" },
  { key: "team", label: "Équipe", href: "/console/equipe", step: null, roles: ["SUPER_ADMIN"], area: "owner" },
];

/** Modules visibles pour un membre : son rôle console et son sous-rôle (null = propriétaire). */
export function modulesFor(role: ConsoleRole, subRole?: ConsoleSubRoleValue | null): ConsoleModule[] {
  return CONSOLE_MODULES.filter((m) => m.roles.includes(role) && canUseArea(subRole, m.area));
}
