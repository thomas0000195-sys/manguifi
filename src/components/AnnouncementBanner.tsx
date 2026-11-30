import { getActiveAnnouncements } from "@/lib/announcements";

/** Bannière d'annonce de la console. Composant serveur : rien n'est affiché sans annonce active. */
export default async function AnnouncementBanner({ orgId }: { orgId: string }) {
  const items = await getActiveAnnouncements(orgId);
  if (items.length === 0) return null;
  return (
    <div className="space-y-1 bg-navy-900 px-4 py-2 text-center text-sm text-white" role="status">
      {items.map((a) => (
        <p key={a.id}>{a.message}</p>
      ))}
    </div>
  );
}
