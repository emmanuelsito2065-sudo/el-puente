/**
 * Formatos PDF de la Sección 2 (Personas): organigrama, descripción de puesto, horarios,
 * responsabilidades y capacitación. Legibles también en blanco y negro.
 */
import "server-only";
import * as React from "react";
import { View, Text, Image, StyleSheet } from "@react-pdf/renderer";
import { levelColor } from "@/lib/org-chart";
import type { JobPosterData, OrgChartData, OrgChartPdfNode, PositionDescriptionData, ResponsibilitiesData, ScheduleCell, ScheduleGeneralData, ScheduleIndividualData, TrainingData } from "@/modules/reports/types";

const INK = "#1F2937";
const MUTED = "#4B5563";
const LINE = "#9CA3AF";
const SOFT = "#F3F4F6";

const s = StyleSheet.create({
  small: { fontSize: 8, color: MUTED },
  bold: { fontFamily: "Helvetica-Bold" },
  h2: { fontFamily: "Helvetica-Bold", fontSize: 11.5 },
  p: { marginBottom: 4, lineHeight: 1.4 },
  label: { fontSize: 7.5, color: MUTED, textTransform: "uppercase", marginBottom: 1 },
});

type Ctx = { color: string; tint: string };

function H2({ children, c }: { children: React.ReactNode; c: Ctx }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8, marginBottom: 6 }} minPresenceAhead={50} wrap={false}>
      <View style={{ width: 4, height: 14, backgroundColor: c.color, marginRight: 6 }} />
      <Text style={s.h2}>{children}</Text>
    </View>
  );
}

function Field({ label, value, width = "50%" }: { label: string; value: string | null | undefined; width?: string }) {
  return (
    <View style={{ width, paddingRight: 8, marginBottom: 6 }}>
      <Text style={s.label}>{label}</Text>
      <Text>{value || "—"}</Text>
    </View>
  );
}

function Lines({ text }: { text: string | null | undefined }) {
  if (!text) return <Text style={s.small}>—</Text>;
  return <>{text.split("\n").filter((l) => l.trim()).map((l, i) => <Text key={i} style={s.p}>{l}</Text>)}</>;
}

// ------------------------------------------------------------------ Organigrama

function chartScale(roots: OrgChartPdfNode[]) {
  const row = roots.length === 1 ? Math.max(1, roots[0]!.children.length) : roots.length;
  const width = Math.min(150, Math.max(78, (712 - (row - 1) * 10) / row));
  return { width, font: width < 100 ? 6.5 : width < 125 ? 7.5 : 8.5 };
}

function PdfBox({ n, depth, w, font }: { n: OrgChartPdfNode; depth: number; w: number; font: number }) {
  const color = levelColor(depth);
  const avatar = Math.max(14, Math.min(20, w / 7));
  return (
    <View wrap={false} style={{ width: w, borderWidth: 0.75, borderColor: LINE, borderRadius: 4, backgroundColor: "#FFFFFF" }}>
      <View style={{ backgroundColor: color, paddingVertical: 4, paddingHorizontal: 4, borderTopLeftRadius: 3, borderTopRightRadius: 3 }}>
        {n.people.map((p, i) => (
          <View key={i} style={{ flexDirection: "row", alignItems: "center", marginBottom: i < n.people.length - 1 ? 2 : 0 }}>
            {p.photo
              // eslint-disable-next-line jsx-a11y/alt-text -- Image de react-pdf no admite alt
              ? <Image src={p.photo} style={{ width: avatar, height: avatar, borderRadius: avatar / 2, marginRight: 4, objectFit: "cover" }} />
              : <View style={{ width: avatar, height: avatar, borderRadius: avatar / 2, backgroundColor: "#FFFFFF", marginRight: 4, alignItems: "center", justifyContent: "center" }}><Text style={{ ...s.bold, fontSize: avatar * 0.42, color }}>{p.initials}</Text></View>}
            <Text style={{ ...s.bold, fontSize: font + 0.5, color: "#FFFFFF", flexShrink: 1 }}>{p.name}</Text>
          </View>
        ))}
        {(n.people.length === 0 || n.vacant > 0) && (
          <View style={{ flexDirection: "row", alignItems: "center", marginTop: n.people.length ? 2 : 0 }}>
            <View style={{ width: avatar, height: avatar, borderRadius: avatar / 2, borderWidth: 1, borderColor: "#FFFFFF", borderStyle: "dashed", marginRight: 4, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: avatar * 0.45, color: "#FFFFFF" }}>?</Text></View>
            <Text style={{ fontSize: font, color: "#FFFFFF" }}>{n.people.length === 0 ? "Puesto vacante" : `${n.vacant} vacante(s)`}</Text>
          </View>
        )}
      </View>
      <View style={{ paddingVertical: 4, paddingHorizontal: 4, alignItems: "center" }}>
        <Text style={{ ...s.bold, fontSize: font + 0.5, textAlign: "center" }}>{n.title}</Text>
        <Text style={{ fontSize: font - 0.5, color: MUTED, textAlign: "center" }}>{n.department ?? "Sin departamento"}</Text>
      </View>
    </View>
  );
}

const V = (h: number) => <View style={{ width: 0.9, height: h, backgroundColor: INK }} />;

function Column({ n, depth, w, font }: { n: OrgChartPdfNode; depth: number; w: number; font: number }) {
  return (
    <View style={{ alignItems: "center" }}>
      <PdfBox n={n} depth={depth} w={w} font={font} />
      {n.children.map((c, i) => (
        <View key={i} style={{ alignItems: "center" }}>
          {V(8)}
          <Column n={c} depth={depth + 1} w={depth >= 2 ? w - 8 : w} font={font} />
        </View>
      ))}
    </View>
  );
}

function Row({ nodes, depth, w, font }: { nodes: OrgChartPdfNode[]; depth: number; w: number; font: number }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "center" }}>
      {nodes.map((c, i) => (
        <View key={i} style={{ alignItems: "center", paddingHorizontal: 5, paddingTop: 10, position: "relative" }}>
          <View style={{ position: "absolute", top: 0, left: "50%", width: 0.9, height: 10, backgroundColor: INK }} />
          {nodes.length > 1 && <View style={{ position: "absolute", top: 0, height: 0.9, backgroundColor: INK, left: i === 0 ? "50%" : 0, right: i === nodes.length - 1 ? "50%" : 0 }} />}
          <Column n={c} depth={depth} w={w} font={font} />
        </View>
      ))}
    </View>
  );
}

export function OrgChartBody({ d }: { d: OrgChartData; c: Ctx }) {
  if (!d.roots.length) return <Text style={s.small}>Aún no hay puestos registrados en este organigrama.</Text>;
  const { width, font } = chartScale(d.roots);
  return (
    <View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 10 }}>
        <Text style={s.small}>{d.total} colaborador(es) · {d.vacant} plaza(s) vacante(s)</Text>
        <View style={{ flexDirection: "row" }}>
          {["Nivel 1", "Nivel 2", "Nivel 3", "Nivel 4+"].map((l, i) => (
            <View key={l} style={{ flexDirection: "row", alignItems: "center", marginLeft: 8 }}>
              <View style={{ width: 8, height: 8, backgroundColor: levelColor(i), marginRight: 3 }} /><Text style={s.small}>{l}</Text>
            </View>
          ))}
        </View>
      </View>
      {d.roots.length === 1 ? (
        <View style={{ alignItems: "center" }}>
          <PdfBox n={d.roots[0]!} depth={0} w={Math.max(width, 130)} font={font} />
          {d.roots[0]!.children.length > 0 && <>{V(10)}<Row nodes={d.roots[0]!.children} depth={1} w={width} font={font} /></>}
        </View>
      ) : (
        <View style={{ flexDirection: "row", justifyContent: "center" }}>
          {d.roots.map((r, i) => <View key={i} style={{ paddingHorizontal: 5 }}><Column n={r} depth={0} w={width} font={font} /></View>)}
        </View>
      )}
    </View>
  );
}

// ------------------------------------------------------------------ Descripción del puesto

export function PositionDescriptionBody({ d, c }: { d: PositionDescriptionData; c: Ctx }) {
  const p = d.position;
  return (
    <View>
      <View style={{ borderWidth: 0.75, borderColor: LINE, backgroundColor: SOFT, padding: 8, flexDirection: "row", flexWrap: "wrap", marginBottom: 6 }}>
        {d.person && <Field label="Colaborador" value={d.person.name} />}
        {d.person && <Field label="No. de empleado" value={d.person.number} width="25%" />}
        {d.person && <Field label="Fecha de ingreso" value={d.person.hireDate} width="25%" />}
        <Field label="Puesto" value={p.title} />
        <Field label="Departamento" value={p.department} width="25%" />
        <Field label="Sucursal" value={p.scope} width="25%" />
        <Field label="Jefe directo (puesto)" value={p.boss ?? "Nivel más alto"} />
        <Field label="Jefe directo (persona)" value={p.bossPerson} />
        {d.person && <Field label="Tipo de contratación" value={d.person.employmentType} />}
        {p.subordinates.length > 0 && <Field label="Puestos a su cargo" value={p.subordinates.join(", ")} width="100%" />}
      </View>
      <H2 c={c}>Objetivo del puesto</H2>
      <Lines text={p.objective} />
      <H2 c={c}>Responsabilidades</H2>
      {d.responsibilities.length === 0 ? <Text style={s.small}>Sin responsabilidades documentadas.</Text> : d.responsibilities.map((g) => (
        <View key={g.frequency} style={{ marginBottom: 6 }} wrap={false}>
          <Text style={{ ...s.bold, fontSize: 9, color: c.color, marginBottom: 2 }}>{g.frequency}</Text>
          {g.items.map((r, i) => (
            <View key={i} style={{ flexDirection: "row", marginBottom: 2 }}>
              <Text style={{ width: 12 }}>{i + 1}.</Text>
              <Text style={{ flex: 1 }}>{r.description}{r.evidence ? <Text style={s.small}>  (Evidencia: {r.evidence})</Text> : null}</Text>
            </View>
          ))}
        </View>
      ))}
      <H2 c={c}>Perfil y habilidades</H2>
      <Lines text={p.profile} />
      {p.functions ? <><H2 c={c}>Funciones generales</H2><Lines text={p.functions} /></> : null}
      {p.indicators ? <><H2 c={c}>Indicadores de desempeño</H2><Lines text={p.indicators} /></> : null}
      {p.authority ? <><H2 c={c}>Autoridad y decisiones</H2><Lines text={p.authority} /></> : null}
      {d.procedures.length > 0 && <><H2 c={c}>Procedimientos que aplica</H2>{d.procedures.map((x, i) => <Text key={i}>• {x}</Text>)}</>}
    </View>
  );
}

// ------------------------------------------------------------------ Horarios

function CellBox({ cell, compact, c }: { cell: ScheduleCell; compact?: boolean; c: Ctx }) {
  const bg = cell.kind === "rest" ? "#FDE8E8" : cell.kind === "absence" ? "#FEF3C7" : cell.kind === "work" ? c.tint : "#FFFFFF";
  return (
    <View style={{ flex: 1, minHeight: compact ? 22 : 46, borderLeftWidth: 0.5, borderLeftColor: LINE, backgroundColor: bg, padding: compact ? 2 : 4, justifyContent: "center", alignItems: "center" }}>
      <Text style={{ ...(cell.kind !== "work" ? s.bold : {}), fontSize: compact ? 7 : 10, textAlign: "center", color: cell.kind === "rest" ? "#B91C1C" : INK }}>{cell.label}</Text>
      {cell.detail ? <Text style={{ fontSize: compact ? 6 : 7.5, color: MUTED, textAlign: "center" }}>{cell.detail}</Text> : null}
    </View>
  );
}

export function ScheduleIndividualBody({ d, c }: { d: ScheduleIndividualData; c: Ctx }) {
  return (
    <View>
      <View style={{ borderWidth: 0.75, borderColor: LINE, backgroundColor: SOFT, padding: 8, flexDirection: "row", flexWrap: "wrap", marginBottom: 8 }}>
        <Field label="Colaborador" value={d.person.name} />
        <Field label="Puesto" value={d.person.position} width="25%" />
        <Field label="Sucursal" value={d.person.branch} width="25%" />
        <Field label="Día(s) de descanso" value={d.restDays} width="100%" />
      </View>
      {d.weeks.map((w, wi) => (
        <View key={wi} wrap={false} style={{ marginBottom: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 3 }}>
            <Text style={{ ...s.bold, fontSize: 10 }}>{w.label}</Text>
            <Text style={s.small}>Horas de la semana: {w.hours}</Text>
          </View>
          <View style={{ borderWidth: 0.75, borderColor: INK }}>
            <View style={{ flexDirection: "row", backgroundColor: c.color }}>
              {w.days.map((day) => (
                <View key={day.date} style={{ flex: 1, paddingVertical: 3, alignItems: "center", borderLeftWidth: 0.5, borderLeftColor: "#FFFFFF" }}>
                  <Text style={{ ...s.bold, color: "#FFFFFF", fontSize: 9 }}>{day.day}</Text>
                  <Text style={{ color: "#FFFFFF", fontSize: 7 }}>{day.date}</Text>
                </View>
              ))}
            </View>
            <View style={{ flexDirection: "row" }}>
              {w.days.map((day) => <CellBox key={day.date} cell={day.cell} c={c} />)}
            </View>
          </View>
        </View>
      ))}
      {d.notes.length > 0 && <View style={{ marginTop: 4 }}>{d.notes.map((n, i) => <Text key={i} style={s.small}>• {n}</Text>)}</View>}
    </View>
  );
}

export function ScheduleGeneralBody({ d, c }: { d: ScheduleGeneralData; c: Ctx }) {
  const nameW = 120;
  return (
    <View>
      <View style={{ borderWidth: 0.75, borderColor: INK }}>
        <View style={{ flexDirection: "row", backgroundColor: c.color }} fixed>
          <View style={{ width: nameW, padding: 3 }}><Text style={{ ...s.bold, color: "#FFFFFF", fontSize: 8 }}>Colaborador</Text></View>
          {d.days.map((day) => (
            <View key={day.date} style={{ flex: 1, paddingVertical: 3, alignItems: "center", borderLeftWidth: 0.5, borderLeftColor: "#FFFFFF" }}>
              <Text style={{ ...s.bold, color: "#FFFFFF", fontSize: 8 }}>{day.day}</Text>
              <Text style={{ color: "#FFFFFF", fontSize: 6.5 }}>{day.date}</Text>
            </View>
          ))}
          <View style={{ width: 34, padding: 3, alignItems: "center" }}><Text style={{ ...s.bold, color: "#FFFFFF", fontSize: 7 }}>Horas</Text></View>
        </View>
        {d.rows.map((r, i) => (
          <View key={i} style={{ flexDirection: "row", borderTopWidth: 0.5, borderTopColor: LINE }} wrap={false}>
            <View style={{ width: nameW, padding: 3, justifyContent: "center" }}>
              <Text style={{ ...s.bold, fontSize: 8 }}>{r.name}</Text>
              {r.position ? <Text style={{ fontSize: 6.5, color: MUTED }}>{r.position}</Text> : null}
            </View>
            {r.cells.map((cell, j) => <CellBox key={j} cell={cell} compact c={c} />)}
            <View style={{ width: 34, borderLeftWidth: 0.5, borderLeftColor: LINE, justifyContent: "center", alignItems: "center" }}><Text style={{ fontSize: 7.5 }}>{r.hours}</Text></View>
          </View>
        ))}
        {d.coverage.map((cv, i) => (
          <View key={`cv${i}`} style={{ flexDirection: "row", borderTopWidth: i === 0 ? 1.2 : 0.5, borderTopColor: i === 0 ? INK : LINE, backgroundColor: SOFT }} wrap={false}>
            <View style={{ width: nameW, padding: 3 }}><Text style={{ ...s.bold, fontSize: 7.5 }}>{cv.label}</Text></View>
            {cv.values.map((v, j) => (
              <View key={j} style={{ flex: 1, borderLeftWidth: 0.5, borderLeftColor: LINE, padding: 2, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 7, ...(v.ok ? {} : { ...s.bold, color: "#B91C1C" }) }}>{v.text}</Text>
              </View>
            ))}
            <View style={{ width: 34, borderLeftWidth: 0.5, borderLeftColor: LINE }} />
          </View>
        ))}
      </View>
      <Text style={{ ...s.small, marginTop: 4 }}>Total de horas programadas: {d.hours}. Cobertura: «M» = mañana, «T» = tarde; en rojo y con «FALTA» cuando hay menos personal del mínimo.</Text>
      {d.alerts.length > 0 && (
        <View style={{ marginTop: 6, borderWidth: 0.75, borderColor: "#B91C1C", padding: 6 }} wrap={false}>
          <Text style={{ ...s.bold, color: "#B91C1C", marginBottom: 2 }}>Faltas de personal detectadas</Text>
          {d.alerts.slice(0, 20).map((a, i) => <Text key={i} style={{ fontSize: 8 }}>• {a}</Text>)}
        </View>
      )}
    </View>
  );
}

// ------------------------------------------------------------------ Responsabilidades

export function ResponsibilitiesBody({ d, c }: { d: ResponsibilitiesData; c: Ctx }) {
  return (
    <View>
      <View style={{ borderWidth: 0.75, borderColor: LINE, backgroundColor: SOFT, padding: 8, flexDirection: "row", flexWrap: "wrap", marginBottom: 6 }}>
        <Field label="Colaborador" value={d.person.name} />
        <Field label="Puesto" value={d.person.position} width="25%" />
        <Field label="Sucursal" value={d.person.branch} width="25%" />
        <Field label="Jefe directo" value={d.person.boss} width="100%" />
      </View>
      {d.groups.length === 0 ? <Text style={s.small}>El puesto aún no tiene responsabilidades documentadas.</Text> : d.groups.map((g) => (
        <View key={g.frequency} style={{ marginBottom: 6 }}>
          <H2 c={c}>{g.frequency}</H2>
          {g.items.map((r, i) => (
            <View key={i} style={{ flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: LINE, paddingVertical: 3 }} wrap={false}>
              <View style={{ width: 11, height: 11, borderWidth: 0.9, borderColor: INK, marginRight: 6, marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Text>{r.description}</Text>
                {r.evidence ? <Text style={s.small}>Evidencia: {r.evidence}</Text> : null}
              </View>
            </View>
          ))}
        </View>
      ))}
      {d.procedures.length > 0 && <><H2 c={c}>Cómo se hace (procedimientos)</H2>{d.procedures.map((x, i) => <Text key={i}>• {x}</Text>)}</>}
    </View>
  );
}

// ------------------------------------------------------------------ Capacitación

export function TrainingBody({ d, c }: { d: TrainingData; c: Ctx }) {
  const weeks = [...new Set(d.items.map((i) => i.week))].sort((a, b) => a - b);
  return (
    <View>
      <View style={{ borderWidth: 0.75, borderColor: LINE, backgroundColor: SOFT, padding: 8, flexDirection: "row", flexWrap: "wrap", marginBottom: 6 }}>
        <Field label="Colaborador" value={d.person.name} />
        <Field label="Puesto" value={d.person.position} width="25%" />
        <Field label="Sucursal" value={d.person.branch} width="25%" />
        <Field label="Periodo de capacitación" value={`${d.plan.start} al ${d.plan.end}`} />
        <Field label="Capacita" value={d.plan.trainer} width="25%" />
        <Field label="Avance" value={`${d.plan.progress}%`} width="25%" />
        {d.plan.goal ? <Field label="Objetivo" value={d.plan.goal} width="100%" /> : null}
      </View>
      <H2 c={c}>Lo que debe aprender</H2>
      {d.items.length === 0 ? <Text style={s.small}>Sin temas registrados.</Text> : weeks.map((w) => (
        <View key={w} style={{ marginBottom: 6 }}>
          <Text style={{ ...s.bold, fontSize: 9, color: c.color, marginBottom: 2 }}>Semana {w}</Text>
          {d.items.filter((i) => i.week === w).map((i, k) => (
            <View key={k} style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: 0.5, borderBottomColor: LINE, paddingVertical: 2.5 }} wrap={false}>
              <View style={{ width: 11, height: 11, borderWidth: 0.9, borderColor: INK, marginRight: 6, alignItems: "center", justifyContent: "center" }}>{i.done ? <Text style={{ ...s.bold, fontSize: 8 }}>X</Text> : null}</View>
              <Text style={{ flex: 1 }}>{i.title}</Text>
              <Text style={s.small}>{i.done ? `Aprendido ${i.doneAt ?? ""}` : "Pendiente"}</Text>
            </View>
          ))}
        </View>
      ))}
      {d.materials.length > 0 && <><H2 c={c}>Material de apoyo</H2>{d.materials.map((m, i) => <Text key={i}>• {m.title} ({m.kind} · {m.audience})</Text>)}</>}
      {d.plan.finalResult ? (
        <View wrap={false}>
          <H2 c={c}>Evaluación al final del periodo de prueba</H2>
          <Text style={s.bold}>{d.plan.finalResult}</Text>
          <Lines text={d.plan.finalNotes} />
        </View>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ Cartel de vacante

export function JobPosterBody({ d, c }: { d: JobPosterData; c: Ctx }) {
  return (
    <View>
      <View style={{ backgroundColor: c.color, padding: 18, alignItems: "center", marginBottom: 14 }}>
        <Text style={{ ...s.bold, color: "#FFFFFF", fontSize: 30 }}>¡ESTAMOS CONTRATANDO!</Text>
        <Text style={{ ...s.bold, color: "#FFFFFF", fontSize: 22, marginTop: 6, textAlign: "center" }}>{d.title}</Text>
        <Text style={{ color: "#FFFFFF", fontSize: 12, marginTop: 4 }}>{d.branch}</Text>
      </View>
      <View style={{ flexDirection: "row", marginBottom: 10 }}>
        {d.schedule ? <View style={{ flex: 1, borderWidth: 1, borderColor: INK, padding: 8, marginRight: d.salary ? 8 : 0 }}><Text style={s.label}>Horario</Text><Text style={{ fontSize: 13, ...s.bold }}>{d.schedule}</Text></View> : null}
        {d.salary ? <View style={{ flex: 1, borderWidth: 1, borderColor: INK, padding: 8 }}><Text style={s.label}>Sueldo</Text><Text style={{ fontSize: 13, ...s.bold }}>{d.salary}</Text></View> : null}
      </View>
      {d.description ? <View style={{ marginBottom: 8 }}><Text style={{ ...s.bold, fontSize: 14, color: c.color, marginBottom: 3 }}>¿Qué harás?</Text><Text style={{ fontSize: 12, lineHeight: 1.4 }}>{d.description}</Text></View> : null}
      {d.requirements ? <View style={{ marginBottom: 8 }}><Text style={{ ...s.bold, fontSize: 14, color: c.color, marginBottom: 3 }}>Requisitos</Text><Text style={{ fontSize: 12, lineHeight: 1.4 }}>{d.requirements}</Text></View> : null}
      {d.offer ? <View style={{ marginBottom: 8 }}><Text style={{ ...s.bold, fontSize: 14, color: c.color, marginBottom: 3 }}>Te ofrecemos</Text><Text style={{ fontSize: 12, lineHeight: 1.4 }}>{d.offer}</Text></View> : null}
      <View style={{ borderWidth: 2, borderColor: c.color, padding: 12, marginTop: 10, alignItems: "center" }} wrap={false}>
        <Text style={{ ...s.bold, fontSize: 14 }}>{d.url ? "Envía tu solicitud en:" : "Pide informes en la caja de la tienda"}</Text>
        {d.url ? <Text style={{ fontSize: 11, marginTop: 4, color: c.color }}>{d.url}</Text> : null}
        <Text style={{ ...s.small, marginTop: 6 }}>O pregunta por la persona encargada en esta sucursal.</Text>
      </View>
    </View>
  );
}
