import { SiteShell } from "@/components/blog/site-shell";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SiteShell lang="en">{children}</SiteShell>;
}
