import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { AppProvider } from "@/components/providers/AppProvider";
import { SettingsRuntime } from "@/features/settings";
import { AppShell } from "@/components/layout/AppShell";
import { QuickChatLauncher } from "@/features/standalone-chat";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfcfd" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0d11" },
  ],
};

export const metadata: Metadata = {
  applicationName: "PageWise",
  icons: { apple: "/pagewise-192.png" },
  title: "PageWise — AI Book Learning Workspace",
  description:
    "Self-hosted deep book reading and AI study workspace supporting PDF, Markdown, Word, EPUB, HTML, and PowerPoint.",
  appleWebApp: {
    capable: true,
    title: "PageWise",
    statusBarStyle: "default",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const themeInitScript = `(function(){try{var t=localStorage.getItem("pw_theme");if(t==="light"||t==="dark"||t==="sepia"){document.documentElement.setAttribute("data-theme",t);}var l=localStorage.getItem("pw_locale");if(l==="vi"||l==="en"){document.documentElement.lang=l;}}catch(e){}})();`;

  return (
    <html
      lang="vi"
      data-theme="dark"
      suppressHydrationWarning
    >
      <head>
        {/* LAN users authenticate the manifest request with the same Basic Auth as the page. */}
        <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased min-h-screen">
        <AppProvider>
          <SettingsRuntime>
            <AppShell>{children}</AppShell>
            <QuickChatLauncher />
          </SettingsRuntime>
        </AppProvider>
      </body>
    </html>
  );
}
