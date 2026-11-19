import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Stem Splitter & Mixer",
  description: "Şarkıları yapay zeka ile Vokal, Davul, Bas ve Diğer kanallarına ayırın ve canlı miksleyin.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <body suppressHydrationWarning className="min-h-screen font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
