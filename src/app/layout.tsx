import type { Metadata } from "next";
import { Azeret_Mono, Doto, Familjen_Grotesk } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const azeretMono = Azeret_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-azeret-mono",
});
const doto = Doto({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-doto",
});
const familjenGrotesk = Familjen_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-familjen-grotesk",
});

export const metadata: Metadata = {
  title: "Hacker Digest",
  description:
    "The best stories on Hacker News, with a summary of what each discussion is saying.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${azeretMono.variable} ${doto.variable} ${familjenGrotesk.variable}`}
      suppressHydrationWarning
    >
      <body className="mx-auto max-w-[1440px] bg-background font-sans text-[18px] leading-[1.55] text-text">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
