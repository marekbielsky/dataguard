import Link from "next/link";
import styles from "./inspection/inspection.module.css";

export default function Home() {
  return (
    <main className={styles.frame} data-testid="screen-home">
      <header className={styles.header}>
        <h1>DataGuard | Start</h1>
        <code>SCREEN_ID: HOME</code>
      </header>

      <nav className={styles.nav} aria-label="Nawigacja główna">
        <Link href="/" aria-current="page">
          [NAV_01] Start
        </Link>
        <Link href="/inspection">[NAV_02] Inspekcja CSV</Link>
      </nav>

      <section className={styles.panel} aria-labelledby="home-intro">
        <h2 id="home-intro">Sprawdź jakość danych</h2>
        <p>
          Platforma oceny jakości danych dla systemów AI/analitycznych. W
          Sprincie 2 wczytujesz syntetyczny CSV, przeglądasz kompletność i
          unikalność, wykryte problemy oraz zalecenia regułowe, a następnie
          wracasz do raportu po identyfikatorze.
        </p>
        <p>
          <Link href="/inspection" className={styles.action}>
            [ACT_01] Otwórz inspekcję
          </Link>{" "}
          <Link href="/inspection?demo=1" className={styles.action}>
            [ACT_02] Zobacz przykładowy wynik
          </Link>
        </p>
      </section>

      <section className={styles.panel} aria-labelledby="home-flow">
        <h2 id="home-flow">Przepływ demonstracyjny</h2>
        <p>
          1. Wybierz lub upuść plik CSV · 2. Uruchom analizę (wymaga API po
          CHECK-57) albo otwórz przykładowy raport lokalnie · 3. Odczytaj wynik
          po ID.
        </p>
        <p>
          Kod źródłowy:{" "}
          <a href="https://github.com/marekbielsky/dataguard">
            github.com/marekbielsky/dataguard
          </a>
        </p>
      </section>
    </main>
  );
}
