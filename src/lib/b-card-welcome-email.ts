import { B_CARD_PROFILE, bCardWhatsAppUrl } from "@/lib/b-card-profile";
import { readSmtpConfigFromEnv, sendSmtpMail } from "@/lib/smtp-transport";

const PREPCOREX_WEBSITE = "https://www.prepcorex.com";
const PREPCOREX_WEBSITE_DISPLAY = "www.prepcorex.com";
const FULFILLMENT_QUOTE_URL = "https://prepservicesfba.com/free-fulfillment-audit/";

const WELCOME_SERVICES = [
  "Amazon FBA prep",
  "3PL fulfillment",
  "Warehousing and storage",
  "Inventory management",
  "Returns processing",
  "Kitting and bundling",
  "Cross docking",
  "FBM / DTC fulfillment",
] as const;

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

function connectLinks(origin: string): string {
  const cardUrl = `${origin}/b-card`;
  const iconBase = `${origin}/b-card/email`;
  const links = [
    {
      id: "linkedin",
      label: "LinkedIn",
      href: B_CARD_PROFILE.socials.find((s) => s.id === "linkedin")?.href || "",
      src: `${iconBase}/linkedin.png`,
      width: 36,
      height: 36,
    },
    {
      id: "facebook",
      label: "Facebook",
      href: B_CARD_PROFILE.socials.find((s) => s.id === "facebook")?.href || "",
      src: `${iconBase}/facebook.png`,
      width: 36,
      height: 36,
    },
    {
      id: "instagram",
      label: "Instagram",
      href: B_CARD_PROFILE.socials.find((s) => s.id === "instagram")?.href || "",
      src: `${iconBase}/instagram.png`,
      width: 36,
      height: 36,
    },
    {
      id: "tiktok",
      label: "TikTok",
      href: B_CARD_PROFILE.socials.find((s) => s.id === "tiktok")?.href || "",
      src: `${iconBase}/tiktok.png`,
      width: 36,
      height: 36,
    },
    {
      id: "whatsapp",
      label: "WhatsApp",
      href: bCardWhatsAppUrl(
        "Hi Arshad, I just shared my contact from your digital card."
      ),
      src: `${iconBase}/whatsapp.png`,
      width: 36,
      height: 36,
    },
    {
      id: "website",
      label: "Website",
      href: B_CARD_PROFILE.website,
      src: `${iconBase}/website.png`,
      width: 118,
      height: 34,
    },
    {
      id: "card",
      label: "Digital card",
      href: cardUrl,
      src: `${iconBase}/prepcorex-favicon.png`,
      width: 36,
      height: 36,
    },
  ];

  const cells = links
    .map(
      (link) =>
        `<td valign="middle" align="center" style="padding:4px 8px;"><a href="${escapeHtml(link.href)}" title="${escapeHtml(link.label)}" style="text-decoration:none;"><img src="${escapeHtml(link.src)}" alt="${escapeHtml(link.label)}" width="${link.width}" height="${link.height}" style="display:block;border:0;outline:none;text-decoration:none;" /></a></td>`
    )
    .join("");

  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr>${cells}</tr></table>`;
}

export function buildBCardWelcomeEmail(input: {
  name: string;
  origin?: string;
}): { subject: string; text: string; html: string } {
  const origin = publicOrigin(input.origin);
  const safeName = escapeHtml(firstName(input.name));
  const photoUrl = `${origin}${B_CARD_PROFILE.photoSrc}`;
  const companyLogoUrl = `${origin}${B_CARD_PROFILE.companyLogoSrc}`;
  const prepcorexLogoUrl = `${origin}${B_CARD_PROFILE.prepcorexLogoSrc}`;
  const cardUrl = `${origin}/b-card`;
  const whatsappUrl = bCardWhatsAppUrl(
    "Hi Arshad, I just shared my contact from your digital card."
  );
  const subject = "Welcome from Prep Services FBA";

  const text = [
    `Welcome, ${firstName(input.name)}`,
    "",
    "Thank you for saving my contact and for sharing yours in return. I personally read every new connection, so I wanted you to have more than a name in your phone. Here is who I am, what we do, and the easiest way to reach me whenever you need us.",
    "",
    `${B_CARD_PROFILE.name}`,
    `${B_CARD_PROFILE.title}`,
    `${B_CARD_PROFILE.company} · ${B_CARD_PROFILE.location}`,
    "Prep Services FBA LLC · New Jersey, USA. I work directly with Amazon and ecommerce sellers, including brands, wholesalers, agencies, and 3PLs, on prep, warehousing, and fulfillment, and I stay close to every account personally, from the first conversation through daily operations. Alongside the 3PL, I build the technology behind it (PrepCoreX) and develop ecommerce brands of my own, with hands on experience in product sourcing, cross border logistics, and marketplace growth.",
    "",
    "The ecosystem at a glance",
    "Prep Services FBA LLC: New Jersey 3PL for prep, warehousing & fulfillment",
    "PrepCoreX: Our own warehouse software, also available as a white label platform for 3PLs & agencies",
    "Ecommerce brands: Founder/operator of consumer brands in health, wellness & snacks",
    "Sourcing & logistics: US and China sourcing and cross border supply chain experience",
    "",
    "Prep Services FBA powered by PrepCoreX",
    "What we do for sellers. We receive, inspect, label, kit, bundle, store, and ship your inventory, so you can keep stock moving without running a warehouse yourself.",
    `Services: ${WELCOME_SERVICES.join(", ")}`,
    "",
    "The difference is PrepCoreX. Most prep centers run on spreadsheets and chat threads. Ours runs on the warehouse platform we built ourselves:",
    "- Live inventory and order visibility in your own client portal",
    "- Every carton checked in, counted, and tracked unit by unit",
    "- Photo evidence and status updates as work happens",
    "- Shipments, returns, and removals managed in one system",
    "- For 3PLs and agencies, PrepCoreX is also available as a white label platform. Your logo, your colors, your domain. Your clients see you, never us.",
    "",
    "You get a real warehouse team on the floor in New Jersey, and real software watching every unit. That is what Partner Behind Your Fulfillment means in practice.",
    "",
    "No pitch, no pressure. If you ever need prep, storage, fulfillment, or a better system to run it on, message me directly. I reply personally.",
    `WhatsApp: ${whatsappUrl}`,
    `Digital card: ${cardUrl}`,
    `Quote: ${FULFILLMENT_QUOTE_URL}`,
    "",
    "Follow and connect:",
    `LinkedIn: ${B_CARD_PROFILE.socials.find((s) => s.id === "linkedin")?.href}`,
    `Facebook: ${B_CARD_PROFILE.socials.find((s) => s.id === "facebook")?.href}`,
    `Instagram: ${B_CARD_PROFILE.socials.find((s) => s.id === "instagram")?.href}`,
    `TikTok: ${B_CARD_PROFILE.socials.find((s) => s.id === "tiktok")?.href}`,
    `Website: ${B_CARD_PROFILE.website}`,
    `WeChat: ${B_CARD_PROFILE.wechatDisplayName}. Open the digital card and tap WeChat to save the QR, then scan it in WeChat.`,
    "",
    "Looking forward to staying in touch,",
    B_CARD_PROFILE.name,
    `${B_CARD_PROFILE.title}, ${B_CARD_PROFILE.company}`,
    `Email: ${B_CARD_PROFILE.email}`,
    `Phone: ${B_CARD_PROFILE.phoneDisplay}`,
    `Website: ${B_CARD_PROFILE.websiteDisplay}`,
    `PrepCoreX: ${PREPCOREX_WEBSITE_DISPLAY}`,
    "",
    "P.S. Selling on Amazon or Walmart and prepping everything yourself? Send me your monthly volume on WhatsApp and I will tell you honestly, in numbers, whether we can save you time and money. No obligation.",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#FFF7EE;font-family:Arial,Helvetica,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Welcome, ${safeName}. Thank you for sharing your contact from my digital card.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#FFF7EE" style="background:#FFF7EE;">
    <tr>
      <td align="center" style="padding:24px 12px;">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="background:#ffffff;max-width:600px;width:100%;border-radius:18px;overflow:hidden;">
          <tr>
            <td style="padding:24px 32px 16px 32px;border-bottom:4px solid #FF8A00;background:#ffffff;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td valign="middle" align="left">
                    <img src="${companyLogoUrl}" alt="${escapeHtml(B_CARD_PROFILE.company)}" width="140" height="40" style="display:block;width:140px;height:40px;max-width:140px;max-height:40px;" />
                  </td>
                  <td valign="middle" align="right">
                    <img src="${prepcorexLogoUrl}" alt="PrepCoreX" width="191" height="40" style="display:block;margin-left:auto;width:191px;height:40px;max-width:191px;max-height:40px;" />
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:28px 32px 0 32px;">
              <h1 style="margin:0 0 12px 0;font-size:26px;line-height:1.25;color:#2E1A0D;">Welcome, ${safeName}</h1>
              <p style="margin:0;font-size:16px;line-height:1.6;color:#333333;">Thank you for saving my contact and for sharing yours in return. I personally read every new connection, so I wanted you to have more than a name in your phone. Here is who I am, what we do, and the easiest way to reach me whenever you need us.</p>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 32px 0 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="120" valign="top">
                    <img src="${photoUrl}" alt="${escapeHtml(B_CARD_PROFILE.name)}" width="104" height="104" style="border-radius:50%;display:block;border:3px solid #FF8A00;" />
                  </td>
                  <td valign="top" style="padding-left:8px;">
                    <p style="margin:0;font-size:19px;color:#2E1A0D;"><strong>${escapeHtml(B_CARD_PROFILE.name)}</strong></p>
                    <p style="margin:2px 0 10px 0;font-size:14px;color:#FF8A00;"><strong>${escapeHtml(B_CARD_PROFILE.title)}</strong></p>
                    <p style="margin:0;font-size:15px;line-height:1.6;color:#333333;">Prep Services FBA LLC · New Jersey, USA. I work directly with Amazon and ecommerce sellers, including brands, wholesalers, agencies, and 3PLs, on prep, warehousing, and fulfillment, and I stay close to every account personally, from the first conversation through daily operations. Alongside the 3PL, I build the technology behind it (PrepCoreX) and develop ecommerce brands of my own, with hands on experience in product sourcing, cross border logistics, and marketplace growth.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 32px 0 32px;">
              <h2 style="margin:0 0 10px 0;font-size:18px;color:#7A3E1C;">The ecosystem at a glance</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#FFF7EE" style="background:#FFF7EE;border-radius:14px;">
                <tr>
                  <td style="padding:16px 18px;font-size:15px;line-height:1.7;color:#333333;">
                    <strong>Prep Services FBA LLC</strong>: New Jersey 3PL for prep, warehousing &amp; fulfillment<br />
                    <strong>PrepCoreX</strong>: Our own warehouse software, also available as a white label platform for 3PLs &amp; agencies<br />
                    <strong>Ecommerce brands</strong>: Founder/operator of consumer brands in health, wellness &amp; snacks<br />
                    <strong>Sourcing &amp; logistics</strong>: US and China sourcing and cross border supply chain experience
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 32px 0 32px;">
              <h2 style="margin:0 0 10px 0;font-size:20px;color:#2E1A0D;">Prep Services FBA powered by PrepCoreX</h2>
              <p style="margin:0 0 12px 0;font-size:16px;line-height:1.6;color:#333333;"><strong>What we do for sellers.</strong> We receive, inspect, label, kit, bundle, store, and ship your inventory, so you can keep stock moving without running a warehouse yourself.</p>
              <p style="margin:0 0 16px 0;">
                ${WELCOME_SERVICES.map((service) => `<span style="display:inline-block;background:#FFF1E0;color:#B35A00;border-radius:16px;padding:6px 12px;font-size:13px;margin:0 6px 8px 0;">${escapeHtml(service)}</span>`).join("")}
              </p>
              <p style="margin:0 0 8px 0;font-size:16px;line-height:1.6;color:#333333;"><strong>The difference is PrepCoreX.</strong> Most prep centers run on spreadsheets and chat threads. Ours runs on the warehouse platform we built ourselves:</p>
              <ul style="margin:0 0 12px 0;padding-left:20px;font-size:15px;line-height:1.7;color:#333333;">
                <li>Live inventory and order visibility in your own client portal</li>
                <li>Every carton checked in, counted, and tracked unit by unit</li>
                <li>Photo evidence and status updates as work happens</li>
                <li>Shipments, returns, and removals managed in one system</li>
                <li>For 3PLs and agencies, PrepCoreX is also available as a white label platform. Your logo, your colors, your domain. Your clients see you, never us.</li>
              </ul>
              <p style="margin:0;font-size:16px;line-height:1.6;color:#333333;">You get a real warehouse team on the floor in New Jersey, and real software watching every unit. That is what <em>Partner Behind Your Fulfillment</em> means in practice.</p>
            </td>
          </tr>

          <tr>
            <td style="padding:28px 32px 0 32px;" align="center">
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#333333;">No pitch, no pressure. If you ever need prep, storage, fulfillment, or a better system to run it on, message me directly. I reply personally.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto;">
                <tr>
                  <td align="center" style="padding:0 6px 10px 6px;">
                    <a href="${whatsappUrl}" style="display:inline-block;background:#25D366;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:13px 26px;border-radius:8px;">Chat on WhatsApp</a>
                  </td>
                  <td align="center" style="padding:0 6px 10px 6px;">
                    <a href="${cardUrl}" style="display:inline-block;background:#FF8A00;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:13px 26px;border-radius:8px;">Open digital card</a>
                  </td>
                </tr>
              </table>
              <p style="margin:4px 0 0 0;font-size:14px;"><a href="${FULFILLMENT_QUOTE_URL}" style="color:#7A3E1C;">Get a fulfillment quote at ${escapeHtml(B_CARD_PROFILE.websiteDisplay)}</a></p>
            </td>
          </tr>

          <tr>
            <td style="padding:28px 32px 0 32px;">
              <h2 style="margin:0 0 10px 0;font-size:18px;color:#7A3E1C;">Follow and connect</h2>
              <div style="margin:0 0 10px 0;">${connectLinks(origin)}</div>
              <p style="margin:0 0 18px 0;font-size:14px;color:#666666;">WeChat: ${escapeHtml(B_CARD_PROFILE.wechatDisplayName)}. Open the digital card and tap WeChat to save the QR, then scan it in WeChat.</p>
              <p style="margin:0 0 4px 0;font-size:16px;color:#333333;">Looking forward to staying in touch,</p>
              <p style="margin:0;font-size:16px;color:#2E1A0D;"><strong>${escapeHtml(B_CARD_PROFILE.name)}</strong><br /><span style="font-size:14px;color:#555555;">${escapeHtml(B_CARD_PROFILE.title)}, ${escapeHtml(B_CARD_PROFILE.company)}<br /><strong>Email:</strong> <a href="mailto:${B_CARD_PROFILE.email}" style="color:#555555;text-decoration:none;">${escapeHtml(B_CARD_PROFILE.email)}</a><br /><strong>Phone:</strong> ${escapeHtml(B_CARD_PROFILE.phoneDisplay)}<br /><strong>Website:</strong> <a href="${B_CARD_PROFILE.website}" style="color:#555555;text-decoration:none;">${escapeHtml(B_CARD_PROFILE.websiteDisplay)}</a><br /><strong>PrepCoreX:</strong> <a href="${PREPCOREX_WEBSITE}" style="color:#555555;text-decoration:none;">${PREPCOREX_WEBSITE_DISPLAY}</a></span></p>
              <p style="margin:16px 0 0 0;font-size:14px;line-height:1.6;color:#555555;"><strong>P.S.</strong> Selling on Amazon or Walmart and prepping everything yourself? Send me your monthly volume on WhatsApp and I will tell you honestly, in numbers, whether we can save you time and money. No obligation.</p>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 32px 28px 32px;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#999999;border-top:1px solid #eeeeee;padding-top:14px;">${escapeHtml(B_CARD_PROFILE.company)} · ${escapeHtml(B_CARD_PROFILE.location)} · You received this email because you shared your contact via ${escapeHtml(B_CARD_PROFILE.name)}'s digital business card.</p>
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
