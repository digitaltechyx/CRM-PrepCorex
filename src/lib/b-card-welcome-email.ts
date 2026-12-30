import { B_CARD_PROFILE, bCardWhatsAppUrl } from "@/lib/b-card-profile";
import { readSmtpConfigFromEnv, sendSmtpMail } from "@/lib/smtp-transport";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || "there";
}

function publicOrigin(origin?: string): string {
  const fromArg = String(origin || "").trim().replace(/\/$/, "");
  if (fromArg) return fromArg;
  return "https://crm.prepservicesfba.com";
}

function socialButtons(origin: string): string {
  const links = [
    ...B_CARD_PROFILE.socials,
    { id: "whatsapp", label: "WhatsApp", href: bCardWhatsAppUrl() },
    { id: "website", label: "Website", href: B_CARD_PROFILE.website },
    { id: "card", label: "Digital card", href: `${origin}/b-card` },
  ];

  return links
    .map(
      (link) => `
        <td style="padding:4px;">
          <a href="${escapeHtml(link.href)}" style="display:inline-block;padding:10px 14px;border-radius:999px;background:#111827;color:#ffffff;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.02em;">
            ${escapeHtml(link.label)}
          </a>
        </td>`
    )
    .join("");
}

export function buildBCardWelcomeEmail(input: {
  name: string;
  origin?: string;
}): { subject: string; text: string; html: string } {
  const origin = publicOrigin(input.origin);
  const safeName = escapeHtml(firstName(input.name));
  const photoUrl = `${origin}${B_CARD_PROFILE.photoSrc}`;
  const logoUrl = `${origin}${B_CARD_PROFILE.companyLogoSrc}`;
  const cardUrl = `${origin}/b-card`;
  const whatsappUrl = bCardWhatsAppUrl(
    `Hi Arshad, I just shared my contact from your digital card.`
  );
  const subject = `Welcome to ${B_CARD_PROFILE.company}`;

  const text = [
    `Hi ${firstName(input.name)},`,
    "",
    `Thank you for connecting through ${B_CARD_PROFILE.name}'s digital business card.`,
    "",
    `About ${B_CARD_PROFILE.name}`,
    B_CARD_PROFILE.aboutArshad,
    `${B_CARD_PROFILE.title} · ${B_CARD_PROFILE.company}`,
    "",
    `About ${B_CARD_PROFILE.company}`,
    B_CARD_PROFILE.aboutCompany,
    `Services: ${B_CARD_PROFILE.services.join(", ")}`,
    "",
    "Connect with us:",
    `Digital card: ${cardUrl}`,
    `WhatsApp: ${whatsappUrl}`,
    `WeChat: ${B_CARD_PROFILE.wechatDisplayName} (scan the QR on the digital card)`,
    `LinkedIn: ${B_CARD_PROFILE.socials.find((s) => s.id === "linkedin")?.href}`,
    `Facebook: ${B_CARD_PROFILE.socials.find((s) => s.id === "facebook")?.href}`,
    `Instagram: ${B_CARD_PROFILE.socials.find((s) => s.id === "instagram")?.href}`,
    `TikTok: ${B_CARD_PROFILE.socials.find((s) => s.id === "tiktok")?.href}`,
    `Website: ${B_CARD_PROFILE.website}`,
    `Email: ${B_CARD_PROFILE.email}`,
    `Phone: ${B_CARD_PROFILE.phoneDisplay}`,
    "",
    `${B_CARD_PROFILE.name}`,
    B_CARD_PROFILE.company,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#0f172a;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0f172a;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border-radius:24px;overflow:hidden;">
            <tr>
              <td style="background:linear-gradient(135deg,#ff7a2f 0%,#ff4d12 55%,#e03d00 100%);padding:28px 28px 22px;text-align:center;">
                <img src="${logoUrl}" alt="${escapeHtml(B_CARD_PROFILE.company)}" width="168" style="display:block;margin:0 auto 16px;max-width:168px;height:auto;" />
                <p style="margin:0;color:#fff7ed;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;font-weight:700;">Digital business card</p>
                <h1 style="margin:10px 0 0;color:#ffffff;font-size:28px;line-height:1.2;">Welcome, ${safeName}</h1>
                <p style="margin:10px 0 0;color:#ffedd5;font-size:14px;">${escapeHtml(B_CARD_PROFILE.tagline)}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td width="92" valign="top">
                      <img src="${photoUrl}" alt="${escapeHtml(B_CARD_PROFILE.name)}" width="80" height="80" style="display:block;border-radius:999px;object-fit:cover;" />
                    </td>
                    <td valign="middle" style="padding-left:12px;">
                      <p style="margin:0;font-size:20px;font-weight:700;color:#0f172a;">${escapeHtml(B_CARD_PROFILE.name)}</p>
                      <p style="margin:4px 0 0;color:#ff4d12;font-size:13px;font-weight:700;">${escapeHtml(B_CARD_PROFILE.title)}</p>
                      <p style="margin:4px 0 0;color:#64748b;font-size:13px;">${escapeHtml(B_CARD_PROFILE.company)} · ${escapeHtml(B_CARD_PROFILE.location)}</p>
                    </td>
                  </tr>
                </table>

                <p style="margin:22px 0 0;font-size:15px;line-height:1.7;color:#334155;">
                  Thank you for sharing your contact. We saved your details and wanted to send a proper hello, with the easiest ways to reach Arshad and the Prep Services FBA team.
                </p>

                <h2 style="margin:26px 0 8px;font-size:16px;color:#0f172a;">About Arshad Iqbal</h2>
                <p style="margin:0;font-size:14px;line-height:1.7;color:#475569;">${escapeHtml(B_CARD_PROFILE.aboutArshad)}</p>

                <h2 style="margin:26px 0 8px;font-size:16px;color:#0f172a;">About ${escapeHtml(B_CARD_PROFILE.company)}</h2>
                <p style="margin:0;font-size:14px;line-height:1.7;color:#475569;">${escapeHtml(B_CARD_PROFILE.aboutCompany)}</p>
                <p style="margin:12px 0 0;font-size:13px;line-height:1.8;color:#0f172a;">
                  ${B_CARD_PROFILE.services.map((service) => `<span style="display:inline-block;margin:0 6px 6px 0;padding:6px 10px;border-radius:999px;background:#fff7ed;color:#c2410c;font-weight:700;">${escapeHtml(service)}</span>`).join("")}
                </p>

                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0 8px;">
                  <tr>
                    <td style="padding-right:8px;">
                      <a href="${whatsappUrl}" style="display:inline-block;padding:12px 16px;border-radius:12px;background:#25D366;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;">Chat on WhatsApp</a>
                    </td>
                    <td>
                      <a href="${cardUrl}" style="display:inline-block;padding:12px 16px;border-radius:12px;background:#ff4d12;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;">Open digital card</a>
                    </td>
                  </tr>
                </table>

                <h2 style="margin:26px 0 10px;font-size:16px;color:#0f172a;">Follow and connect</h2>
                <table role="presentation" cellspacing="0" cellpadding="0">
                  <tr>
                    ${socialButtons(origin)}
                  </tr>
                </table>
                <p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#64748b;">
                  WeChat: ${escapeHtml(B_CARD_PROFILE.wechatDisplayName)}. Open the digital card and tap WeChat to save the QR, then scan it in WeChat.
                </p>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:24px;background:#f8fafc;border-radius:16px;">
                  <tr>
                    <td style="padding:16px 18px;font-size:13px;line-height:1.8;color:#334155;">
                      <strong>Phone:</strong> <a href="tel:${B_CARD_PROFILE.phoneE164}" style="color:#0f172a;text-decoration:none;">${escapeHtml(B_CARD_PROFILE.phoneDisplay)}</a><br />
                      <strong>Email:</strong> <a href="mailto:${B_CARD_PROFILE.email}" style="color:#0f172a;text-decoration:none;">${escapeHtml(B_CARD_PROFILE.email)}</a><br />
                      <strong>Website:</strong> <a href="${B_CARD_PROFILE.website}" style="color:#0f172a;text-decoration:none;">${escapeHtml(B_CARD_PROFILE.websiteDisplay)}</a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px 24px;background:#111827;color:#cbd5e1;font-size:12px;line-height:1.6;text-align:center;">
                ${escapeHtml(B_CARD_PROFILE.company)} · ${escapeHtml(B_CARD_PROFILE.location)}<br />
                You received this because you shared your contact on Arshad Iqbal's digital card.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

export async function sendBCardWelcomeEmail(input: {
  to: string;
  name: string;
  origin?: string;
}): Promise<{ sent: boolean; error?: string }> {
  const to = input.to.trim().toLowerCase();
  if (!to || !to.includes("@")) {
    return { sent: false, error: "No email address." };
  }

  const smtpConfig = readSmtpConfigFromEnv();
  if (!smtpConfig) {
    return { sent: false, error: "SMTP credentials are not configured." };
  }

  const content = buildBCardWelcomeEmail({ name: input.name, origin: input.origin });
  try {
    await sendSmtpMail({
      config: smtpConfig,
      to,
      replyTo: B_CARD_PROFILE.email,
      subject: content.subject,
      message: content.text,
      html: content.html,
      attachments: [],
      skipSentCopy: true,
    });
    return { sent: true };
  } catch (err: unknown) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : "Could not send welcome email.",
    };
  }
}
