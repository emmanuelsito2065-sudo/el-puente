"use client";
/**
 * Organigrama clásico (O2/O3): cuadros de arriba hacia abajo unidos con líneas.
 *  - Nivel 1 arriba, nivel 2 en fila, nivel 3 en columna bajo su jefe; un color por nivel.
 *  - Ceja de color con foto (o iniciales) y SIEMPRE «Nombre + inicial del apellido».
 *  - Parte blanca: puesto y departamento. Puestos sin persona: «Puesto vacante».
 *  - Edición desde el propio cuadro: agregar debajo, editar, cambiar de jefe, quitar (archiva).
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MoreHorizontal, Plus, UserMinus } from "lucide-react";
import { Button } from "@/components/ui";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EntityForm, type FieldDef, type Option, type ServerAction, type ActionResultLike } from "@/components/shared/entity-form";
import { levelColor } from "@/lib/org-chart";
import { cn } from "@/lib/utils";

export interface ChartPerson { id: string; name: string; fullName: string; initials: string; hasPhoto: boolean; branchId: string }
export interface ChartNode {
  id: string; title: string; department: string | null; departmentId: string | null; branchId: string | null; reportsToId: string | null;
  headcount: number; people: ChartPerson[]; children: ChartNode[];
}

interface Actions { add: ServerAction; edit: ServerAction; move: ServerAction; archive: ServerAction; unassign: ServerAction }
type Mode = { kind: "add" | "edit" | "move" | "remove"; node: ChartNode | null } | null;

function Avatar({ p, color, size = 34 }: { p: ChartPerson; color: string; size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-white font-semibold" style={{ width: size, height: size, color, fontSize: size * 0.38 }}>
      {p.hasPhoto
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={`/api/foto-empleado/${p.id}`} alt="" className="h-full w-full object-cover" />
        : p.initials}
    </span>
  );
}

function Box({ n, depth, canEdit, onMode, onUnassign }: { n: ChartNode; depth: number; canEdit: boolean; onMode: (m: Mode) => void; onUnassign: (p: ChartPerson) => void }) {
  const color = levelColor(depth);
  const vacant = Math.max(0, n.headcount - n.people.length);
  const [menu, setMenu] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);
  return (
    <div ref={ref} className="relative w-48 rounded-lg border border-border bg-white shadow-card" data-testid="org-box">
      <div className="space-y-1 rounded-t-lg px-2.5 py-2 text-white" style={{ backgroundColor: color }}>
        {n.people.map((p) => (
          <div key={p.id} className="flex items-center gap-2">
            <Avatar p={p} color={color} />
            <Link href={`/rh/empleados/${p.id}`} className="truncate text-sm font-semibold hover:underline" title={p.fullName}>{p.name}</Link>
          </div>
        ))}
        {(n.people.length === 0 || vacant > 0) && (
          <div className="flex items-center gap-2 opacity-90">
            <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border-2 border-dashed border-white/80 text-sm font-semibold">?</span>
            <span className="text-sm font-medium italic">{n.people.length === 0 ? "Puesto vacante" : `${vacant} plaza${vacant > 1 ? "s" : ""} vacante${vacant > 1 ? "s" : ""}`}</span>
          </div>
        )}
      </div>
      <div className="px-2.5 py-2 text-center">
        <Link href={`/organizacion/puestos/${n.id}`} className="block text-sm font-semibold leading-tight hover:text-brand">{n.title}</Link>
        <p className="mt-0.5 text-xs text-muted">{n.department ?? "Sin departamento"}</p>
      </div>
      {canEdit && (
        <>
          <button type="button" aria-label={`Opciones de ${n.title}`} onClick={() => setMenu((m) => !m)} className="absolute right-1 top-1 rounded p-1 text-white/90 hover:bg-white/20">
            <MoreHorizontal className="h-4 w-4" />
          </button>
          {menu && (
            <div className="absolute right-0 top-8 z-30 w-56 rounded-md border border-border bg-white py-1 text-left text-sm text-ink shadow-lg" role="menu">
              <button type="button" role="menuitem" className="block w-full px-3 py-1.5 text-left hover:bg-canvas" onClick={() => { setMenu(false); onMode({ kind: "add", node: n }); }}>+ Agregar debajo</button>
              <button type="button" role="menuitem" className="block w-full px-3 py-1.5 text-left hover:bg-canvas" onClick={() => { setMenu(false); onMode({ kind: "edit", node: n }); }}>Editar</button>
              <button type="button" role="menuitem" className="block w-full px-3 py-1.5 text-left hover:bg-canvas" onClick={() => { setMenu(false); onMode({ kind: "move", node: n }); }}>Cambiar de jefe</button>
              <Link role="menuitem" className="block w-full px-3 py-1.5 text-left hover:bg-canvas" href={`/organizacion/puestos/${n.id}`}>Descripción del puesto</Link>
              {n.people.map((p) => (
                <button key={p.id} type="button" role="menuitem" className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left hover:bg-canvas" onClick={() => { setMenu(false); onUnassign(p); }}>
                  <UserMinus className="h-3.5 w-3.5" /> Quitar a {p.name} del puesto
                </button>
              ))}
              <button type="button" role="menuitem" className="block w-full px-3 py-1.5 text-left text-negative hover:bg-canvas" onClick={() => { setMenu(false); onMode({ kind: "remove", node: n }); }}>Quitar puesto (archivar)</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const LINE = "bg-gray-400";

function Branch({ n, depth, ...rest }: { n: ChartNode; depth: number; canEdit: boolean; onMode: (m: Mode) => void; onUnassign: (p: ChartPerson) => void }) {
  const kids = n.children;
  return (
    <div className="flex flex-col items-center">
      <Box n={n} depth={depth} {...rest} />
      {kids.length > 0 && depth === 0 && (
        <>
          <span className={cn("block h-6 w-px", LINE)} />
          <div className="flex">
            {kids.map((c, i) => (
              <div key={c.id} className="relative flex flex-col items-center px-3 pt-6">
                <span className={cn("absolute left-1/2 top-0 h-6 w-px", LINE)} />
                {kids.length > 1 && <span className={cn("absolute top-0 h-px", LINE, i === 0 ? "left-1/2 right-0" : i === kids.length - 1 ? "left-0 right-1/2" : "left-0 right-0")} />}
                <Branch n={c} depth={depth + 1} {...rest} />
              </div>
            ))}
          </div>
        </>
      )}
      {kids.length > 0 && depth >= 1 && (
        <div className="flex flex-col items-center">
          {kids.map((c) => (
            <React.Fragment key={c.id}>
              <span className={cn("block h-5 w-px", LINE)} />
              <Branch n={c} depth={depth + 1} {...rest} />
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

function collect(nodes: ChartNode[], out: ChartNode[] = []) {
  for (const n of nodes) { out.push(n); collect(n.children, out); }
  return out;
}

export function OrgChart({ roots, canEdit, chartBranchId, departments, employees, corporateBosses, actions }: {
  roots: ChartNode[];
  canEdit: boolean;
  /** Sucursal del organigrama (null = general / corporativo). */
  chartBranchId: string | null;
  departments: Option[];
  employees: Option[];
  /** Puestos corporativos que pueden ser jefe de un puesto de sucursal (p. ej. Dirección general). */
  corporateBosses: Option[];
  actions: Actions;
}) {
  const router = useRouter();
  const [mode, setMode] = React.useState<Mode>(null);
  const all = React.useMemo(() => collect(roots), [roots]);
  const targetBranch = (n: ChartNode | null) => (n ? n.branchId ?? chartBranchId : chartBranchId);
  const deptFor = (b: string | null) => departments.filter((d) => d.scope == null || d.scope === b);
  const empFor = (b: string | null) => (b ? employees.filter((e) => e.scope === b) : employees);

  async function unassign(p: ChartPerson) {
    if (!window.confirm(`¿Quitar a ${p.fullName} de este puesto? Su expediente no se modifica; solo queda «sin puesto».`)) return;
    const r = (await (actions.unassign as unknown as (i: unknown) => Promise<ActionResultLike>)({ id: p.id }));
    if (!r.ok) return void toast.error(r.error);
    toast.success("Listo. El colaborador quedó sin puesto.");
    router.refresh();
  }
  async function archive(n: ChartNode) {
    const r = (await (actions.archive as unknown as (i: unknown) => Promise<ActionResultLike>)({ id: n.id, archived: true }));
    if (!r.ok) return void toast.error(r.error);
    toast.success("Puesto archivado. Su historial se conserva y puede restaurarse.");
    setMode(null);
    router.refresh();
  }

  const headcountField: FieldDef = { name: "headcount", label: "Plazas", type: "number", min: 1, required: true, info: "Cuántas personas ocupan este puesto (p. ej. 3 cajeras). Si faltan personas, el cuadro muestra las plazas vacantes." };
  let dialog: React.ReactNode = null;
  if (mode?.kind === "add") {
    const b = targetBranch(mode.node);
    dialog = (
      <EntityForm columns={1} action={actions.add} submitLabel="Agregar puesto" successMessage="Puesto agregado al organigrama."
        hidden={{ parentId: mode.node?.id ?? null, chartBranchId: chartBranchId ?? "CORPORATE" }} defaultValues={{ headcount: "1" }} onSuccess={() => setMode(null)}
        fields={[
          { name: "title", label: "Nombre del puesto", required: true, placeholder: "P. ej. Cajera", info: "Cómo se llama el puesto. Aparecerá en la parte blanca del cuadro y en la Descripción de puestos." },
          { name: "departmentId", label: "Departamento", type: "select", options: deptFor(b), emptyLabel: "Sin departamento", info: "Área a la que pertenece (p. ej. Caja, Almacén). Solo áreas de esta sucursal o de toda la empresa.", emptyHint: { text: "Aún no hay departamentos.", href: "/organizacion/departamentos", linkLabel: "Crearlos" } },
          { name: "employeeId", label: "Colaborador", type: "select", options: empFor(b), emptyLabel: "Dejar como puesto vacante", info: "Persona que ocupa el puesto (se toma de Recursos humanos). Si aún no hay nadie, déjelo como vacante.", emptyHint: { text: "No hay colaboradores registrados en esta sucursal.", href: "/rh", linkLabel: "Registrarlos en Recursos humanos" } },
          headcountField,
        ]} />
    );
  } else if (mode?.kind === "edit" && mode.node) {
    const n = mode.node;
    const b = targetBranch(n);
    dialog = (
      <EntityForm columns={1} action={actions.edit} submitLabel="Guardar cambios" hidden={{ id: n.id }} onSuccess={() => setMode(null)}
        defaultValues={{ title: n.title, departmentId: n.departmentId ?? "", headcount: String(Math.max(n.headcount, n.people.length)) }}
        fields={[
          { name: "title", label: "Nombre del puesto", required: true },
          { name: "departmentId", label: "Departamento", type: "select", options: deptFor(b), emptyLabel: "Sin departamento" },
          { name: "employeeId", label: "Agregar colaborador a este puesto", type: "select", options: empFor(b).filter((e) => !n.people.some((p) => p.id === e.value)), emptyLabel: "— No agregar a nadie —", info: "Opcional. La persona elegida pasa a ocupar este puesto (queda registrado en su historial)." },
          headcountField,
        ]} />
    );
  } else if (mode?.kind === "move" && mode.node) {
    const n = mode.node;
    const descendants = new Set(collect([n]).map((x) => x.id));
    const opts: Option[] = [
      ...all.filter((x) => !descendants.has(x.id) && (x.branchId === null || x.branchId === n.branchId)).map((x) => ({ value: x.id, label: `${x.title}${x.people[0] ? ` — ${x.people[0].name}` : ""}` })),
      ...(n.branchId ? corporateBosses.filter((c) => !all.some((x) => x.id === c.value)).map((c) => ({ ...c, label: `${c.label} (corporativo)` })) : []),
    ];
    dialog = (
      <EntityForm columns={1} action={actions.move} submitLabel="Cambiar de jefe" hidden={{ id: n.id }} onSuccess={() => setMode(null)} defaultValues={{ reportsToId: n.reportsToId ?? "" }}
        fields={[{ name: "reportsToId", label: "Nuevo jefe (puesto superior)", type: "select", options: opts, emptyLabel: "Ninguno (nivel más alto)", info: "Elija el puesto del que depende. El cuadro se moverá debajo de ese jefe junto con todo su equipo." }]} />
    );
  } else if (mode?.kind === "remove" && mode.node) {
    const n = mode.node;
    dialog = (
      <div className="space-y-4">
        <p className="text-sm text-muted">Se archivará el puesto «{n.title}». No se borra: su historial se conserva y puede restaurarse desde «Más opciones › Puestos archivados».{n.people.length ? " Primero quite o cambie de puesto a las personas que lo ocupan." : ""}{n.children.length ? " Los puestos que dependen de él quedarán en el nivel más alto hasta que les asigne otro jefe." : ""}</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setMode(null)}>Cancelar</Button>
          <Button variant="danger" onClick={() => archive(n)}>Archivar puesto</Button>
        </div>
      </div>
    );
  }
  const titles = { add: mode?.node ? `Agregar puesto debajo de «${mode.node.title}»` : "Agregar puesto", edit: "Editar puesto", move: "Cambiar de jefe", remove: "Quitar puesto" };

  return (
    <div>
      {canEdit && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setMode({ kind: "add", node: null })}><Plus /> {roots.length ? "Agregar puesto en el nivel más alto" : "Agregar el primer puesto"}</Button>
          <p className="text-xs text-muted">Use el botón <MoreHorizontal className="inline h-3.5 w-3.5" /> de cada cuadro para agregar debajo, editar, cambiar de jefe o quitar.</p>
        </div>
      )}
      {roots.length > 0 && (
        <div className="overflow-x-auto pb-4" data-testid="org-chart">
          <div className="mx-auto flex w-max min-w-full justify-center gap-10 px-2 pt-2">
            {roots.map((r) => <Branch key={r.id} n={r} depth={0} canEdit={canEdit} onMode={setMode} onUnassign={unassign} />)}
          </div>
        </div>
      )}
      <Dialog open={!!mode} onOpenChange={(o) => { if (!o) setMode(null); }}>
        <DialogContent title={mode ? titles[mode.kind] : ""}>{dialog}</DialogContent>
      </Dialog>
    </div>
  );
}
