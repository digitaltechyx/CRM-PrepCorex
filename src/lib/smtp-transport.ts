import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { saveSentCopyViaImap } from "@/lib/imap-save-sent";

export type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
  fromName: string;
};

export function readSmtpConfigFromEnv(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD?.trim();
  if (!host || !user || !password) return null;

  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;

  return {
    host,
    port,
    secure,
    user,
    password,
    from: (process.env.SMTP_FROM || user).trim(),
    fromName: (process.env.SMTP_FROM_NAME || "Prep Services FBA").trim(),
  };
}

/** Hostinger Professional Email is powered by Titan — auth often fails on smtp.hostinger.com. */
function hostFallbacks(primaryHost: string): string[] {
  const normalized = primaryHost.toLowerCase();
  const hosts = [primaryHost];
  if (normalized === "smtp.hostinger.com") {
    hosts.push("smtp.titan.email");
  }
  return [...new Set(hosts)];
}

function createTransporter(config: SmtpConfig, host: string) {
  return nodemailer.createTransport({
    host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    auth: {
      user: config.user,
      pass: config.password,
    },
    tls: {
      rejectUnauthorized: false,
      minVersion: "TLSv1.2",
    },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  } as SMTPTransport.Options);
}

function isAuthFailure(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /535|authentication failed|invalid login|auth/i.test(message);
}

export async function sendSmtpMail(options: {
  config: SmtpConfig;
  to: string;
  cc?: string;
  replyTo?: string;
  subject: string;
  message: string;
  html?: string;
  attachments: { filename: string; content: Buffer }[];
  skipSentCopy?: boolean;
}) {
  const { config, to, cc, replyTo, subject, message, html, attachments, skipSentCopy } = options;
  const from = config.fromName
    ? `${config.fromName} <${config.from}>`
    : config.from;
  const messageId = `<crm.${Date.now()}.${Math.random()
    .toString(36)
    .slice(2, 10)}@prepservicesfba.com>`;

  let lastError: unknown;
  for (const host of hostFallbacks(config.host)) {
    const transporter = createTransporter(config, host);
    try {
      await transporter.sendMail({
        from,
        to,
        ...(cc?.trim() ? { cc: cc.trim() } : {}),
        ...(replyTo?.trim() ? { replyTo: replyTo.trim() } : {}),
        subject,
        text: message,
        ...(html ? { html } : {}),
        messageId,
        attachments,
      });

      // Hostinger/Titan often does not auto-file app SMTP sends into Sent.
      // Skip IMAP append if Message-ID already exists (avoids double Sent copies).
      let sentSaved = false;
      let sentPath: string | undefined;
      if (!skipSentCopy) {
        const sentCopy = await saveSentCopyViaImap({
          config,
          to,
          cc,
          subject,
          message,
          html,
          messageId,
          attachments,
        });
        if (!sentCopy.saved && !sentCopy.alreadyPresent) {
          console.warn("[SMTP] Sent copy not saved to Hostinger:", sentCopy.error);
        } else {
          console.log(
            `[SMTP] Sent copy ${sentCopy.alreadyPresent ? "already in" : "saved to"} IMAP: ${sentCopy.path}`
          );
        }
        sentSaved = sentCopy.saved || Boolean(sentCopy.alreadyPresent);
        sentPath = sentCopy.path;
      }

      return {
        host,
        messageId,
        sentSaved,
        sentPath,
      };
    } catch (error) {
      lastError = error;
      const hasMoreHosts = host !== hostFallbacks(config.host).at(-1);
      if (hasMoreHosts && isAuthFailure(error)) {
        console.warn(`[SMTP] Auth failed on ${host}, trying fallback host…`);
        continue;
      }
      throw error;
    } finally {
      transporter.close();
    }
  }

  throw lastError ?? new Error("Failed to send email.");
}
