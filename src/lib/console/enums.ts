// Listes de valeurs partagées entre les actions serveur et les pages de la console.
// Elles vivent ici (et non dans un fichier "use server") : Next.js n'accepte que des fonctions asynchrones exportées depuis un fichier "use server".

export const PROSPECT_STAGES = ["A_CONTACTER", "CONTACTE", "DEMO_PLANIFIEE", "DEMO_FAITE", "ESSAI", "GAGNE", "PERDU"] as const;
export const PROSPECT_SOURCES = ["BOUCHE_A_OREILLE", "LINKEDIN", "TERRAIN", "PARRAINAGE", "PARTENAIRE", "SITE_WEB"] as const;
export const CANCEL_REASONS = ["PRIX", "COMPLEXITE", "FONCTIONNALITE_MANQUANTE", "CONCURRENT", "FERMETURE", "AUTRE"] as const;
export const FEATURE_STATUSES = ["A_L_ETUDE", "PREVUE", "LIVREE"] as const;
