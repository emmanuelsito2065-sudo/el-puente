import Link from "next/link";
import type { OrgNode } from "@/modules/structure/service";

function Node({ n, bmap, depth }: { n: OrgNode; bmap: Map<string, string>; depth: number }) {
  const vacant = Math.max(0, n.headcount - n.people.length);
  return (
    <li className="relative">
      <div className="rounded-md border border-border bg-white p-3 shadow-card" style={{ borderLeft: `3px solid ${depth === 0 ? "#C62828" : depth === 1 ? "#171717" : "#9CA3AF"}` }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href={`/organizacion/puestos/${n.id}`} className="text-sm font-semibold hover:text-brand">{n.title}</Link>
          <span className="text-xs text-muted">{n.department ?? "Sin departamento"} · {n.branchId ? bmap.get(n.branchId) : "Corporativo"}</span>
        </div>
        <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
          {n.people.map((p) => (
            <Link key={p.id} href={`/rh/empleados/${p.id}`} className="rounded bg-canvas px-1.5 py-0.5 hover:text-brand">{p.name}</Link>
          ))}
          {vacant > 0 && <span className="rounded bg-warning-soft px-1.5 py-0.5 text-warning">{vacant} plaza(s) sin ocupar</span>}
        </div>
      </div>
      {n.children.length > 0 && (
        <ul className="ml-4 mt-2 space-y-2 border-l border-dashed border-gray-300 pl-4">
          {n.children.map((c) => <Node key={c.id} n={c} bmap={bmap} depth={depth + 1} />)}
        </ul>
      )}
    </li>
  );
}

export function OrgTree({ roots, bmap }: { roots: OrgNode[]; bmap: Map<string, string> }) {
  return <ul className="space-y-3">{roots.map((r) => <Node key={r.id} n={r} bmap={bmap} depth={0} />)}</ul>;
}
