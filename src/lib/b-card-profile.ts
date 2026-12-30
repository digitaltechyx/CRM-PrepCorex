/** Public digital business card profile (Prep Services FBA / PrepCorex). */

export const B_CARD_PROFILE = {
  name: "Arshad Iqbal",
  title: "Founder & Managing Director",
  company: "Prep Services FBA LLC",
  tagline: "The Partner Behind Your Fulfillment",
  email: "arshad@prepservicesfba.com",
  phoneDisplay: "+1 347 661 3010",
  phoneE164: "+13476613010",
  location: "New Jersey, USA",
  website: "https://www.prepservicesfba.com",
  websiteDisplay: "www.prepservicesfba.com",
  photoSrc: "/b-card/arshad-iqbal.jpg",
  heroBadgeSrc: "/b-card/partner-behind-fulfillment.png",
  prepcorexLogoSrc: "/b-card/prepcorex-logo.png",
  companyLogoSrc: "/b-card/prep-services-logo.png",
  wechatQrSrc: "/b-card/wechat-qr.png",
  wechatDisplayName: "Arshad IBL 阿尔莎德",
  aboutArshad:
    "Arshad Iqbal is Founder and Managing Director of Prep Services FBA LLC in New Jersey. He works directly with Amazon and e-commerce sellers on prep, warehousing, and fulfillment, and stays close to each account from first conversation through daily operations.",
  aboutCompany:
    "Prep Services FBA LLC is a New Jersey prep center and 3PL. The team handles Amazon FBA prep, receiving, labeling, kitting, bundling, warehousing, inventory management, returns, and order fulfillment so sellers can keep stock moving without running the warehouse themselves.",
  services: [
    "Amazon FBA prep",
    "3PL fulfillment",
    "Warehousing and storage",
    "Inventory management",
    "Returns processing",
    "Kitting and bundling",
  ],
  socials: [
    {
      id: "linkedin",
      label: "LinkedIn",
      href: "https://www.linkedin.com/in/arshadibl",
    },
    {
      id: "facebook",
      label: "Facebook",
      href: "https://www.facebook.com/PrepServicesFBA/",
    },
    {
      id: "instagram",
      label: "Instagram",
      href: "https://www.instagram.com/prepservicesfba",
    },
    {
      id: "tiktok",
      label: "TikTok",
      href: "https://www.tiktok.com/@prepservicesfba",
    },
  ],
} as const;

export function bCardWhatsAppUrl(message?: string): string {
  const text =
    message?.trim() ||
    `Hi! We met recently and I scanned your business card. Interested in learning more about your 3PL`;
  return `https://wa.me/${B_CARD_PROFILE.phoneE164.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

export function buildBCardVCard(): string {
  const p = B_CARD_PROFILE;
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${p.name}`,
    `N:Iqbal;Arshad;;;`,
    `TITLE:${p.title}`,
    `ORG:${p.company}`,
    `TEL;TYPE=CELL,VOICE:${p.phoneE164}`,
    `EMAIL;TYPE=INTERNET:${p.email}`,
    `ADR;TYPE=WORK:;;${p.location};;;;`,
    `URL:${p.website}`,
    `NOTE:${p.tagline}`,
    "END:VCARD",
  ];
  return lines.join("\r\n");
}
