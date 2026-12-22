import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Inter, Newsreader, JetBrains_Mono } from "next/font/google";
import { accountIncludingPending, verificationRequired } from "@/features/auth/server";
import { sanitizeNextPath } from "@/features/auth/server";
import "./globals.css";
import { AppProvider } from "@/components/providers/AppProvider";
import { SettingsRuntime } from "@/features/settings";
import { AppShell } from "@/components/layout/AppShell";
import { QuickChatLauncher } from "@/features/standalone-chat";

const PUBLIC_AUTH_PATHS = new Set([
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
]);

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-sans",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin", "vietnamese"],
  variable: "--font-serif",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfcfd" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0d11" },
  ],
};

export const metadata: Metadata = {
  title: "PageWise — AI Book Learning Workspace",
  description:
    "Self-hosted deep book reading and AI study workspace supporting PDF, Markdown, Word, EPUB, HTML, and PowerPoint.",
  appleWebApp: {
    capable: true,
    title: "PageWise",
    statusBarStyle: "default",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headerList = await headers();
  const pathname = headerList.get("x-pw-pathname") || "/";
  const isAuthPage = PUBLIC_AUTH_PATHS.has(pathname);
  const session = await accountIncludingPending();
  const pending = session && !session.emailVerified && verificationRequired();
  if (pending && !isAuthPage) redirect("/verify-email");
  const account = pending ? undefined : session;

  if (!account && !isAuthPage) {
    const next = sanitizeNextPath(pathname, "/");
    redirect(next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`);
  }

  const accountSummary = account
    ? {
        id: account.id,
        email: account.email,
        displayName: account.displayName,
        avatar: account.avatar,
        role: account.role,
        emailVerified: account.emailVerified,
      }
    : undefined;

  const themeInitScript = `(function(){try{var t=localStorage.getItem("pw_theme");if(t==="light"||t==="dark"||t==="sepia"){document.documentElement.setAttribute("data-theme",t);}var l=localStorage.getItem("pw_locale");if(l==="vi"||l==="en"){document.documentElement.lang=l;}}catch(e){}})();`;

  return (
    <html
      lang="vi"
      data-theme="dark"
      suppressHydrationWarning
      className={`${inter.variable} ${newsreader.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased min-h-screen">
        <AppProvider account={accountSummary} accountEmail={account?.email}>
          <SettingsRuntime>
            <AppShell>{children}</AppShell>
            {account && !isAuthPage && <QuickChatLauncher />}
          </SettingsRuntime>
        </AppProvider>
      </body>
    </html>
  );
}
