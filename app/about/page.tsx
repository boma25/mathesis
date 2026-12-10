import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About Mathesis: credits, privacy and takedown",
  description: "Where the Mathesis catalog comes from, what it stores, and how to ask for a book to be removed.",
};

const CONTACT = "info@myscaleloft.com";

const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="text-indigo-600 underline dark:text-indigo-400">
    {children}
  </a>
);

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-8 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">About Mathesis</h1>
        <p>
          <em>Mathesis</em> (μάθησις) is Greek for &ldquo;the act of learning&rdquo;. It is a free, open-source reader for freely available
          programming and software engineering books.
        </p>
      </header>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Credits</h2>
        <p>
          The catalog is built from the <A href="https://github.com/EbookFoundation/free-programming-books">free-programming-books</A> list
          by the Free Ebook Foundation and its contributors, used under the{" "}
          <A href="https://creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0</A> license. Titles, authors and topics
          come from that list; Mathesis reorganises them for browsing and search.
        </p>
        <p>
          Every book belongs to its authors and publishers. Each book page links to the original, and where the list records a license,
          the book page shows it.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">How books are delivered</h2>
        <p>
          When you open a book, Mathesis fetches it from the site it is published on and passes it to your browser. If that site is
          unavailable, it uses the Internet Archive&rsquo;s Wayback Machine copy instead. Mathesis identifies itself to these sites and does
          not get around sites that refuse it.
        </p>
        <p>
          A shared copy is only kept for books under an open license that allows redistribution (for example Creative Commons, GFDL or
          public domain). Other books are never stored by Mathesis.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Privacy</h2>
        <p>There are no accounts and no advertising. Your library, reading progress and downloaded books stay in your browser on this device.</p>
        <p>
          Visits are counted with <A href="https://www.cloudflare.com/web-analytics/">Cloudflare Web Analytics</A>, which uses no cookies
          and does not collect personal data or track you across sites.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Removal requests</h2>
        <p>
          If you hold the rights to a book and want it removed, email{" "}
          <a href={`mailto:${CONTACT}?subject=Mathesis%20removal%20request`} className="text-indigo-600 underline dark:text-indigo-400">
            {CONTACT}
          </a>{" "}
          with the book&rsquo;s link. It will be removed from the catalog, the reader and any stored copy.
        </p>
      </section>
    </article>
  );
}
