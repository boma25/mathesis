import { hue } from "@/lib/books";

export default function Cover({ id, title, className = "h-40 w-28" }: { id: string; title: string; className?: string }) {
  const h = hue(id);
  return (
    <div
      aria-hidden
      className={`${className} flex shrink-0 flex-col justify-between overflow-hidden rounded-md p-2 text-white shadow-md`}
      style={{ background: `linear-gradient(145deg, hsl(${h} 55% 42%), hsl(${(h + 50) % 360} 60% 24%))` }}
    >
      <span className="line-clamp-4 text-[11px] font-semibold leading-tight opacity-95">{title}</span>
      <span className="h-0.5 w-6 rounded bg-white/60" />
    </div>
  );
}
