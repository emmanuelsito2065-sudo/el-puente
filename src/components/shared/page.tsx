import { InfoTip } from "./info-tip";
import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Inbox, ArrowUpDown } from "lucide-react";
import { Badge, Card, Table, Td, Th, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { label, tone, type LabelGroup } from "@/lib/labels";

export function PageHeader({ title, description, actions, back }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          <ChevronLeft className="h-4 w-4" /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-ink sm:text-2xl">{title}</h1>
          {description && <p className="mt-1 max-w-3xl text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function StatCard({ label: l, value, hint, tone: t = "neutral", href, icon }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "neutral" | "positive" | "negative" | "warning" | "brand"; href?: string; icon?: React.ReactNode }) {
  const color = { neutral: "text-ink", positive: "text-positive", negative: "text-negative", warning: "text-warning", brand: "text-brand" }[t];
  const body = (
    <Card className={cn("h-full p-4 transition-shadow", href && "hover:shadow-md")}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{l}</p>
        {icon && <span className="text-muted [&_svg]:h-4 [&_svg]:w-4">{icon}</span>}
      </div>
      <p className={cn("mt-2 text-2xl font-semibold tabular-nums", color)}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-canvas p-3 text-muted">
        <Inbox className="h-6 w-6" />
      </div>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function StatusBadge({ group, value }: { group: LabelGroup; value: string | null | undefined }) {
  return <Badge tone={tone(group, value)}>{label(group, value)}</Badge>;
}

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  className?: string;
  sortable?: boolean;
  align?: "right" | "left";
}

/** Tabla de servidor. Los encabezados ordenables generan enlaces ?sort=campo&dir=asc|desc */
export function DataTable<T extends { id: string }>({ columns, rows, empty, sort, baseQuery, rowHref }: {
  columns: Column<T>[];
  rows: T[];
  empty: React.ReactNode;
  sort?: { key: string; dir: "asc" | "desc" };
  baseQuery?: Record<string, string | undefined>;
  rowHref?: (row: T) => string;
}) {
  if (rows.length === 0) return <>{empty}</>;
  const qs = (key: string) => {
    const dir = sort?.key === key && sort.dir === "asc" ? "desc" : "asc";
    const p = new URLSearchParams(Object.entries({ ...baseQuery, sort: key, dir, page: undefined }).filter((e): e is [string, string] => !!e[1]));
    return `?${p.toString()}`;
  };
  return (
    <Table>
      <thead>
        <tr>
          {columns.map((c) => (
            <Th key={c.key} className={cn(c.align === "right" && "text-right", c.className)}>
              {c.sortable ? (
                <Link href={qs(c.key)} className="inline-flex items-center gap-1 hover:text-ink">
                  {c.header} <ArrowUpDown className={cn("h-3 w-3", sort?.key === c.key && "text-brand")} />
                </Link>
              ) : c.header}
            </Th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="hover:bg-canvas/50">
            {columns.map((c, i) => (
              <Td key={c.key} className={cn(c.align === "right" && "text-right tabular-nums", c.className)}>
                {i === 0 && rowHref ? <Link className="font-medium text-ink hover:text-brand" href={rowHref(r)}>{c.cell(r)}</Link> : c.cell(r)}
              </Td>
            ))}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export function Pagination({ page, pageSize, total, query }: { page: number; pageSize: number; total: number; query: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return total > 0 ? <p className="px-4 py-3 text-xs text-muted">{total} registro(s)</p> : null;
  const href = (p: number) => `?${new URLSearchParams(Object.entries({ ...query, page: String(p) }).filter((e): e is [string, string] => !!e[1])).toString()}`;
  return (
    <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3 text-sm">
      <span className="text-muted">Página {page} de {pages} · {total} registros</span>
      <div className="flex gap-2">
        <Link aria-disabled={page <= 1} className={cn(buttonVariants({ variant: "secondary", size: "sm" }), page <= 1 && "pointer-events-none opacity-50")} href={href(page - 1)}>
          <ChevronLeft /> Anterior
        </Link>
        <Link aria-disabled={page >= pages} className={cn(buttonVariants({ variant: "secondary", size: "sm" }), page >= pages && "pointer-events-none opacity-50")} href={href(page + 1)}>
          Siguiente <ChevronRight />
        </Link>
      </div>
    </div>
  );
}

export function DetailList({ items, columns = 2 }: { items: { label: string; value: React.ReactNode; full?: boolean }[]; columns?: 1 | 2 | 3 }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-4", columns === 2 && "sm:grid-cols-2", columns === 3 && "sm:grid-cols-2 lg:grid-cols-3")}>
      {items.map((i) => (
        <div key={i.label} className={cn("min-w-0", i.full && "sm:col-span-full")}>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted">{i.label}</dt>
          <dd className="mt-1 break-words text-sm text-ink">{i.value === null || i.value === undefined || i.value === "" ? <span className="text-muted">—</span> : i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Section({ title, description, actions, children, className, flush, info, id }: { title: React.ReactNode; id?: string; info?: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean }) {
  return (
    <Card className={className} id={id}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="flex items-center gap-1 text-base font-semibold">{title}{info ? <InfoTip text={info} /> : null}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className={flush ? undefined : "p-5"}>{children}</div>
    </Card>
  );
}

/** Lectura estandarizada de parámetros de listado. */
export function listParams(sp: Record<string, string | string[] | undefined>, defaults: { sort?: string; dir?: "asc" | "desc"; pageSize?: number } = {}) {
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const page = Math.max(1, Number(get("page") ?? 1) || 1);
  const pageSize = defaults.pageSize ?? 20;
  return {
    q: get("q")?.trim() || undefined,
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    sort: get("sort") ?? defaults.sort ?? "createdAt",
    dir: (get("dir") === "asc" ? "asc" : get("dir") === "desc" ? "desc" : defaults.dir ?? "desc") as "asc" | "desc",
    get,
    query: Object.fromEntries(Object.entries(sp).filter(([, v]) => typeof v === "string")) as Record<string, string>,
  };
}
