import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Newsreader, Urbanist } from "next/font/google";
import "./globals.css";
import { ScrollToTop } from "@/components/ScrollToTop";

const sans = Urbanist({ variable: "--font-sans", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });
const serif = Newsreader({ variable: "--font-serif", subsets: ["latin"], style: ["normal", "italic"], weight: ["400", "500"] });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "Fixnotice: your photos and texts, filed as a repair case",
  description:
    "Fixnotice turns a renter's photos and landlord texts into a verified repair case: hashed evidence, findings confirmed by a second look, the exact law quoted, deadlines computed, and a checked repair letter. California, New York City, Oregon and Texas. Built on Fireworks Nexus.",
};

export const viewport: Viewport = { themeColor: "#F9F7F5" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body>
        <ScrollToTop />
        {children}
      </body>
    </html>
  );
}
