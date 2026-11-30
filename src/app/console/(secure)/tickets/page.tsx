import Link from "next/link";
import { prisma } from "@/lib/prisma";

const STATUS_LABELS = { OPEN: "Ouvert", IN_PROGRESS: "En cours", CLOSED: "Clôturé" } as const;
const PRIORITY_LABELS = { LOW: "Basse", NORMAL: "Normale", HIGH: "Haute" } as const;

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const sp = await searchParams;
  const filter = sp.statut && sp.statut in STATUS_LABELS ? (sp.statut as keyof typeof STATUS_LABELS) : undefined;
  const tickets = await prisma.ticket.findMany({
    where: { ...(filter ? { status: filter } : { status: { not: "CLOSED" } }), org: { isDemo: false, users: { none: { role: "SUPER_ADMIN" } } } },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
    take: 200,
    select: { id: true, subject: true, status: true, priority: true, createdAt: true, org: { select: { name: true } } },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Tickets de support</h1>
      <nav className="flex flex-wrap gap-2 text-sm">
        <Link href="/console/tickets" className="rounded-lg border border-border px-3 py-1.5">Non clôturés</Link>
        {(Object.keys(STATUS_LABELS) as (keyof typeof STATUS_LABELS)[]).map((s) => (
          <Link key={s} href={`/console/tickets?statut=${s}`} className="rounded-lg border border-border px-3 py-1.5">{STATUS_LABELS[s]}</Link>
        ))}
      </nav>
      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-navy-50 text-left text-xs text-muted">
            <tr>
              <th className="px-3 py-2">Sujet</th>
              <th className="px-3 py-2">Entreprise</th>
              <th className="px-3 py-2">Priorité</th>
              <th className="px-3 py-2">Statut</th>
              <th className="px-3 py-2">Ouvert le</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => (
              <tr key={t.id} className="border-t border-border">
                <td className="px-3 py-2"><Link href={`/console/tickets/${t.id}`} className="font-medium hover:underline">{t.subject}</Link></td>
                <td className="px-3 py-2">{t.org.name}</td>
                <td className="px-3 py-2">{PRIORITY_LABELS[t.priority]}</td>
                <td className="px-3 py-2">{STATUS_LABELS[t.status]}</td>
                <td className="px-3 py-2">{t.createdAt.toLocaleDateString("fr-FR")}</td>
              </tr>
            ))}
            {tickets.length === 0 && <tr><td className="px-3 py-4 text-muted" colSpan={5}>Aucun ticket.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
