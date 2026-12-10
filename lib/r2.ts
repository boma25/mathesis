import "server-only";
import { createHash } from "node:crypto";
import { AwsClient } from "aws4fetch";

const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;

const client =
  R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET && R2_PUBLIC_URL
    ? new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" })
    : null;

/** Book files are shared by every visitor, so they are keyed by source URL. */
export const bookKey = (url: string) => `books/${createHash("sha256").update(url).digest("hex")}`;

const objectUrl = (key: string) => `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}/${key}`;

export const r2Enabled = () => client !== null;

/** Public CDN URL of a cached book, or null when it is not cached (or R2 is not configured / unreachable). */
export async function cachedUrl(key: string): Promise<string | null> {
  if (!client) return null;
  try {
    const res = await client.fetch(objectUrl(key), { method: "HEAD", signal: AbortSignal.timeout(3000) });
    return res.ok ? `${R2_PUBLIC_URL!.replace(/\/$/, "")}/${key}` : null;
  } catch {
    return null;
  }
}

export async function putBook(key: string, body: Uint8Array<ArrayBuffer>, type: string): Promise<void> {
  if (!client) return;
  const res = await client.fetch(objectUrl(key), {
    method: "PUT",
    body,
    headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" },
  });
  if (!res.ok) throw new Error(`R2 upload failed: ${res.status}`);
}
