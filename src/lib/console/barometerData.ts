import { prisma } from "@/lib/prisma";
import { computeDailyStatus } from "@/lib/attendance-logic";
import { punctualityBarometer, type WorkedDay } from "./barometer";

const DAY = 24 * 60 * 60 * 1000;
const REAL_ORG = { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" as const } } };
/** Plafond d'employés analysés par passage, pour garder un temps de calcul raisonnable. */
export const MAX_EMPLOYEES = 300;

/**
 * Jours travaillés des employés actifs sur la période, avec le statut de retard
 * calculé par la logique de pointage de l'application (même règle que les rapports).
 */
export async function loadBarometer(days = 30, now: Date = new Date()) {
  const employees = await prisma.employee.findMany({
    where: { status: "ACTIF", org: REAL_ORG },
    take: MAX_EMPLOYEES,
    include: { org: { select: { id: true, sector: true } } },
  });
  const rows: WorkedDay[] = [];
  for (const emp of employees) {
    for (let i = 0; i < days; i++) {
      const date = new Date(now.getTime() - i * DAY);
      const status = await computeDailyStatus(emp, date);
      if (!status.scheduled || status.status === "REPOS_PLANIFIE" || status.status === "NON_PLANIFIE") continue;
      if (status.status === "ABSENT_NON_JUSTIFIE" || status.status === "ABSENT_JUSTIFIE") continue;
      const arrival = status.arrivee?.timestamp ?? null;
      rows.push({
        orgId: emp.orgId,
        sector: emp.org.sector,
        weekday: date.getUTCDay(),
        hour: arrival ? arrival.getUTCHours() : 0,
        month: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`,
        late: status.status === "RETARD",
      });
    }
  }
  return { ...punctualityBarometer(rows), analysedEmployees: employees.length, cappedAt: MAX_EMPLOYEES, days };
}
