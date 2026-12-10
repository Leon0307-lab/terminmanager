import "server-only";
import { renderTemplate } from "../templates";
import { appointmentUrl, buildSlipPdf, type PdfContext } from "../pdf";
import { formatDateLongDe, utcMsToZoned } from "../time";
import type { Appointment, TemplateKey, WaitlistEntry } from "../types";
import { appUrl, getBusiness, getCalendar, getTemplate } from "./settings";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function htmlBody(text: string, businessName: string): string {
  const linked = escapeHtml(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#1656f0">$1</a>');
  return `<!doctype html><html lang="de"><body style="margin:0;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#0b1220">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:12px;overflow:hidden">
<tr><td style="padding:20px 28px;border-bottom:3px solid #1656f0"><img src="${appUrl()}/logo.png" alt="${escapeHtml(businessName)}" height="64" style="height:64px;width:auto"></td></tr>
<tr><td style="padding:24px 28px;font-size:15px;line-height:1.55;white-space:pre-wrap">${linked}</td></tr>
<tr><td style="padding:14px 28px;background:#f3f6fb;font-size:12px;color:#66707a">${escapeHtml(businessName)}</td></tr>
</table></td></tr></table></body></html>`;
}

export interface MailResult {
  sent: boolean;
  skipped?: string;
  error?: string;
}

interface Attachment {
  filename: string;
  content: Uint8Array;
}

export async function sendMail(opts: { to: string; subject: string; text: string; businessName: string; attachments?: Attachment[] }): Promise<MailResult> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from) return { sent: false, skipped: "RESEND_API_KEY oder MAIL_FROM nicht gesetzt" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [opts.to],
        reply_to: process.env.MAIL_REPLY_TO || undefined,
        subject: opts.subject,
        text: opts.text,
        html: htmlBody(opts.text, opts.businessName),
        attachments: opts.attachments?.map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString("base64") })),
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("Resend-Fehler", res.status, detail);
      return { sent: false, error: `Resend ${res.status}` };
    }
    return { sent: true };
  } catch (e) {
    console.error("E-Mail-Versand fehlgeschlagen", e);
    return { sent: false, error: "Netzwerkfehler beim E-Mail-Versand" };
  }
}

export async function pdfContext(): Promise<PdfContext> {
  const business = await getBusiness();
  return { business, appUrl: appUrl(), tz: "Europe/Berlin" };
}

/** Sendet Bestätigung, Änderung oder Absage; schlägt der Versand fehl, bleibt der Termin trotzdem bestehen. */
export async function notifyAppointment(kind: Exclude<TemplateKey, "waitlist">, a: Appointment, calendarSlug?: string): Promise<MailResult> {
  if (!a.email) return { sent: false, skipped: "keine E-Mail-Adresse" };
  const ctx = await pdfContext();
  const tpl = await getTemplate(kind);
  const cal = await getCalendar(a.calendarId).catch(() => null);
  const s = utcMsToZoned(a.startMs, ctx.tz);
  const e = utcMsToZoned(a.endMs, ctx.tz);
  const slug = calendarSlug ?? cal?.slug ?? "";
  const vars: Record<string, string> = {
    vorname: a.firstName,
    nachname: a.lastName,
    datum: formatDateLongDe(s.date),
    uhrzeit: `${s.time} – ${e.time}`,
    dauer: String(a.durationMin),
    terminart: a.typeName || a.title,
    termin_id: a.id,
    anliegen: a.reason,
    link: appointmentUrl(ctx, a),
    buchungslink: slug ? `${ctx.appUrl}/buchen?k=${slug}` : ctx.appUrl,
    firma: ctx.business.businessName,
    adresse: ctx.business.address,
    telefon: ctx.business.phone ? `Tel. ${ctx.business.phone}` : "",
  };
  const attachments: Attachment[] = [];
  if (kind !== "cancel") {
    attachments.push({ filename: `Terminbestaetigung-${a.id}.pdf`, content: await buildSlipPdf([a], { ...ctx, calendars: cal ? { [cal.id]: cal } : undefined }) });
  }
  return sendMail({
    to: a.email,
    subject: renderTemplate(tpl.subject, vars),
    text: renderTemplate(tpl.body, vars),
    businessName: ctx.business.businessName,
    attachments,
  });
}

export async function notifyWaitlist(w: WaitlistEntry, calendarSlug: string): Promise<MailResult> {
  const ctx = await pdfContext();
  const tpl = await getTemplate("waitlist");
  const vars: Record<string, string> = {
    vorname: w.firstName,
    nachname: w.lastName,
    terminart: w.typeName,
    buchungslink: `${ctx.appUrl}/buchen?k=${calendarSlug}`,
    firma: ctx.business.businessName,
    telefon: ctx.business.phone ? `Tel. ${ctx.business.phone}` : "",
  };
  return sendMail({ to: w.email, subject: renderTemplate(tpl.subject, vars), text: renderTemplate(tpl.body, vars), businessName: ctx.business.businessName });
}
