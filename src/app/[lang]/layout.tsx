import { notFound } from "next/navigation";
import { SiteShell } from "@/components/blog/site-shell";

export const dynamicParams = false;

export function generateStaticParams() {
  return [{ lang: "en" }, { lang: "zh" }];
}

export default async function LangLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (lang !== "en" && lang !== "zh") notFound();
  return <SiteShell lang={lang}>{children}</SiteShell>;
}
