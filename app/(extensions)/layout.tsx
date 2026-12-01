import type { Metadata } from "next";
import { TooltipProvider } from "@/src/components/ui/tooltip";
import "./extensions.css";

export const metadata: Metadata = {
  title: "Answer Readiness",
  description: "Deterministic AEO/GEO scoring inside SitecoreAI Page Builder.",
  icons: { icon: "/appicon.png" },
  robots: { index: false, follow: false },
};

export default function ExtensionsLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-background text-foreground">
        <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
      </body>
    </html>
  );
}
