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
  const themeInitScript = `(function(){try{var r=document.documentElement;var t=localStorage.getItem("pw_theme");if(t==="light"||t==="dark"||t==="sepia"){r.setAttribute("data-theme",t);}var s=localStorage.getItem("pw_theme_studio_v1");if(s){var p=JSON.parse(s);if(p&&typeof p==="object"){if(p.baseMode==="light"||p.baseMode==="dark"||p.baseMode==="sepia"){r.setAttribute("data-theme",p.baseMode);}if(p.vars&&typeof p.vars==="object"){for(var k in p.vars){if(/^--[a-z0-9-]+$/i.test(k)&&typeof p.vars[k]==="string"&&p.vars[k].length<64){r.style.setProperty(k,p.vars[k]);}}}if(p.attrs&&typeof p.attrs==="object"){for(var a in p.attrs){if(/^data-ui-[a-z-]+$/i.test(a)&&typeof p.attrs[a]==="string"&&p.attrs[a].length<64){r.setAttribute(a,p.attrs[a]);}}}}}var l=localStorage.getItem("pw_locale");if(l==="vi"||l==="en"){r.lang=l;}}catch(e){}})();`;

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
