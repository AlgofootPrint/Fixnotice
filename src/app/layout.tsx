import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Newsreader, Public_Sans } from "next/font/google";
import "./globals.css";

const serif = Newsreader({ variable: "--font-serif", subsets: ["latin"], style: ["normal", "italic"], weight: ["400", "500", "600"] });
const sans = Public_Sans({ variable: "--font-sans", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const mono = IBM_Plex_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Tenantable: your photos and texts, filed as a repair case",
  description:
    "Tenantable turns a renter's photos and landlord texts into a verified repair case: hashed evidence, findings confirmed by a second look, the exact law quoted, deadlines computed, and a checked repair letter. California and New York City. Built on Fireworks Nexus.",
};

export const viewport: Viewport = { themeColor: "#F3EEE3" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
