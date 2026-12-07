import type { Metadata, Viewport } from "next";
import "glisse/styles.css";
import "./globals.css";
import "./components/ui/liquid-glass.css";
import "./components/ui/soft-edges.css";

export const metadata: Metadata = {
  title: "Couple Finance",
  description: "Track shared household expenses with Notion",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Couple Finance" },
  // The mascot: the joint pool, filled with both partners' colours.
  icons: {
    icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }, { url: "/icon-512.png", sizes: "512x512", type: "image/png" }],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0d0b" },
  ],
};

// Static, trusted code: resolve the saved choice before the loading shell paints.
const appearanceBoot = `(()=>{
  let saved;
  try { saved = localStorage.getItem("theme"); } catch {}
  const theme = saved === "light" || saved === "dark" ? saved :
    (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = theme;
})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: appearanceBoot }} /></head>
      <body>
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js"))`,
          }}
        />
      </body>
    </html>
  );
}
