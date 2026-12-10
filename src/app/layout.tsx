import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { WorkspaceProvider } from "./workspace-provider";

export const metadata: Metadata = {
  title: "Wrench Wise Resume Intelligence",
  description:
    "A private, evidence-led workspace for career development and resume intelligence.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body><WorkspaceProvider>{children}</WorkspaceProvider></body>
    </html>
  );
}
