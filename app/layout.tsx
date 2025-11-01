import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Team-Lead Race",
  description: "Simulate sequential, parallel, and asynchronous AI collaboration using OpenRouter.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
