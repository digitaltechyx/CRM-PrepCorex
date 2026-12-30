import QRCode from "qrcode";
import { B_CARD_PROFILE, bCardWhatsAppUrl, buildBCardVCard } from "@/lib/b-card-profile";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function toDataUrl(src: string): Promise<string> {
  const res = await fetch(src);
  if (!res.ok) throw new Error(`Could not load ${src}`);
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Could not read ${src}`));
    reader.readAsDataURL(blob);
  });
}

export async function buildOfflineBCardHtml(cardUrl: string): Promise<string> {
  const [photo, badge, logo, wechatQr, cardQr] = await Promise.all([
    toDataUrl(B_CARD_PROFILE.photoSrc),
    toDataUrl(B_CARD_PROFILE.heroBadgeSrc),
    toDataUrl(B_CARD_PROFILE.companyLogoSrc),
    toDataUrl(B_CARD_PROFILE.wechatQrSrc),
    QRCode.toDataURL(cardUrl, {
      width: 280,
      margin: 1,
      color: { dark: "#0b1220", light: "#ffffff" },
    }),
  ]);

  const vcardHref = `data:text/vcard;charset=utf-8,${encodeURIComponent(buildBCardVCard())}`;
  const socials = [
    ...B_CARD_PROFILE.socials,
    { id: "whatsapp", label: "WhatsApp", href: bCardWhatsAppUrl() },
    { id: "website", label: "Website", href: B_CARD_PROFILE.website },
  ]
    .map(
      (item) =>
        `<a href="${escapeHtml(item.href)}" style="display:inline-block;margin:4px;padding:10px 14px;border-radius:999px;background:#111827;color:#fff;text-decoration:none;font-size:13px;font-weight:700;">${escapeHtml(item.label)}</a>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(B_CARD_PROFILE.name)} · Digital Card</title>
    <style>
      body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #1a120c; color: #0f172a; }
      .wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px 12px; }
      .card { width: 100%; max-width: 420px; background: #fff; border-radius: 28px; overflow: hidden; box-shadow: 0 30px 80px -20px rgba(0,0,0,.55); }
      .hero { background: linear-gradient(135deg,#ff7a2f,#ff4d12 55%,#e03d00); padding: 24px 20px 48px; text-align: center; }
      .hero img { width: 92%; max-width: 340px; height: auto; }
      .body { padding: 0 22px 24px; text-align: center; margin-top: -36px; }
      .photo { width: 116px; height: 116px; border-radius: 999px; object-fit: cover; object-position: top; border: 3px solid #fff; }
      h1 { margin: 12px 0 4px; font-size: 26px; }
      .title { margin: 0; color: #ff4d12; font-weight: 700; font-size: 14px; }
      .muted { color: #64748b; font-size: 13px; }
      .row { margin-top: 16px; }
      a.btn { display: block; margin-top: 10px; padding: 12px 14px; border-radius: 14px; text-decoration: none; font-weight: 700; }
      .orange { background: #ff4d12; color: #fff; }
      .dark { background: #111827; color: #fff; }
      .green { background: #07C160; color: #fff; }
      img.qr { width: 180px; height: 180px; background: #fff; }
      .note { margin-top: 16px; font-size: 12px; color: #64748b; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="wrap">
      <article class="card">
        <div class="hero">
          <img src="${badge}" alt="${escapeHtml(B_CARD_PROFILE.tagline)}" />
        </div>
        <div class="body">
          <img class="photo" src="${photo}" alt="${escapeHtml(B_CARD_PROFILE.name)}" />
          <h1>${escapeHtml(B_CARD_PROFILE.name)}</h1>
          <p class="title">${escapeHtml(B_CARD_PROFILE.title)}</p>
          <p class="muted">${escapeHtml(B_CARD_PROFILE.company)} · ${escapeHtml(B_CARD_PROFILE.location)}</p>
          <p class="row"><img src="${logo}" alt="${escapeHtml(B_CARD_PROFILE.company)}" style="max-width:160px;height:auto;" /></p>
          <p class="row"><a href="tel:${escapeHtml(B_CARD_PROFILE.phoneE164)}" style="color:#0f172a;font-weight:700;text-decoration:none;">${escapeHtml(B_CARD_PROFILE.phoneDisplay)}</a></p>
          <p><a href="mailto:${escapeHtml(B_CARD_PROFILE.email)}" style="color:#334155;text-decoration:none;">${escapeHtml(B_CARD_PROFILE.email)}</a></p>
          <div class="row">${socials}</div>
          <a class="btn orange" href="${vcardHref}" download="Arshad-Iqbal-Prep-Services-FBA.vcf">Save contact</a>
          <a class="btn dark" href="${escapeHtml(bCardWhatsAppUrl())}">WhatsApp</a>
          <p class="row muted">Card QR</p>
          <img class="qr" src="${cardQr}" alt="QR code for the digital card" />
          <p class="row muted">WeChat · ${escapeHtml(B_CARD_PROFILE.wechatDisplayName)}</p>
          <img class="qr" src="${wechatQr}" alt="WeChat QR" />
          <p class="note">This file works offline for viewing contact details, QR codes, and saving the vCard. Social links, WhatsApp, and the live card URL need internet.</p>
        </div>
      </article>
    </div>
  </body>
</html>`;
}

export async function downloadOfflineBCardPage(cardUrl: string): Promise<void> {
  const html = await buildOfflineBCardHtml(cardUrl);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = "Arshad-Iqbal-digital-card-offline.html";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 30_000);
}
