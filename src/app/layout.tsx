import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EduCRM — Zero-Egress Omnichannel Admission CRM",
  description:
    "DPDP-ready, device-bound, encrypted admission CRM built for university counselling teams.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased bg-[#f6f7f9] text-slate-900 min-h-screen">
        {children}
      </body>
    </html>
  );
}
