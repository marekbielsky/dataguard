import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import "./inspection/inspection.css";

export default function Home() {
  return (
    <AppShell title="DataGuard | Start" screenId="HOME" current="/">
      <section className="dg-panel" aria-labelledby="home-intro">
        <h2 id="home-intro">Platforma oceny danych dla AI/analityki</h2>
        <p>
          Ścieżka Sprint 3: katalog i wersja → raport inspekcji → ocena ryzyka → wniosek z dowodami
          → historia. Moduły poniżej korzystają ze wspólnych magazynów w procesie Node (stan znika
          po restarcie).
        </p>
      </section>
      <section className="dg-panel" aria-labelledby="home-modules">
        <h2 id="home-modules">Moduły</h2>
        <div className="dg-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Moduł</th>
                <th scope="col">Opis</th>
                <th scope="col">Wejście</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">[NAV_02] Inspekcja</th>
                <td>CSV: kompletność, unikalność, profile, kontakty, IQR, similarity</td>
                <td>
                  <Link href="/inspection">/inspection</Link>
                </td>
              </tr>
              <tr>
                <th scope="row">[NAV_03] Katalog</th>
                <td>Zbiory, wersje, metadane, snapshot jakości i kontaktów</td>
                <td>
                  <Link href="/catalog">/catalog</Link>
                </td>
              </tr>
              <tr>
                <th scope="row">[NAV_04] Ryzyko</th>
                <td>Kwestionariusz v1.0 dla konkretnej wersji z katalogu</td>
                <td>
                  <Link href="/risk">/risk</Link>
                </td>
              </tr>
              <tr>
                <th scope="row">[NAV_05] Wnioski</th>
                <td>T01–T03: DRAFT → submit z raportem i opcjonalną oceną</td>
                <td>
                  <Link href="/requests">/requests</Link>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
