import Link from "next/link";
import type { ReactNode } from "react";

export default function AuthShell({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children: ReactNode }) {
  return (
    <main className="auth-page">
      <header className="auth-global">
        <Link href="/">EMC</Link>
        <Link href="/">返回首页</Link>
      </header>
      <section className="auth-card">
        <p className="tile-kicker">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="auth-desc">{description}</p>
        {children}
      </section>
    </main>
  );
}
