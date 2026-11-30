import { requireUser } from "@/lib/guard";
import { decryptDataUrlForDisplay } from "@/lib/crypto";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { CURRENT_TERMS_VERSION } from "@/lib/terms";
import MaintenanceScreen from "@/components/MaintenanceScreen";
import { maintenanceFor } from "@/lib/console/ops";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import ViewAsBanner from "@/components/ViewAsBanner";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser(["ADMIN", "RESPONSABLE"]);
  if (!user.org.onboardingCompleted && user.role === "ADMIN") {
    redirect("/onboarding");
  }

  const maintenance = await maintenanceFor(user.orgId);
  if (maintenance) return <MaintenanceScreen message={maintenance} />;

  return (
    <AppShell
      orgName={user.org.name}
      userEmail={user.email ? decryptDataUrlForDisplay(user.email) : null}
      role={user.role}
      isDemo={user.org.isDemo}
      termsAccepted={user.termsVersion === CURRENT_TERMS_VERSION}
    >
      <ViewAsBanner />
      <AnnouncementBanner orgId={user.orgId} />
      {children}
    </AppShell>
  );
}
