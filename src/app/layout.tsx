import { AuthForm } from "@/features/auth";
import { currentAccount } from "@/features/auth/server";
import type { Metadata, Viewport } from "next";
import { Inter, Newsreader, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/providers/AppProvider";
import { QuickChatLauncher } from "@/features/standalone-chat";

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
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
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
  const account = await currentAccount();
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${inter.variable} ${newsreader.variable} ${jetbrainsMono.variable}`}
    >
      <body className="font-sans antialiased min-h-screen">
        <AppProvider accountEmail={account?.email}>
          {account ? (
            <>
              {children}
              <QuickChatLauncher />
            </>
          ) : <AuthForm registrationOpen={process.env.PAGEWISE_REGISTRATION !== "closed"} />}
        </AppProvider>
      </body>
    </html>
  );
}
