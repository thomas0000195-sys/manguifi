import { requireUser } from "@/lib/guard";
import ConsoleForm from "@/app/console/(secure)/entreprises/ConsoleForm";
import { submitNpsAction } from "@/app/actions/retours";

/** Enquête de satisfaction (note de 0 à 10) pour les administrateurs. */
export default async function AvisPage() {
  await requireUser(["ADMIN", "RESPONSABLE"]);
  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-xl font-bold">Votre avis sur Manguifi</h1>
      <p className="text-sm text-muted">Sur une échelle de 0 à 10, recommanderiez-vous Manguifi à un ami ou à un autre chef d&apos;entreprise ?</p>
      <ConsoleForm action={submitNpsAction} submitLabel="Envoyer mon avis">
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Note (0 à 10)</span>
          <input name="score" type="number" min="0" max="10" required className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Commentaire (facultatif)</span>
          <textarea name="comment" rows={3} maxLength={500} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
      </ConsoleForm>
    </div>
  );
}
