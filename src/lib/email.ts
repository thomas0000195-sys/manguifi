import { Resend } from "resend";

const FROM = process.env.EMAIL_FROM ?? "Manguifi <onboarding@resend.dev>";

function getAppUrl() {
  return process.env.APP_URL ?? "http://localhost:3000";
}

function getResendClient() {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  return new Resend(key);
}

/** Résumé de la plateforme envoyé au fondateur (texte seul, sans donnée personnelle). */
export async function sendFounderSummaryEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!isPlausibleEmail(to)) return false;
  const resend = getResendClient();
  if (!resend) return false;
  const html = "<pre style=\"font-family:Arial,sans-serif;white-space:pre-wrap\">" + escapeHtml(text) + "</pre>";
  try {
    const { error } = await resend.emails.send({ from: FROM, to, subject: oneLine(subject).slice(0, 200), html });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Avertit l'équipe Manguifi qu'un ticket a été ouvert. Le contenu du ticket
 * n'est pas envoyé par e-mail : seulement le nom de l'entreprise et le sujet.
 */
export async function sendSupportTicketEmail(params: { orgName: string; subject: string; priority: string }): Promise<boolean> {
  const to = process.env.SUPPORT_EMAIL ?? "contact@manguifi.tech";
  if (!isPlausibleEmail(to)) return false;
  const resend = getResendClient();
  if (!resend) return false;
  const subject = oneLine(`[Ticket ${params.priority}] ${params.orgName} : ${params.subject}`).slice(0, 200);
  const html = `<p>Nouveau ticket de support.</p><p><strong>Entreprise :</strong> ${escapeHtml(params.orgName)}</p><p><strong>Sujet :</strong> ${escapeHtml(params.subject)}</p><p>Consultez la console pour le détail.</p>`;
  try {
    const { error } = await resend.emails.send({ from: FROM, to, subject, html });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Rappel d'échéance à l'administrateur d'une entreprise : fin d'essai ou fin de
 * période d'abonnement. Retourne false sans lever d'erreur si l'envoi échoue.
 */
export async function sendSubscriptionReminderEmail(
  to: string,
  params: { orgName: string; daysLeft: number; kind: "essai" | "abonnement" }
): Promise<boolean> {
  if (!isPlausibleEmail(to)) return false;
  const resend = getResendClient();
  if (!resend) return false;

  const when = params.daysLeft === 1 ? "demain" : `dans ${params.daysLeft} jours`;
  const subject = oneLine(
    params.kind === "essai"
      ? `Votre essai Manguifi se termine ${when}`
      : `Votre abonnement Manguifi arrive à échéance ${when}`
  );
  const html = `
    <div style="font-family: Arial, sans-serif; color: #0b1a36; max-width: 560px;">
      <p>Bonjour,</p>
      <p>${escapeHtml(params.kind === "essai" ? "La période d'essai" : "La période d'abonnement")} de <strong>${escapeHtml(params.orgName)}</strong> se termine ${escapeHtml(when)}.</p>
      <p>Pour continuer à pointer sans interruption, contactez Manguifi avant cette date : <a href="mailto:contact@manguifi.tech">contact@manguifi.tech</a>.</p>
      <p style="color:#6b7280;font-size:12px">Manguifi, pointage par QR code et GPS.</p>
    </div>`;

  try {
    const { error } = await resend.emails.send({ from: FROM, to, subject, html });
    return !error;
  } catch {
    return false;
  }
}

/** Échappe une valeur insérée dans le HTML d'un email (texte et attributs). */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Une seule ligne, sans caractères de contrôle : pour les sujets et en-têtes. */
function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Contrôle volontairement simple : refuse tout ce qui peut casser un en-tête ou un attribut HTML. */
export function isPlausibleEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(value);
}

/**
 * Sends the password-reset email via Resend. Returns false (without
 * throwing) if RESEND_API_KEY isn't configured or the send fails — callers
 * must treat that as "email not delivered" and act accordingly (in dev we
 * fall back to showing the link on-screen; in production we must not).
 */
export async function sendPasswordResetEmail(to: string, rawToken: string) {
  if (!isPlausibleEmail(to)) return false;
  const resend = getResendClient();
  if (!resend) return false;

  const resetUrl = `${getAppUrl()}/reinitialiser-mot-de-passe?token=${rawToken}`;

  try {
    const { error } = await resend.emails.send({
      from: FROM,
      to,
      subject: "Réinitialisez votre mot de passe Manguifi",
      html: `
        <div style="font-family: -apple-system, Segoe UI, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #0b1324;">
          <div style="background: #0b1a36; padding: 20px 24px; border-radius: 14px 14px 0 0;">
            <span style="color: #fff; font-weight: 700; font-size: 17px;">Manguifi</span>
          </div>
          <div style="border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 14px 14px; padding: 28px 24px;">
            <h1 style="font-size: 18px; margin: 0 0 12px;">Réinitialisation de mot de passe</h1>
            <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 20px;">
              Une demande de réinitialisation de mot de passe a été effectuée pour votre compte Manguifi.
              Si vous êtes à l'origine de cette demande, cliquez sur le bouton ci-dessous. Ce lien expire dans 30 minutes.
            </p>
            <a href="${resetUrl}" style="display: inline-block; background: #0b1a36; color: #fff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 10px;">
              Réinitialiser mon mot de passe
            </a>
            <p style="font-size: 12.5px; color: #64748b; margin-top: 24px;">
              Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet email — votre mot de passe restera inchangé.
            </p>
          </div>
        </div>
      `,
    });
    if (error) {
      console.error("Resend error:", error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("Failed to send password reset email:", err);
    return false;
  }
}

/**
 * One-time login code for employees whose organization uses the email
 * auth channel (Organization.authChannel === "EMAIL") instead of WhatsApp.
 * Same delivery mechanism (Resend) as the password reset email above, but a
 * distinct, non-technical template aimed at a first-time employee user.
 *
 * PILOT-ONLY REDIRECT: while the Resend account has no verified sending
 * domain, it can only deliver to the account owner's own address — every
 * other recipient is rejected outright. Setting EMAIL_OTP_TEST_OVERRIDE_TO
 * reroutes every employee OTP email to that one inbox instead, with the
 * real intended recipient named in the subject/body, so an admin can
 * relay the code by hand during a pilot. Remove the env var once a domain
 * is verified — this must never run in real production.
 */
export async function sendEmployeeOtpEmail(to: string, code: string) {
  if (!isPlausibleEmail(to)) return false;
  const resend = getResendClient();
  if (!resend) return false;

  const overrideTo = process.env.EMAIL_OTP_TEST_OVERRIDE_TO;
  const actualTo = overrideTo || to;
  const subject = overrideTo
    ? `${code} — code pour ${oneLine(to)} (relais pilote)`
    : `${code} — votre code de connexion Manguifi`;

  try {
    const { error } = await resend.emails.send({
      from: FROM,
      to: actualTo,
      subject,
      html: `
        <div style="font-family: -apple-system, Segoe UI, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #0b1324;">
          <div style="background: #0b1a36; padding: 20px 24px; border-radius: 14px 14px 0 0;">
            <span style="color: #fff; font-weight: 700; font-size: 17px;">Manguifi</span>
          </div>
          <div style="border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 14px 14px; padding: 28px 24px;">
            <h1 style="font-size: 18px; margin: 0 0 12px;">Votre code de connexion</h1>
            ${
              overrideTo
                ? `<p style="font-size: 13px; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 8px; padding: 10px 14px; color: #9a3412; margin: 0 0 16px;">
                    Relais pilote — ce code est destiné à <strong>${escapeHtml(to)}</strong>. Communiquez-le à cette personne.
                  </p>`
                : ""
            }
            <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 20px;">
              Entrez ce code dans l'application pour vous connecter à votre espace employé. Il expire dans 10 minutes.
            </p>
            <div style="background: #f1f5f9; border-radius: 10px; padding: 16px; text-align: center; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #0b1a36;">
              ${escapeHtml(code)}
            </div>
            <p style="font-size: 12.5px; color: #64748b; margin-top: 24px;">
              Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet email.
            </p>
          </div>
        </div>
      `,
    });
    if (error) {
      console.error("Resend error:", error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("Failed to send employee OTP email:", err);
    return false;
  }
}

/**
 * Sent once, when an admin first creates an employee profile in an
 * organization using the email auth channel — tells a non-technical
 * first-time user where to go and what to expect (a code, not a password).
 */
export async function sendEmployeeInvitationEmail(to: string, orgName: string, firstName: string) {
  if (!isPlausibleEmail(to)) return false;
  const resend = getResendClient();
  if (!resend) return false;

  const loginUrl = `${getAppUrl()}/connexion-employe`;
  const overrideTo = process.env.EMAIL_OTP_TEST_OVERRIDE_TO;
  const actualTo = overrideTo || to;
  const subject = overrideTo
    ? `Invitation pour ${oneLine(to)} (relais pilote) — ${oneLine(orgName)}`
    : `Bienvenue sur Manguifi — ${oneLine(orgName)}`;

  try {
    const { error } = await resend.emails.send({
      from: FROM,
      to: actualTo,
      subject,
      html: `
        <div style="font-family: -apple-system, Segoe UI, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #0b1324;">
          <div style="background: #0b1a36; padding: 20px 24px; border-radius: 14px 14px 0 0;">
            <span style="color: #fff; font-weight: 700; font-size: 17px;">Manguifi</span>
          </div>
          <div style="border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 14px 14px; padding: 28px 24px;">
            <h1 style="font-size: 18px; margin: 0 0 12px;">Bonjour ${escapeHtml(firstName)},</h1>
            ${
              overrideTo
                ? `<p style="font-size: 13px; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 8px; padding: 10px 14px; color: #9a3412; margin: 0 0 16px;">
                    Relais pilote — cette invitation est destinée à <strong>${escapeHtml(to)}</strong>.
                  </p>`
                : ""
            }
            <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 16px;">
              <strong>${escapeHtml(orgName)}</strong> vous a ajouté sur Manguifi, l'application utilisée pour votre pointage.
              Vous n'avez pas besoin de créer de mot de passe : à chaque connexion, un code à usage unique vous sera envoyé par email.
            </p>
            <a href="${loginUrl}" style="display: inline-block; background: #0b1a36; color: #fff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 10px;">
              Se connecter
            </a>
            <p style="font-size: 12.5px; color: #64748b; margin-top: 24px;">
              Utilisez cette adresse email pour vous connecter. Un code vous sera envoyé à chaque fois.
            </p>
          </div>
        </div>
      `,
    });
    if (error) {
      console.error("Resend error:", error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("Failed to send employee invitation email:", err);
    return false;
  }
}
