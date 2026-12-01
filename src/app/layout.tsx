import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import "./globals.css";

const display = Cormorant_Garamond({ variable: "--font-display", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const sans = Manrope({ variable: "--font-sans-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Highstreet CBD | 3D Township Explorer · Kolhapur",
  description:
    "Explore Highstreet CBD by AMGOC in interactive 3D: the 9-acre township, every tower, every floor and every home, with walkthroughs and real balcony views.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${sans.variable} antialiased`}>{children}</body>
    </html>
  );
}
