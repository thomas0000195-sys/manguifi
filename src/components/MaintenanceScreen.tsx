/** Écran affiché pendant une maintenance. Composant serveur, sans action. */
export default function MaintenanceScreen({ message }: { message: string }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background p-6 text-center">
      <p className="text-lg font-semibold text-navy-900">Maintenance en cours</p>
      <p className="max-w-sm text-sm text-muted">{message}</p>
    </main>
  );
}
