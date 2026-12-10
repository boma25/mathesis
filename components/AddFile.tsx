"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { importLocalFile } from "@/lib/store";

export default function AddFile({ label = "Add a PDF or EPUB", openAfter = false }: { label?: string; openAfter?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [msg, setMsg] = useState("");
  return (
    <div>
      <button
        onClick={() => input.current?.click()}
        className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
      >
        + {label}
      </button>
      <input
        ref={input}
        type="file"
        accept=".pdf,.epub,application/pdf,application/epub+zip"
        multiple
        hidden
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          setMsg("");
          let last = "";
          for (const f of files) {
            try {
              last = await importLocalFile(f);
            } catch (err) {
              setMsg(err instanceof Error ? err.message : "Could not import file");
            }
          }
          if (openAfter && last && files.length === 1) router.push(`/read/${last}`);
        }}
      />
      {msg && <p className="mt-1 text-xs text-rose-600">{msg}</p>}
    </div>
  );
}
