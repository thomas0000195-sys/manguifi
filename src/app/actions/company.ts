"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { checkProfilePhoto } from "@/lib/profile";
import { encryptDataUrl, hashEmail } from "@/lib/crypto";
import { hashPhone } from "@/lib/phone";
import { generateMatricule } from "@/lib/matricule";
import { getAccessState, checkCanAdd } from "@/lib/subscription";
import { trackEvent } from "@/lib/console/events";
import { revalidatePath } from "next/cache";

export type ActionState = { error?: string; success?: boolean; id?: string };

export async function createSiteAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "ADMIN") return { error: "Action réservée à l'administrateur." };
  const siteLimit = checkCanAdd(
    await getAccessState(session.orgId),
    "site",
    await prisma.site.count({ where: { orgId: session.orgId } })
  );
  if (siteLimit) return { error: siteLimit };
  const name = String(formData.get("name") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const latitude = formData.get("latitude") ? Number(formData.get("latitude")) : null;
  const longitude = formData.get("longitude") ? Number(formData.get("longitude")) : null;
  const radiusMeters = Number(formData.get("radiusMeters") ?? 150);
  if (!name) return { error: "Le nom du site est requis." };
  if (latitude == null || longitude == null || Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return { error: "La position GPS du site est requise — utilisez le bouton de géolocalisation." };
  }

  const site = await prisma.site.create({
    data: {
      orgId: session.orgId,
      name,
      address: address || null,
      latitude,
      longitude,
      radiusMeters: Number.isNaN(radiusMeters) ? 150 : radiusMeters,
    },
  });
  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "CREATE_SITE",
    entityType: "Site",
    entityId: site.id,
    details: name,
  });
  revalidatePath("/equipes");
  await trackEvent("site_created", { companyId: session.orgId, userRole: session.role });
  return { success: true, id: site.id };
}

export async function updateSiteLocationAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "ADMIN") return { error: "Action réservée à l'administrateur." };

  const siteId = String(formData.get("siteId") ?? "");
  const latitude = Number(formData.get("latitude"));
  const longitude = Number(formData.get("longitude"));
  const radiusMeters = Number(formData.get("radiusMeters"));

  if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return { error: "Position GPS invalide." };
  }

  const site = await prisma.site.findFirst({ where: { id: siteId, orgId: session.orgId } });
  if (!site) return { error: "Site introuvable." };

  await prisma.site.update({
    where: { id: siteId },
    data: {
      latitude,
      longitude,
      radiusMeters: Number.isNaN(radiusMeters) ? site.radiusMeters : radiusMeters,
    },
  });

  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "UPDATE_SITE_LOCATION",
    entityType: "Site",
    entityId: siteId,
  });

  revalidatePath("/equipes");
  return { success: true };
}

export async function regenerateSiteQrAction(siteId: string): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "ADMIN") return { error: "Action réservée à l'administrateur." };

  const site = await prisma.site.findFirst({ where: { id: siteId, orgId: session.orgId } });
  if (!site) return { error: "Site introuvable." };

  // A fresh token immediately invalidates the previous QR — anyone still
  // holding a photo of the old poster can no longer use it to punch in.
  const crypto = await import("node:crypto");
  const newToken = crypto.randomUUID();

  await prisma.site.update({
    where: { id: siteId },
    data: { qrToken: newToken, qrRegeneratedAt: new Date() },
  });

  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "REGENERATE_SITE_QR",
    entityType: "Site",
    entityId: siteId,
    details: site.name,
  });

  revalidatePath("/equipes");
  return { success: true };
}

export async function toggleSiteActiveAction(siteId: string) {
  const session = await requireSession();
  if (session.role !== "ADMIN") return;

  const site = await prisma.site.findFirst({ where: { id: siteId, orgId: session.orgId } });
  if (!site) return;

  await prisma.site.update({ where: { id: siteId }, data: { active: !site.active } });
  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "TOGGLE_SITE_ACTIVE",
    entityType: "Site",
    entityId: siteId,
    details: site.active ? "Désactivé" : "Réactivé",
  });
  revalidatePath("/equipes");
}

export async function createTeamAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "ADMIN") return { error: "Action réservée à l'administrateur." };
  const name = String(formData.get("name") ?? "").trim();
  const siteId = String(formData.get("siteId") ?? "");
  if (!name) return { error: "Le nom de l'équipe est requis." };
  if (!siteId) return { error: "Sélectionnez un site." };

  const site = await prisma.site.findFirst({ where: { id: siteId, orgId: session.orgId } });
  if (!site) return { error: "Site introuvable." };

  const team = await prisma.team.create({
    data: { orgId: session.orgId, siteId, name },
  });

  await prisma.schedule.create({
    data: {
      orgId: session.orgId,
      teamId: team.id,
      daysOfWeek: "1,2,3,4,5,6",
      startTime: "08:00",
      endTime: "17:00",
      toleranceMinutes: 10,
    },
  });

  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "CREATE_TEAM",
    entityType: "Team",
    entityId: team.id,
    details: name,
  });
  revalidatePath("/equipes");
  revalidatePath("/horaires");
  return { success: true, id: team.id };
}

const employeeSchema = z.object({
  firstName: z.string().min(1, "Prénom requis"),
  lastName: z.string().min(1, "Nom requis"),
  phone: z.string().optional().or(z.literal("")),
  email: z.string().email().optional().or(z.literal("")),
  teamId: z.string().min(1, "Équipe requise"),
  position: z.string().optional().or(z.literal("")),
  photoDataUrl: z.string().optional().or(z.literal("")),
  dateOfBirth: z.string().optional().or(z.literal("")),
  idNumber: z.string().optional().or(z.literal("")),
});

export async function createEmployeeAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "ADMIN") return { error: "Action réservée à l'administrateur." };
  const employeeLimit = checkCanAdd(
    await getAccessState(session.orgId),
    "employee",
    await prisma.employee.count({ where: { orgId: session.orgId, status: "ACTIF" } })
  );
  if (employeeLimit) return { error: employeeLimit };
  const parsed = employeeSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    phone: formData.get("phone") || "",
    email: formData.get("email") || "",
    teamId: formData.get("teamId"),
    position: formData.get("position") || "",
    photoDataUrl: formData.get("photoDataUrl") || "",
    dateOfBirth: formData.get("dateOfBirth") || "",
    idNumber: formData.get("idNumber") || "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide" };
  }

  const { firstName, lastName, phone: rawPhone, email, teamId, position, photoDataUrl, dateOfBirth, idNumber } =
    parsed.data;

  if (photoDataUrl && !photoDataUrl.startsWith("data:image/")) {
    return { error: "Format d'image invalide pour la photo de profil." };
  }

  const org = await prisma.organization.findUniqueOrThrow({ where: { id: session.orgId } });

  let phone: string | null = null;
  let phoneHash: string | null = null;
  let employeeEmail: string | null = null;
  let emailHash: string | null = null;

  if (org.authChannel === "EMAIL") {
    if (!email) return { error: "Email requis — cette organisation utilise la connexion par email." };
    employeeEmail = email;
    emailHash = hashEmail(email);
    const existingEmail = await prisma.employee.findUnique({ where: { emailHash } });
    if (existingEmail) return { error: "Impossible d'ajouter cet employé avec ces coordonnées. Vérifiez-les ou contactez le support." };
  } else {
    if (!rawPhone) return { error: "Téléphone requis." };
    const { toE164 } = await import("@/lib/phone");
    phone = toE164(rawPhone);
    if (!phone) return { error: "Numéro de téléphone invalide." };
    phoneHash = hashPhone(phone);
    const existingPhone = await prisma.employee.findUnique({ where: { phoneHash } });
    if (existingPhone) return { error: "Impossible d'utiliser ce numéro. Vérifiez-le ou contactez le support." };
    employeeEmail = email || null;
  }

  // An optional email works as a login channel too, independently of the
  // org's default — hash it whenever one is provided, whichever branch
  // above set it.
  if (employeeEmail && !emailHash) {
    emailHash = hashEmail(employeeEmail);
    const existingEmail = await prisma.employee.findUnique({ where: { emailHash } });
    if (existingEmail) return { error: "Impossible d'ajouter cet employé avec ces coordonnées. Vérifiez-les ou contactez le support." };
  }

  const team = await prisma.team.findFirst({ where: { id: teamId, orgId: session.orgId } });
  if (!team) return { error: "Équipe introuvable." };

  const matricule = await generateMatricule(session.orgId);

  const employee = await prisma.employee.create({
    data: {
      orgId: session.orgId,
      teamId,
      firstName,
      lastName,
      phone: phone ? encryptDataUrl(phone) : null,
      phoneHash,
      email: employeeEmail ? encryptDataUrl(employeeEmail) : null,
      emailHash,
      position: position || null,
      photoUrl: photoDataUrl ? encryptDataUrl(photoDataUrl) : null,
      matricule,
      dateOfBirth: dateOfBirth ? encryptDataUrl(new Date(dateOfBirth).toISOString()) : null,
      idNumber: idNumber ? encryptDataUrl(idNumber) : null,
    },
  });

  if (org.authChannel === "EMAIL" && employeeEmail) {
    const { sendEmployeeInvitationEmail } = await import("@/lib/email");
    await sendEmployeeInvitationEmail(employeeEmail, org.name, firstName);
  }

  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "CREATE_EMPLOYEE",
    entityType: "Employee",
    entityId: employee.id,
    details: `${firstName} ${lastName} (${matricule})`,
  });

  revalidatePath("/employes");
  revalidatePath("/dashboard");
  await trackEvent("employee_created", { companyId: session.orgId, userRole: session.role });
  return { success: true, id: employee.id };
}

export async function toggleEmployeeStatusAction(employeeId: string) {
  const session = await requireSession();
  if (session.role !== "ADMIN") return;
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, orgId: session.orgId },
  });
  if (!employee) return;
  await prisma.employee.update({
    where: { id: employeeId },
    data: { status: employee.status === "ACTIF" ? "INACTIF" : "ACTIF" },
  });
  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "TOGGLE_EMPLOYEE_STATUS",
    entityType: "Employee",
    entityId: employeeId,
  });
  revalidatePath("/employes");
}

export async function deleteEmployeeAction(employeeId: string) {
  const session = await requireSession();
  if (session.role !== "ADMIN") return { error: "Action réservée à l'administrateur." };
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, orgId: session.orgId },
  });
  if (!employee) return { error: "Employé introuvable." };

  await prisma.employee.delete({ where: { id: employeeId } });

  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "DELETE_EMPLOYEE",
    entityType: "Employee",
    entityId: employeeId,
    details: `${employee.firstName} ${employee.lastName} (données de pointage et justificatifs supprimées)`,
  });

  revalidatePath("/employes");
  revalidatePath("/dashboard");
  return { success: true };
}

// Applies to a single call (one "chunk"). The client splits large files into
// chunks of this size and calls the action once per chunk, so a 1000+ row
// import never risks a single request timing out on a constrained host —
// see EmployeesClient.tsx's handleCsv/confirmImport for the batching loop.
const MAX_IMPORT_ROWS = 200;

const importRowSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  phone: z.string().trim().min(1),
  email: z.string().trim().optional(),
  position: z.string().trim().optional(),
});

export type ImportRowResult = {
  row: number; // 1-based, matches the line the admin sees in a spreadsheet (header excluded)
  firstName: string;
  lastName: string;
  status: "ok" | "error";
  reason?: string;
};

export type ImportCsvResult =
  | { error: string }
  | {
      success: true;
      dryRun: boolean;
      count: number;
      skipped: number;
      results: ImportRowResult[];
      // Phone hashes validated as unique in this chunk — pass them back in
      // as priorChunkPhoneHashes on the next chunk's call so a duplicate
      // split across two chunks of the same file is still caught.
      newPhoneHashes: string[];
    };

/**
 * Validates (and, unless dryRun, actually creates) a batch of employees from
 * a parsed CSV. Always runs full validation so the UI can render a
 * line-by-line preview before the admin commits — dryRun just skips the
 * writes. Re-validating on the real (non-dry) call is deliberate: it's the
 * only way to guarantee what gets created matches what was previewed, even
 * if the underlying data (duplicate phones) shifted between the two calls.
 */
export async function importEmployeesCsvAction(
  rows: { firstName: string; lastName: string; phone: string; email?: string; position?: string }[],
  teamId: string,
  dryRun = false,
  rowOffset = 0,
  priorChunkPhoneHashes: string[] = []
): Promise<ImportCsvResult> {
  const session = await requireSession();
  if (session.role !== "ADMIN") return { error: "Action réservée à l'administrateur." };
  if (!teamId) return { error: "Équipe requise" };
  if (rows.length === 0) return { error: "Le fichier ne contient aucune ligne." };
  if (rows.length > MAX_IMPORT_ROWS) {
    return { error: `Maximum ${MAX_IMPORT_ROWS} lignes par appel — le fichier doit être envoyé par lots.` };
  }

  const team = await prisma.team.findFirst({ where: { id: teamId, orgId: session.orgId } });
  if (!team) return { error: "Équipe introuvable." };

  const { toE164 } = await import("@/lib/phone");
  // Phone is globally unique (it's the WhatsApp login key), so the dedupe
  // check has to look across the whole table, not just this org. Dedupe by
  // hash since the phone column itself is encrypted (non-comparable).
  // priorChunkPhoneHashes carries forward the hashes already validated in
  // earlier chunks of the same file, so a duplicate split across two
  // different chunks still gets caught (a single query per chunk can't see
  // rows the previous chunk hasn't written yet during a dry run).
  const existingPhoneHashes = new Set(
    (await prisma.employee.findMany({ select: { phoneHash: true } })).map((e) => e.phoneHash)
  );
  const priorChunkHashSet = new Set(priorChunkPhoneHashes);
  // Same idea for email — an employee can log in with either, so a
  // duplicate email is just as much a conflict as a duplicate phone.
  const existingEmailHashes = new Set(
    (await prisma.employee.findMany({ select: { emailHash: true } }))
      .map((e) => e.emailHash)
      .filter((h): h is string => h !== null)
  );

  // Plafond de la formule : au-delà, les lignes sont ignorées avec un motif clair.
  const importAccess = await getAccessState(session.orgId);
  const activeEmployees = await prisma.employee.count({ where: { orgId: session.orgId, status: "ACTIF" } });
  const importBlocked = checkCanAdd(importAccess, "employee", activeEmployees);
  if (importBlocked) return { error: importBlocked };
  const remainingSlots = importAccess.maxEmployees === null ? Infinity : importAccess.maxEmployees - activeEmployees;

  let count = 0;
  let skipped = 0;
  const seenInFile = new Set<string>();
  const results: ImportRowResult[] = [];

  for (let i = 0; i < rows.length; i++) {
    const rawRow = rows[i];
    const rowNumber = rowOffset + i + 1;
    const parsed = importRowSchema.safeParse(rawRow);
    if (!parsed.success) {
      skipped++;
      results.push({
        row: rowNumber,
        firstName: rawRow.firstName ?? "",
        lastName: rawRow.lastName ?? "",
        status: "error",
        reason: "Prénom, nom et téléphone sont obligatoires.",
      });
      continue;
    }
    const { firstName, lastName, phone: rawPhone, email, position } = parsed.data;

    const phone = toE164(rawPhone);
    if (!phone) {
      skipped++;
      results.push({ row: rowNumber, firstName, lastName, status: "error", reason: "Numéro de téléphone invalide." });
      continue;
    }
    const phoneHash = hashPhone(phone);

    if (existingPhoneHashes.has(phoneHash) || priorChunkHashSet.has(phoneHash) || seenInFile.has(phoneHash)) {
      skipped++;
      results.push({
        row: rowNumber,
        firstName,
        lastName,
        status: "error",
        reason: existingPhoneHashes.has(phoneHash)
          ? "Ligne ignorée : coordonnées déjà utilisées."
          : "Doublon dans le fichier.",
      });
      continue;
    }

    const emailHash = email ? hashEmail(email) : null;
    if (emailHash && (existingEmailHashes.has(emailHash) || seenInFile.has(emailHash))) {
      skipped++;
      results.push({
        row: rowNumber,
        firstName,
        lastName,
        status: "error",
        reason: existingEmailHashes.has(emailHash)
          ? "Ligne ignorée : coordonnées déjà utilisées."
          : "Doublon dans le fichier.",
      });
      continue;
    }

    if (count >= remainingSlots) {
      skipped++;
      results.push({ row: rowNumber, firstName, lastName, status: "error", reason: "Limite de la formule atteinte." });
      continue;
    }

    seenInFile.add(phoneHash);
    if (emailHash) seenInFile.add(emailHash);

    if (!dryRun) {
      const matricule = await generateMatricule(session.orgId);
      await prisma.employee.create({
        data: {
          orgId: session.orgId,
          teamId,
          firstName,
          lastName,
          phone: encryptDataUrl(phone),
          phoneHash,
          email: email ? encryptDataUrl(email) : null,
          emailHash,
          position: position || null,
          matricule,
        },
      });
    }

    count++;
    results.push({ row: rowNumber, firstName, lastName, status: "ok" });
  }

  if (!dryRun) {
    await logAudit({
      orgId: session.orgId,
      userId: session.userId,
      action: "IMPORT_EMPLOYEES_CSV",
      entityType: "Employee",
      entityId: teamId,
      details: `${count} employés importés, ${skipped} ligne(s) ignorée(s)`,
    });
    revalidatePath("/employes");
  }

  if (!dryRun) await trackEvent("csv_import", { companyId: session.orgId, userRole: session.role, counters: { imported: count, rejected: skipped } });
  return { success: true, dryRun, count, skipped, results, newPhoneHashes: Array.from(seenInFile) };
}

const responsableSchema = z.object({
  fullEmail: z.string().email("Email invalide"),
  password: z.string().optional().or(z.literal("")),
  teamId: z.string().min(1),
});

export async function createResponsableAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "ADMIN") return { error: "Action réservée à l'administrateur." };
  const parsed = responsableSchema.safeParse({
    fullEmail: formData.get("email"),
    password: formData.get("password") || "",
    teamId: formData.get("teamId"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide" };
  }
  const { fullEmail, password, teamId } = parsed.data;

  const team = await prisma.team.findFirst({ where: { id: teamId, orgId: session.orgId } });
  if (!team) return { error: "Équipe introuvable." };

  const { hashEmail } = await import("@/lib/crypto");
  const existing = await prisma.user.findUnique({ where: { emailHash: hashEmail(fullEmail) } });

  if (existing) {
    if (existing.orgId !== session.orgId || existing.role !== "RESPONSABLE") {
      return { error: "Cette adresse ne peut pas être utilisée pour ce responsable. Vérifiez-la ou contactez le support." };
    }
    const alreadyLinked = await prisma.responsableTeam.findUnique({
      where: { userId_teamId: { userId: existing.id, teamId } },
    });
    if (alreadyLinked) return { error: "Ce responsable est déjà assigné à cette équipe." };

    await prisma.responsableTeam.create({ data: { userId: existing.id, teamId } });
    await logAudit({
      orgId: session.orgId,
      userId: session.userId,
      action: "ASSIGN_RESPONSABLE_TEAM",
      entityType: "User",
      entityId: existing.id,
      details: `${fullEmail} → ${team.name}`,
    });
    revalidatePath("/equipes");
    return { success: true, id: existing.id };
  }

  if (!password || password.length < 8) {
    return { error: "8 caractères minimum pour le mot de passe d'un nouveau compte." };
  }

  const { hashPassword } = await import("@/lib/auth");
  const passwordHash = await hashPassword(password);

  const user = await prisma.user.create({
    data: {
      orgId: session.orgId,
      email: encryptDataUrl(fullEmail),
      emailHash: hashEmail(fullEmail),
      passwordHash,
      role: "RESPONSABLE",
      responsableTeams: { create: { teamId } },
    },
  });

  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "CREATE_RESPONSABLE",
    entityType: "User",
    entityId: user.id,
    details: fullEmail,
  });

  revalidatePath("/equipes");
  return { success: true, id: user.id };
}

const responsableSiteSchema = z.object({
  fullEmail: z.string().email("Email invalide"),
  password: z.string().optional().or(z.literal("")),
  siteId: z.string().min(1),
});

/**
 * Same idea as createResponsableAction, but scopes the responsable to every
 * team of a Site (present and future, via getScopedTeamIds resolving
 * ResponsableSite → Team.siteId at read time) instead of one team at a
 * time — for organizations where "responsable" maps to "runs this site",
 * not "runs this one team".
 */
export async function assignResponsableToSiteAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "ADMIN") return { error: "Action réservée à l'administrateur." };
  const parsed = responsableSiteSchema.safeParse({
    fullEmail: formData.get("email"),
    password: formData.get("password") || "",
    siteId: formData.get("siteId"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide" };
  }
  const { fullEmail, password, siteId } = parsed.data;

  const site = await prisma.site.findFirst({ where: { id: siteId, orgId: session.orgId } });
  if (!site) return { error: "Site introuvable." };

  const existing = await prisma.user.findUnique({ where: { emailHash: hashEmail(fullEmail) } });

  if (existing) {
    if (existing.orgId !== session.orgId || existing.role !== "RESPONSABLE") {
      return { error: "Cette adresse ne peut pas être utilisée pour ce responsable. Vérifiez-la ou contactez le support." };
    }
    const alreadyLinked = await prisma.responsableSite.findUnique({
      where: { userId_siteId: { userId: existing.id, siteId } },
    });
    if (alreadyLinked) return { error: "Ce responsable est déjà assigné à ce site." };

    await prisma.responsableSite.create({ data: { userId: existing.id, siteId } });
    await logAudit({
      orgId: session.orgId,
      userId: session.userId,
      action: "ASSIGN_RESPONSABLE_SITE",
      entityType: "User",
      entityId: existing.id,
      details: `${fullEmail} → ${site.name}`,
    });
    revalidatePath("/equipes");
    return { success: true, id: existing.id };
  }

  if (!password || password.length < 8) {
    return { error: "8 caractères minimum pour le mot de passe d'un nouveau compte." };
  }

  const { hashPassword } = await import("@/lib/auth");
  const passwordHash = await hashPassword(password);

  const user = await prisma.user.create({
    data: {
      orgId: session.orgId,
      email: encryptDataUrl(fullEmail),
      emailHash: hashEmail(fullEmail),
      passwordHash,
      role: "RESPONSABLE",
      responsableSites: { create: { siteId } },
    },
  });

  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "CREATE_RESPONSABLE",
    entityType: "User",
    entityId: user.id,
    details: `${fullEmail} (site: ${site.name})`,
  });

  revalidatePath("/equipes");
  return { success: true, id: user.id };
}

/**
 * Lets an admin fix a mistyped WhatsApp number — only while the employee
 * hasn't activated yet (invitationStatus EN_ATTENTE). Once they've logged
 * in once, the number is how the system recognizes them, so changing it
 * becomes a "replace this employee's phone" operation with different
 * implications and isn't allowed here.
 */
export async function updateEmployeePhoneAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "ADMIN") return { error: "Action réservée à l'administrateur." };

  const employeeId = String(formData.get("employeeId") ?? "");
  const rawPhone = String(formData.get("phone") ?? "");

  const { toE164 } = await import("@/lib/phone");
  const e164 = toE164(rawPhone);
  if (!e164) return { error: "Numéro de téléphone invalide." };

  const employee = await prisma.employee.findFirst({ where: { id: employeeId, orgId: session.orgId } });
  if (!employee) return { error: "Employé introuvable." };
  if (employee.invitationStatus === "ACTIVE") {
    return { error: "Ce numéro ne peut plus être modifié une fois la connexion WhatsApp activée." };
  }

  const phoneHash = hashPhone(e164);
  const existing = await prisma.employee.findUnique({ where: { phoneHash } });
  if (existing && existing.id !== employeeId) {
    return { error: "Impossible d'utiliser ce numéro. Vérifiez-le ou contactez le support." };
  }

  await prisma.employee.update({
    where: { id: employeeId },
    data: { phone: encryptDataUrl(e164), phoneHash },
  });

  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "UPDATE_EMPLOYEE_PHONE",
    entityType: "Employee",
    entityId: employeeId,
    details: `${employee.firstName} ${employee.lastName} → ${e164}`,
  });

  revalidatePath(`/employes/${employeeId}`);
  return { success: true };
}

export async function completeOnboardingAction() {
  const session = await requireSession();
  await prisma.organization.update({
    where: { id: session.orgId },
    data: { onboardingCompleted: true },
  });
  revalidatePath("/dashboard");
}

const MAX_PHOTO_BYTES = 3 * 1024 * 1024; // 3 MB, generous for a face photo

export async function updateEmployeePhotoAction(
  employeeId: string,
  photoDataUrl: string
): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "ADMIN") return { error: "Action réservée à l'administrateur." };

  if (!photoDataUrl.startsWith("data:image/")) {
    return { error: "Format d'image invalide." };
  }
  if (photoDataUrl.length > MAX_PHOTO_BYTES * 1.4) {
    return { error: "La photo dépasse 3 Mo. Choisissez une image plus légère." };
  }

  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, orgId: session.orgId },
  });
  if (!employee) return { error: "Employé introuvable." };

  await prisma.employee.update({
    where: { id: employeeId },
    data: { photoUrl: encryptDataUrl(photoDataUrl) },
  });

  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "UPDATE_EMPLOYEE_PHOTO",
    entityType: "Employee",
    entityId: employeeId,
  });

  revalidatePath("/employes");
  revalidatePath(`/employes/${employeeId}`);
  return { success: true };
}

/**
 * Un employé ajoute ou remplace sa propre photo de profil depuis /espace/compte.
 * Même règles de taille et de format que la version administrateur.
 */
export async function updateMyPhotoAction(photoDataUrl: string): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "EMPLOYEE" || !session.employeeId) {
    return { error: "Réservé aux comptes employé." };
  }

  // Contrôle du format et de la taille (2 Mo après compression) côté serveur.
  const check = checkProfilePhoto(photoDataUrl);
  if (!check.ok) return { error: check.error };

  if (!(await checkRateLimit("photo-update", session.employeeId, { limit: 5, windowMs: 60 * 1000 }))) {
    return { error: "Trop de modifications. Réessayez dans une minute." };
  }

  // La photo est stockée chiffrée dans le profil : la nouvelle valeur remplace l'ancienne.
  await prisma.employee.update({
    where: { id: session.employeeId },
    data: { photoUrl: encryptDataUrl(photoDataUrl) },
  });

  await logAudit({
    orgId: session.orgId,
    userId: session.userId,
    action: "profile.photo_updated",
    entityType: "Employee",
    entityId: session.employeeId,
  });

  revalidatePath("/espace/compte");
  return { success: true };
}