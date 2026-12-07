import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { DemoBadge } from "@/components/ui/primitives";
import { PRODUCT_LABELS, type ProductLabelValue } from "@/domain/labels";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const BADGE: Record<string, string> = {
  BEST_SELLER: "bg-[#ff5a3c] text-white",
  RECOMMENDED: "bg-nova-400 text-nova-ink",
  OFFER: "bg-[#ff3d71] text-white",
  BONUS: "bg-sky-400 text-ink-950",
};

/** Tarjeta de producto estilo marketplace: la portada manda, el texto es breve. */
export function ProductTile({
  href,
  cover,
  title,
  meta,
  price,
  original,
  currency = "COP",
  label = "NONE",
  isDemo,
  disabled,
  pricePrefix,
}: {
  href: string;
  cover: ReactNode;
  title: string;
  meta?: ReactNode;
  price: number;
  original?: number | null;
  currency?: string;
  label?: ProductLabelValue;
  isDemo?: boolean;
  disabled?: boolean;
  pricePrefix?: string;
}) {
  const badge = PRODUCT_LABELS[label];
  const recommended = label === "RECOMMENDED";
  const body = (
    <div className={cn("card-nova card-nova-hover h-full p-1.5 pb-3", recommended && "shadow-[0_0_0_1.5px_rgb(41_168_255/0.85)_inset,0_18px_40px_-16px_rgb(41_168_255/0.55)]")}>
      <div className="relative">
      <div className="relative overflow-hidden rounded-[11px] bg-ink-800">
        <div className="transition-transform duration-500 ease-out group-hover:scale-[1.05]">{cover}</div>
        {original != null && original > price && (
          <span className="absolute right-2 top-2 rounded-full bg-ink-950/85 px-2 py-0.5 text-[10px] font-bold text-nova-300 ring-1 ring-nova-400/30 backdrop-blur">
            −{Math.round(((original - price) / original) * 100)}%
          </span>
        )}
        {disabled && <span className="absolute inset-0 grid place-items-center bg-ink-950/70 text-[13px] font-semibold text-fg-muted">No disponible</span>}
      </div>
      {/* Etiqueta como cinta sobre el borde de la portada: no tapa la cantidad en celular. */}
      {badge && <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider shadow-[0_0_0_3px_var(--color-ink-850),0_6px_16px_-4px_rgb(41_168_255/0.6)]", BADGE[label])}>{badge}</span>}
      </div>
      <div className="px-1.5 pt-3.5">
        <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-fg transition-colors group-hover:text-nova-200">{title}</p>
        {meta && <p className="mt-0.5 truncate text-[11.5px] text-fg-subtle">{meta}</p>}
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
          <p className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
            {pricePrefix && <span className="text-[11.5px] text-fg-subtle">{pricePrefix}</span>}
            <span className="text-[15.5px] font-extrabold tabular-nums tracking-tight text-fg">{formatMoney(price, currency)}</span>
            {original != null && original > price && <span className="text-[11px] tabular-nums text-fg-subtle line-through">{formatMoney(original, currency)}</span>}
          </p>
          {!disabled && (
            <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-nova-400/12 text-nova-300 ring-1 ring-nova-400/25 transition group-hover:bg-nova-400 group-hover:text-nova-ink">
              <ArrowRight className="size-3.5" strokeWidth={2.5} />
            </span>
          )}
        </div>
        {isDemo && <DemoBadge className="mt-1.5" />}
      </div>
    </div>
  );
  if (disabled) return <div className="group block h-full opacity-70">{body}</div>;
  return (
    <Link href={href} className="group block h-full rounded-[16px] outline-offset-4">
      {body}
    </Link>
  );
}
