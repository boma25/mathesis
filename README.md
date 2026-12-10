# Mathesis

*Mathesis* (μάθησις) is Greek for "the act of learning".

A free software-engineering book library built from the
[EbookFoundation/free-programming-books](https://github.com/EbookFoundation/free-programming-books) list.

- **Catalog**: 4,500+ books, grouped by subject, programming language and book language, with search.
- **Dashboard**: continue reading, reading list, favorites, recently opened.
- **Reader**: swipe / tap-zone / keyboard reader for PDF and EPUB (progress, themes, contents, zoom/font size).
- **My files**: import your own PDF/EPUB; everything is stored on-device (IndexedDB) and works offline once opened.
- **PWA**: installable on a phone.

## Run

```bash
npm install
npm run catalog      # re-parses the GitHub list into data/catalog.json (clones the repo if needed)
npm run dev          # or: npm run build && npm start
```

## How it works

- `scripts/build-catalog.mjs` parses the list's markdown into `data/catalog.json`. Re-run it (and rebuild) to refresh the books.
  URLs listed in `scripts/broken-links.json` are left out.
- The catalog stays on the server (`lib/catalog-server.ts`). Pages are rendered there (book pages are pre-built at build time),
  and the browser only asks `/api/search` and `/api/books` for what it needs.
- Most catalog links point at other websites, which browsers will not let a page load directly. `app/api/proxy/route.ts`
  fetches direct PDF/EPUB links server-side and streams them to the reader. It only allows http(s) on default ports,
  refuses private/loopback addresses (checked at DNS-resolution time and on every redirect), only returns PDF/EPUB,
  caps size at 150 MB and only answers requests from the app's own pages.
- Links that are web pages (HTML books) open on the original site; the app still tracks status and "continue reading".
- Reading state lives in the browser (`lib/store.ts`). Accounts/sync would be the next step.

Needs a Node server (the proxy route), so deploy to a host that runs Next.js servers (Vercel, VPS, Fly, Railway, etc.).

## Shared book cache (Cloudflare R2, optional)

Without it, every device downloads each book from its source once. With it, the first open stores the file in R2 and
everyone after is redirected to the R2 copy (fast CDN, free egress, 10 GB free storage).

Only books whose catalog license allows redistribution are stored (any Creative Commons variant, GFDL/GPL, public domain;
see `isCacheable` in `lib/catalog-server.ts`). All other books are streamed from their source and never stored.

1. Cloudflare → R2 → create a bucket (e.g. `mathesis-books`).
2. Bucket → Settings → Public access: connect a custom domain (e.g. `files.example.com`), or enable `r2.dev` for testing.
3. Bucket → Settings → CORS policy:
   ```json
   [{ "AllowedOrigins": ["https://books.example.com", "http://localhost:3000"], "AllowedMethods": ["GET", "HEAD"],
      "AllowedHeaders": ["*"], "ExposeHeaders": ["Content-Length", "Content-Type", "Content-Range", "Accept-Ranges"], "MaxAgeSeconds": 86400 }]
   ```
4. R2 → Manage API tokens → Object Read & Write, scoped to the bucket.
5. Set these env vars (Vercel project settings and `.env.local`); caching is off unless all are set:
   ```
   R2_ACCOUNT_ID=...
   R2_ACCESS_KEY_ID=...
   R2_SECRET_ACCESS_KEY=...
   R2_BUCKET=mathesis-books
   R2_PUBLIC_URL=https://files.example.com
   ```

## Visit tracking (Cloudflare Web Analytics)

Works on any domain or subdomain; the DNS does not have to be on Cloudflare.

1. Cloudflare dashboard → Analytics & Logs → Web Analytics → Add a site → enter the exact hostname (e.g. `books.example.com`).
2. Copy the token from the snippet it shows and set it when building:
   `NEXT_PUBLIC_CF_BEACON_TOKEN=<token> npm run build`
3. The beacon is only added when the variable is set. It counts in-app navigations as page views and reports Core Web Vitals.

If the subdomain is already proxied through Cloudflare (orange cloud), you can use the dashboard's automatic setup instead and leave the variable unset.
Cloudflare Web Analytics has no custom events (e.g. "book opened"); that would need a separate tool.

## Removal requests (takedown)

Requests go to info@myscaleloft.com (listed on `/about`). To remove a book:

1. Add its source URL (exactly as in the catalog) to `data/blocked-urls.json`. The proxy then answers `410` for it.
2. If R2 is configured, delete the object `books/<sha256 of the URL>`:
   `node -e 'console.log(require("crypto").createHash("sha256").update(process.argv[1]).digest("hex"))' "<url>"`
3. `npm run catalog` (drops blocked URLs from the catalog), then rebuild and deploy.

## License and credits

- Code: [MIT](LICENSE).
- Catalog data (`data/catalog.json`): derived from
  [EbookFoundation/free-programming-books](https://github.com/EbookFoundation/free-programming-books),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (see [data/LICENSE](data/LICENSE)).
- Books belong to their authors and publishers. The proxy identifies itself as Mathesis and does not get around sites that
  refuse it; if a source fails, it falls back to the Internet Archive's Wayback Machine copy.
