import Link from "next/link";
import type { ReactNode } from "react";

const LINKS = [
  { href: "/", label: "[NAV_01] Start" },
  { href: "/catalog", label: "[NAV_03] Katalog" },
  { href: "/inspection", label: "[NAV_02] Inspekcja" },
  { href: "/risk", label: "[NAV_04] Ryzyko" },
  { href: "/requests", label: "[NAV_05] Wnioski" },
] as const;

export function AppShell({
  title,
  screenId,
  current,
  children,
  footer,
}: {
  title: string;
  screenId: string;
  current: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="dg-frame" data-testid={`screen-${screenId.toLowerCase()}`}>
      <header className="dg-header">
        <h1>{title}</h1>
        <code>SCREEN_ID: {screenId}</code>
      </header>
      <nav className="dg-nav" aria-label="Nawigacja główna">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={current === l.href ? "page" : undefined}
          >
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="dg-note" role="note">
        Demo Sprint 3: dane syntetyczne, magazyn w RAM, aktorzy U-01/U-02 bez auth.
        Złożenie wniosku ≠ zatwierdzenie. Brak LLM / pełnego RBAC.
      </div>
      {children}
      <footer className="dg-footer">
        {footer ?? <span>DataGuard · Sprint 3</span>}
      </footer>
    </main>
  );
}
