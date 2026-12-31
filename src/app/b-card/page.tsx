import type { Metadata } from "next";
import { DigitalBusinessCard } from "@/components/b-card/digital-business-card";
import { B_CARD_PROFILE } from "@/lib/b-card-profile";

const PREPCOREX_FAVICON = "/PCX%20Testing-11.svg";

export const metadata: Metadata = {
  title: `${B_CARD_PROFILE.name} · Digital Card | ${B_CARD_PROFILE.company}`,
  description: `${B_CARD_PROFILE.title}. ${B_CARD_PROFILE.tagline}`,
  icons: {
    icon: [
      { url: PREPCOREX_FAVICON, type: "image/svg+xml", sizes: "16x16" },
      { url: PREPCOREX_FAVICON, type: "image/svg+xml", sizes: "32x32" },
      { url: PREPCOREX_FAVICON, type: "image/svg+xml", sizes: "64x64" },
    ],
    apple: PREPCOREX_FAVICON,
    shortcut: PREPCOREX_FAVICON,
  },
  openGraph: {
    title: `${B_CARD_PROFILE.name} · ${B_CARD_PROFILE.company}`,
    description: B_CARD_PROFILE.tagline,
    images: [{ url: B_CARD_PROFILE.photoSrc }],
  },
};

export default function BCardPage() {
  return <DigitalBusinessCard />;
}
