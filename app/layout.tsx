import type { Metadata, Viewport } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import "./globals.css";

// Archivo needs the width axis for the 75% condensed title and times.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Zachelor Luis",
  description: "Zach's bachelor weekend. Dec 18-19, Portland and Hillsboro.",
  // The site is shared by link only. Keep addresses out of search engines.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  // Mirrors --color-hero. Metadata cannot read CSS variables.
  themeColor: "#2f2a7a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${jetbrains.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Zach's hidden tabs (lib/hidden-tabs-store.ts), set before the first paint so a reload
            never flashes them. The server cannot know who is signed in at that point. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var h=localStorage.getItem('hidden-tabs');if(h)document.documentElement.dataset.hiddenTabs=JSON.parse(h).join(' ')}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
