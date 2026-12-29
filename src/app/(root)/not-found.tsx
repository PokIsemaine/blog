import Link from "@/components/blog/site-link";

export default function NotFound() {
  return (
    <section>
      <p className="eyebrow">404</p>
      <h1 className="page-title">Page not found</h1>
      <p className="lead">
        The requested page does not exist or has not been published yet.
      </p>
      <p>
        <Link href="/en/">English index →</Link> ·{" "}
        <Link href="/zh/">中文首页 →</Link>
      </p>
    </section>
  );
}
