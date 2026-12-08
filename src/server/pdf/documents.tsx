/**
 * Formatos PDF profesionales (carta). Diseñados para imprimirse también en blanco y negro:
 * los cuadros llevan títulos y bordes; los niveles se escriben (Alto/Medio/Bajo), nunca dependen solo del color.
 */
import "server-only";
import * as React from "react";
import { Document, Page, View, Text, Image, StyleSheet, Font } from "@react-pdf/renderer";
import { tintColor } from "@/lib/pdf-color";
import type { IdentityBlock } from "@/lib/identity-format";
import type {
  IdentityData, ObjectiveData, ObjectiveRow, OverviewData, PestelData, PlanRow, Report, ReportMeta, RiskRow, StrategicPlanData, SwotData,
} from "@/modules/reports/types";
import type { PdfBrand } from "./brand";
import { JobPosterBody, OrgChartBody, PositionDescriptionBody, ResponsibilitiesBody, ScheduleGeneralBody, ScheduleIndividualBody, TrainingBody } from "./people";

// Sin división de palabras con guiones (el español se lee mejor completo).
Font.registerHyphenationCallback((word) => [word]);

const INK = "#1F2937";
const MUTED = "#4B5563";
const LINE = "#9CA3AF";
const SOFT = "#F3F4F6";

const s = StyleSheet.create({
  page: { fontFamily: "Helvetica", fontSize: 9.5, color: INK, paddingTop: 104, paddingBottom: 60, paddingHorizontal: 40 },
  header: { position: "absolute", top: 26, left: 40, right: 40, flexDirection: "row", alignItems: "center" },
  logoBox: { width: 92, height: 46, justifyContent: "center", alignItems: "flex-start", marginRight: 14 },
  logo: { maxWidth: 92, maxHeight: 46, objectFit: "contain" },
  headText: { flexGrow: 1, flexShrink: 1, alignItems: "flex-end" },
  title: { fontFamily: "Helvetica-Bold", fontSize: 17, lineHeight: 1.15 },
  subtitle: { fontSize: 10.5, color: INK, marginTop: 3, textAlign: "right" },
  headMeta: { fontSize: 8.5, color: MUTED, marginTop: 3, textAlign: "right" },
  rule: { position: "absolute", top: 82, left: 40, right: 40, height: 2.5 },
  draft: { position: "absolute", top: 87, left: 40, right: 40, fontSize: 8, fontFamily: "Helvetica-Bold", textAlign: "center", color: INK, borderWidth: 1, borderColor: INK, paddingVertical: 1.5 },
  footer: { position: "absolute", bottom: 26, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: MUTED, borderTopWidth: 0.75, borderTopColor: LINE, paddingTop: 5 },
  h2: { fontFamily: "Helvetica-Bold", fontSize: 12.5, marginBottom: 6, marginTop: 4 },
  h3: { fontFamily: "Helvetica-Bold", fontSize: 10.5, marginBottom: 4 },
  p: { marginBottom: 5, textAlign: "justify", lineHeight: 1.4 },
  small: { fontSize: 8, color: MUTED },
  bold: { fontFamily: "Helvetica-Bold" },
  box: { borderWidth: 0.75, borderColor: LINE, padding: 8, marginBottom: 8 },
  th: { fontFamily: "Helvetica-Bold", fontSize: 8.5, color: "#FFFFFF", paddingVertical: 4, paddingHorizontal: 4 },
  td: { fontSize: 8.5, paddingVertical: 3.5, paddingHorizontal: 4, lineHeight: 1.3 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: LINE },
});

type Ctx = { color: string; tint: string };

// ------------------------------------------------------------------ piezas comunes

function Shell({ meta, brand, children, signatures, orientation }: { meta: ReportMeta; brand: PdfBrand; children: React.ReactNode; signatures: boolean; orientation?: "portrait" | "landscape" }) {
  return (
    <Page size="LETTER" orientation={orientation ?? meta.orientation ?? "portrait"} style={s.page} wrap>
      <View style={s.header} fixed>
        <View style={s.logoBox}>{/* eslint-disable-next-line jsx-a11y/alt-text -- Image de react-pdf no admite alt */}
          {brand.logo ? <Image src={{ data: brand.logo.data, format: brand.logo.format }} style={s.logo} /> : <Text style={{ ...s.bold, fontSize: 13, color: brand.color }}>{meta.orgName}</Text>}</View>
        <View style={s.headText}>
          <Text style={{ ...s.title, color: brand.color }}>{meta.title}</Text>
          {meta.subtitle ? <Text style={s.subtitle}>{meta.subtitle}</Text> : null}
          <Text style={s.headMeta}>{meta.orgName} · {meta.scopeLabel}</Text>
        </View>
      </View>
      <View style={{ ...s.rule, backgroundColor: brand.color }} fixed />
      {meta.draft ? <Text style={s.draft} fixed>DOCUMENTO EN PREPARACIÓN (BORRADOR) — NO OFICIAL</Text> : null}
      {children}
      {signatures || meta.receipt ? <Signatures authorize={signatures} receipt={meta.receipt} /> : null}
      <View style={s.footer} fixed>
        <Text>Generado el {meta.generatedAt} por {meta.generatedBy} · Documento interno</Text>
        <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
      </View>
    </Page>
  );
}

function Signatures({ authorize = true, receipt }: { authorize?: boolean; receipt?: ReportMeta["receipt"] }) {
  const box = (title: string) => (
    <View style={{ flex: 1, borderWidth: 0.75, borderColor: LINE, padding: 10, marginHorizontal: 6 }}>
      <Text style={{ ...s.bold, fontSize: 9.5, marginBottom: 26 }}>{title}</Text>
      <View style={{ borderTopWidth: 0.75, borderTopColor: INK, paddingTop: 3 }}><Text style={s.small}>Nombre y firma</Text></View>
      <View style={{ flexDirection: "row", marginTop: 16 }}>
        <View style={{ flex: 1, borderTopWidth: 0.75, borderTopColor: INK, paddingTop: 3, marginRight: 8 }}><Text style={s.small}>Puesto</Text></View>
        <View style={{ width: 90, borderTopWidth: 0.75, borderTopColor: INK, paddingTop: 3 }}><Text style={s.small}>Fecha</Text></View>
      </View>
    </View>
  );
  return (
    <View wrap={false} style={{ marginTop: 22 }}>
      {receipt ? (
        <View style={{ borderWidth: 0.75, borderColor: INK, padding: 10, marginBottom: authorize ? 10 : 0 }}>
          <Text style={{ ...s.bold, fontSize: 10, marginBottom: 3 }}>{receipt.title}</Text>
          {receipt.note ? <Text style={{ ...s.small, marginBottom: 22 }}>{receipt.note}</Text> : <View style={{ height: 22 }} />}
          <View style={{ flexDirection: "row" }}>
            <View style={{ flex: 1, borderTopWidth: 0.75, borderTopColor: INK, paddingTop: 3, marginRight: 10 }}><Text style={s.small}>{receipt.name} — Nombre y firma</Text></View>
            <View style={{ width: 110, borderTopWidth: 0.75, borderTopColor: INK, paddingTop: 3 }}><Text style={s.small}>Fecha</Text></View>
          </View>
        </View>
      ) : null}
      {authorize ? (
        <View style={{ flexDirection: "row", marginHorizontal: -6 }}>
          {box("Elaboró")}
          {box("Autorizó")}
        </View>
      ) : null}
    </View>
  );
}

function H2({ children, c, n }: { children: React.ReactNode; c: Ctx; n?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 6, marginBottom: 7 }} minPresenceAhead={60} wrap={false}>
      <View style={{ width: 4, height: 15, backgroundColor: c.color, marginRight: 6 }} />
      <Text style={{ ...s.h2, marginBottom: 0, marginTop: 0 }}>{n ? `${n}. ` : ""}{children}</Text>
    </View>
  );
}

interface Col<T> { header: string; width: number; cell: (r: T, i: number) => React.ReactNode; align?: "left" | "right" | "center" }

function Table<T>({ c, cols, rows, empty = "Sin registros." }: { c: Ctx; cols: Col<T>[]; rows: T[]; empty?: string }) {
  return (
    <View style={{ borderWidth: 0.75, borderColor: LINE, marginBottom: 10 }}>
      <View style={{ flexDirection: "row", backgroundColor: c.color }} fixed>
        {cols.map((col) => <Text key={col.header} style={{ ...s.th, width: `${col.width}%`, textAlign: col.align ?? "left" }}>{col.header}</Text>)}
      </View>
      {rows.length === 0 ? <Text style={{ ...s.td, color: MUTED }}>{empty}</Text> : rows.map((r, i) => (
        <View key={i} style={{ ...s.row, backgroundColor: i % 2 ? c.tint : "#FFFFFF" }} wrap={false}>
          {cols.map((col) => {
            const v = col.cell(r, i);
            return <View key={col.header} style={{ width: `${col.width}%`, ...s.td }}>{typeof v === "string" || typeof v === "number" ? <Text style={{ textAlign: col.align ?? "left" }}>{v}</Text> : v}</View>;
          })}
        </View>
      ))}
    </View>
  );
}

function Progress({ pct, c }: { pct: number; c: Ctx }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={{ flexGrow: 1, height: 7, borderWidth: 0.6, borderColor: INK, marginRight: 4 }}>
        <View style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: "100%", backgroundColor: c.color }} />
      </View>
      <Text style={{ width: 26, textAlign: "right", ...s.bold }}>{pct.toFixed(0)}%</Text>
    </View>
  );
}

function Points({ items, numbered }: { items: string[]; numbered?: boolean }) {
  if (!items.length) return <Text style={s.small}>—</Text>;
  return <>{items.map((t, i) => <Text key={i} style={{ marginBottom: 1.5 }}>{numbered ? `${i + 1}. ` : "• "}{t}</Text>)}</>;
}

function Stats({ items, c }: { items: { label: string; value: string }[]; c: Ctx }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4, marginBottom: 8 }}>
      {items.map((x) => (
        <View key={x.label} style={{ width: `${100 / Math.min(items.length, 3)}%`, padding: 4 }}>
          <View style={{ borderWidth: 0.75, borderColor: LINE, borderTopWidth: 3, borderTopColor: c.color, padding: 7 }}>
            <Text style={{ ...s.bold, fontSize: 16 }}>{x.value}</Text>
            <Text style={s.small}>{x.label}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function ContextBox({ items }: { items: { label: string; value: string | null | undefined }[] }) {
  const shown = items.filter((i) => i.value);
  if (!shown.length) return null;
  return (
    <View style={{ ...s.box, backgroundColor: SOFT, flexDirection: "row", flexWrap: "wrap" }}>
      {shown.map((i) => (
        <View key={i.label} style={{ width: i.label === "Contexto" ? "100%" : "33%", marginBottom: 3 }}>
          <Text style={s.small}>{i.label}</Text>
          <Text>{i.value}</Text>
        </View>
      ))}
    </View>
  );
}

// ------------------------------------------------------------------ FODA

const SWOT = [
  { key: "STRENGTH", letter: "F", name: "Fortalezas", sub: "Interno · Positivo" },
  { key: "WEAKNESS", letter: "D", name: "Debilidades", sub: "Interno · Negativo" },
  { key: "OPPORTUNITY", letter: "O", name: "Oportunidades", sub: "Externo · Positivo" },
  { key: "THREAT", letter: "A", name: "Amenazas", sub: "Externo · Negativo" },
] as const;

function SwotBody({ d, c }: { d: SwotData; c: Ctx }) {
  const cell = (q: (typeof SWOT)[number], dark: boolean) => {
    const items = d.quadrants[q.key];
    return (
      <View style={{ width: "50%", padding: 4 }}>
        <View style={{ borderWidth: 1, borderColor: INK, minHeight: 150 }}>
          <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: dark ? c.color : c.tint, padding: 6, borderBottomWidth: 1, borderBottomColor: INK }}>
            <Text style={{ ...s.bold, fontSize: 20, color: dark ? "#FFFFFF" : INK, width: 22 }}>{q.letter}</Text>
            <View>
              <Text style={{ ...s.bold, fontSize: 11, color: dark ? "#FFFFFF" : INK }}>{q.name}</Text>
              <Text style={{ fontSize: 7.5, color: dark ? "#FFFFFF" : MUTED }}>{q.sub}</Text>
            </View>
          </View>
          <View style={{ padding: 6 }}>
            {items.length === 0 ? <Text style={s.small}>Sin elementos registrados.</Text> : items.map((i, n) => (
              <View key={n} style={{ marginBottom: 5 }} wrap={false}>
                <Text><Text style={s.bold}>{n + 1}. </Text>{i.description}</Text>
                <Text style={s.small}>Impacto {i.impact}/5{i.owner ? ` · Responsable: ${i.owner}` : ""}</Text>
                {i.evidence ? <Text style={s.small}>Evidencia: {i.evidence}</Text> : null}
                {i.actions ? <Text style={{ fontSize: 8 }}>Acción: {i.actions}</Text> : null}
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  };
  return (
    <>
      <ContextBox items={[{ label: "Análisis", value: d.analysis.title }, { label: "Fecha", value: d.analysis.date }, { label: "Ámbito", value: d.analysis.scope }, { label: "Contexto", value: d.analysis.description }]} />
      <View style={{ flexDirection: "row", marginBottom: 2 }}>
        <View style={{ width: "50%", alignItems: "center" }}><Text style={{ ...s.bold, fontSize: 8.5 }}>POSITIVO (ayuda)</Text></View>
        <View style={{ width: "50%", alignItems: "center" }}><Text style={{ ...s.bold, fontSize: 8.5 }}>NEGATIVO (perjudica)</Text></View>
      </View>
      <Text style={{ ...s.small, marginLeft: 4 }}>ORIGEN INTERNO (depende de la empresa)</Text>
      <View style={{ flexDirection: "row", marginHorizontal: -4 }}>{cell(SWOT[0], true)}{cell(SWOT[1], false)}</View>
      <Text style={{ ...s.small, marginLeft: 4, marginTop: 4 }}>ORIGEN EXTERNO (del entorno)</Text>
      <View style={{ flexDirection: "row", marginHorizontal: -4 }}>{cell(SWOT[2], false)}{cell(SWOT[3], true)}</View>
    </>
  );
}

// ------------------------------------------------------------------ PESTEL

function PestelBody({ d, c }: { d: PestelData; c: Ctx }) {
  const all = d.categories.flatMap((cat) => cat.factors.map((f) => ({ ...f, cat: cat.name })));
  return (
    <>
      <ContextBox items={[{ label: "Análisis", value: d.analysis.title }, { label: "Fecha", value: d.analysis.date }, { label: "Ámbito", value: d.analysis.scope }, { label: "Contexto", value: d.analysis.description }]} />
      <View style={{ flexDirection: "row", marginHorizontal: -3, marginBottom: 10 }}>
        {d.categories.map((cat, i) => (
          <View key={cat.key} style={{ width: `${100 / 6}%`, padding: 3 }}>
            <View style={{ borderWidth: 1, borderColor: INK, minHeight: 150 }}>
              <View style={{ backgroundColor: i % 2 ? c.tint : c.color, padding: 5, borderBottomWidth: 1, borderBottomColor: INK, alignItems: "center" }}>
                <Text style={{ ...s.bold, fontSize: 18, color: i % 2 ? INK : "#FFFFFF" }}>{cat.letter}</Text>
                <Text style={{ ...s.bold, fontSize: 9, color: i % 2 ? INK : "#FFFFFF" }}>{cat.name}</Text>
              </View>
              <Text style={{ fontSize: 6.8, color: MUTED, padding: 4, borderBottomWidth: 0.5, borderBottomColor: LINE }}>{cat.help}</Text>
              <View style={{ padding: 4 }}>
                {cat.factors.length === 0 ? <Text style={s.small}>Sin factores.</Text> : cat.factors.map((f, n) => (
                  <View key={n} style={{ marginBottom: 5 }} wrap={false}>
                    <Text style={{ fontSize: 8 }}><Text style={s.bold}>{n + 1}. </Text>{f.description}</Text>
                    <Text style={{ fontSize: 7, color: MUTED }}>Prioridad {f.score} · {f.level}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        ))}
      </View>
      <H2 c={c}>Priorización y respuesta</H2>
      <Text style={{ ...s.small, marginBottom: 4 }}>Prioridad = impacto (1-5) × probabilidad (1-5). Alto: 15 a 25 · Medio: 8 a 14 · Bajo: 1 a 7.</Text>
      <Table c={c} rows={all.sort((a, b) => b.score - a.score)} cols={[
        { header: "Categoría", width: 12, cell: (f) => f.cat },
        { header: "Factor externo", width: 34, cell: (f) => f.description },
        { header: "Imp.", width: 6, align: "center", cell: (f) => String(f.impact) },
        { header: "Prob.", width: 6, align: "center", cell: (f) => String(f.probability) },
        { header: "Prioridad", width: 10, align: "center", cell: (f) => `${f.score} (${f.level})` },
        { header: "Respuesta", width: 22, cell: (f) => f.response ?? "—" },
        { header: "Responsable", width: 10, cell: (f) => f.owner ?? "—" },
      ]} />
    </>
  );
}

// ------------------------------------------------------------------ Objetivos

function ObjectivesTable({ rows, c }: { rows: ObjectiveRow[]; c: Ctx }) {
  return (
    <Table c={c} rows={rows} empty="Sin objetivos registrados." cols={[
      { header: "Objetivo (S)", width: 25, cell: (o) => <View><Text style={s.bold}>{o.title}</Text>{o.parent ? <Text style={s.small}>Contribuye a: {o.parent}</Text> : null}</View> },
      { header: "Indicador (M)", width: 15, cell: (o) => `${o.indicator}${o.unit ? ` (${o.unit})` : ""}` },
      { header: "Inicial → Meta (A)", width: 12, cell: (o) => `${o.baseline} → ${o.target}` },
      { header: "Actual", width: 7, align: "right", cell: (o) => o.current },
      { header: "Avance", width: 13, cell: (o) => <Progress pct={o.progress} c={c} /> },
      { header: "Fecha límite (T)", width: 10, cell: (o) => `${o.dueDate}${o.overdue ? " (vencido)" : ""}` },
      { header: "Responsable", width: 9, cell: (o) => o.owner ?? "—" },
      { header: "Estado", width: 9, cell: (o) => `${o.status}\n${o.scope}` },
    ]} />
  );
}

function ObjectiveBody({ d, c }: { d: ObjectiveData; c: Ctx }) {
  const o = d.objective;
  return (
    <>
      <View style={{ ...s.box, flexDirection: "row", alignItems: "center" }}>
        <View style={{ flexGrow: 1 }}>
          <Text style={s.small}>Avance hacia la meta</Text>
          <Progress pct={o.progress} c={c} />
          <Text style={{ ...s.small, marginTop: 3 }}>Inicial {o.baseline} · Actual {o.current} · Meta {o.target} {o.unit ?? ""}</Text>
        </View>
        <View style={{ width: 150, marginLeft: 12 }}>
          <Text style={s.small}>Estado</Text><Text style={s.bold}>{o.status}{o.overdue ? " (vencido)" : ""}</Text>
          <Text style={{ ...s.small, marginTop: 3 }}>Ámbito</Text><Text>{o.scope}</Text>
        </View>
      </View>
      <H2 c={c}>Formato SMART</H2>
      <View style={{ borderWidth: 1, borderColor: INK, marginBottom: 10 }}>
        {d.smart.map((r, i) => (
          <View key={r.letter} style={{ flexDirection: "row", borderBottomWidth: i < 4 ? 0.75 : 0, borderBottomColor: LINE }} wrap={false}>
            <View style={{ width: 40, backgroundColor: i % 2 ? c.tint : c.color, alignItems: "center", justifyContent: "center", borderRightWidth: 0.75, borderRightColor: INK }}>
              <Text style={{ ...s.bold, fontSize: 20, color: i % 2 ? INK : "#FFFFFF" }}>{r.letter}</Text>
            </View>
            <View style={{ width: 120, padding: 6, borderRightWidth: 0.75, borderRightColor: LINE }}>
              <Text style={s.bold}>{r.name}</Text><Text style={s.small}>{r.question}</Text>
            </View>
            <View style={{ flex: 1, padding: 6 }}><Text>{r.answer}</Text></View>
          </View>
        ))}
      </View>
      <H2 c={c}>Relaciones</H2>
      <Table c={c} rows={d.links} cols={[{ header: "Concepto", width: 25, cell: (l) => l.label }, { header: "Detalle", width: 75, cell: (l) => l.value }]} />
      <H2 c={c}>Registro de avance</H2>
      <Table c={c} rows={d.progress} empty="Aún no se registra avance." cols={[
        { header: "Fecha", width: 15, cell: (p) => p.date }, { header: "Valor", width: 12, align: "right", cell: (p) => p.value },
        { header: "Registró", width: 23, cell: (p) => p.by ?? "—" }, { header: "Comentario", width: 50, cell: (p) => p.note ?? "" },
      ]} />
    </>
  );
}

// ------------------------------------------------------------------ Planes

function PlansBody({ rows, c }: { rows: PlanRow[]; c: Ctx }) {
  return (
    <>
      <Text style={{ ...s.small, marginBottom: 6 }}>Qué se hará, quién, cuándo, con cuánto y cómo. Las acciones se listan en el orden en que se ejecutan.</Text>
      <Table c={c} rows={rows} empty="Sin planes de acción registrados." cols={[
        { header: "Qué (plan)", width: 20, cell: (p) => <View><Text style={s.bold}>{p.title}</Text>{p.objective ? <Text style={s.small}>Objetivo: {p.objective}</Text> : null}{p.description ? <Text style={s.small}>Para qué: {p.description}</Text> : null}</View> },
        { header: "Cómo (acciones)", width: 26, cell: (p) => <Points items={p.initiatives} numbered /> },
        { header: "Quién", width: 11, cell: (p) => p.owner ?? "—" },
        { header: "Cuándo", width: 12, cell: (p) => `${p.start} a ${p.end}` },
        { header: "Cuánto", width: 10, align: "right", cell: (p) => p.budget ?? "—" },
        { header: "Riesgos", width: 12, cell: (p) => <Points items={p.risks} /> },
        { header: "Estado", width: 9, cell: (p) => `${p.status}\n${p.scope}` },
      ]} />
    </>
  );
}

// ------------------------------------------------------------------ Riesgos

function Heatmap({ rows, c }: { rows: RiskRow[]; c: Ctx }) {
  const open = rows.filter((r) => !r.closed);
  const shade = (score: number) => (score >= 15 ? { bg: c.color, fg: "#FFFFFF", t: "Alto" } : score >= 8 ? { bg: "#BDBDBD", fg: INK, t: "Medio" } : { bg: "#F2F2F2", fg: INK, t: "Bajo" });
  return (
    <View style={{ flexDirection: "row", marginBottom: 10 }} wrap={false}>
      <View style={{ width: 16, justifyContent: "center" }}><Text style={{ ...s.bold, fontSize: 8, transform: "rotate(-90deg)", width: 120, marginLeft: -52 }}>IMPACTO</Text></View>
      <View>
        {[5, 4, 3, 2, 1].map((imp) => (
          <View key={imp} style={{ flexDirection: "row" }}>
            <View style={{ width: 16, height: 46, justifyContent: "center" }}><Text style={{ ...s.bold, fontSize: 9 }}>{imp}</Text></View>
            {[1, 2, 3, 4, 5].map((prob) => {
              const score = imp * prob;
              const n = open.filter((r) => r.impact === imp && r.probability === prob).length;
              const sh = shade(score);
              return (
                <View key={prob} style={{ width: 62, height: 46, backgroundColor: sh.bg, borderWidth: 0.75, borderColor: INK, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ ...s.bold, fontSize: 10, color: sh.fg }}>{score} · {sh.t}</Text>
                  <Text style={{ fontSize: 8, color: sh.fg }}>{n ? `${n} riesgo${n > 1 ? "s" : ""}` : "—"}</Text>
                </View>
              );
            })}
          </View>
        ))}
        <View style={{ flexDirection: "row", marginLeft: 16 }}>
          {[1, 2, 3, 4, 5].map((p) => <Text key={p} style={{ width: 62, textAlign: "center", ...s.bold, fontSize: 9 }}>{p}</Text>)}
        </View>
        <Text style={{ ...s.bold, fontSize: 8, textAlign: "center", marginLeft: 16 }}>PROBABILIDAD</Text>
      </View>
      <View style={{ marginLeft: 16, flex: 1 }}>
        <Text style={s.h3}>Cómo leer la matriz</Text>
        <Text style={{ fontSize: 8.5, marginBottom: 6 }}>Cada casilla muestra el nivel (probabilidad × impacto) y cuántos riesgos abiertos tiene. Los riesgos cerrados no se cuentan.</Text>
        {[{ t: "Alto (15 a 25)", d: "Atender de inmediato.", sc: 20 }, { t: "Medio (8 a 14)", d: "Planear medidas y vigilar.", sc: 10 }, { t: "Bajo (1 a 7)", d: "Vigilar periódicamente.", sc: 3 }].map((l) => (
          <View key={l.t} style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }}>
            <View style={{ width: 14, height: 10, backgroundColor: shade(l.sc).bg, borderWidth: 0.75, borderColor: INK, marginRight: 5 }} />
            <Text style={{ fontSize: 8.5 }}><Text style={s.bold}>{l.t}: </Text>{l.d}</Text>
          </View>
        ))}
        <Text style={{ fontSize: 8.5, marginTop: 6 }}>Riesgos abiertos: <Text style={s.bold}>{open.length}</Text> · Altos: <Text style={s.bold}>{open.filter((r) => r.score >= 15).length}</Text></Text>
      </View>
    </View>
  );
}

function RisksBody({ rows, c }: { rows: RiskRow[]; c: Ctx }) {
  return (
    <>
      <Heatmap rows={rows} c={c} />
      <H2 c={c}>Registro de riesgos</H2>
      <Table c={c} rows={rows} empty="Sin riesgos registrados." cols={[
        { header: "Riesgo", width: 24, cell: (r) => <View><Text style={s.bold}>{r.title}</Text>{r.description ? <Text style={s.small}>{r.description}</Text> : null}</View> },
        { header: "P", width: 5, align: "center", cell: (r) => String(r.probability) },
        { header: "I", width: 5, align: "center", cell: (r) => String(r.impact) },
        { header: "Nivel", width: 10, align: "center", cell: (r) => `${r.score} · ${r.level}` },
        { header: "Mitigación", width: 26, cell: (r) => <Points items={r.mitigation} /> },
        { header: "Responsable", width: 12, cell: (r) => r.owner ?? "—" },
        { header: "Estado", width: 18, cell: (r) => `${r.status}\n${r.scope}` },
      ]} />
    </>
  );
}

// ------------------------------------------------------------------ Avance

function OverviewBody({ d, c }: { d: OverviewData; c: Ctx }) {
  return (
    <>
      <Stats items={d.stats} c={c} />
      <H2 c={c}>Avance de los objetivos</H2>
      {d.objectives.length === 0 ? <Text style={s.small}>Aún no se definen objetivos.</Text> : d.objectives.map((o, i) => (
        <View key={i} style={{ borderBottomWidth: 0.5, borderBottomColor: LINE, paddingVertical: 5 }} wrap={false}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ ...s.bold, flex: 1 }}>{o.title}</Text>
            <Text style={s.small}>{o.status} · vence {o.dueDate}{o.overdue ? " (vencido)" : ""}</Text>
          </View>
          <Progress pct={o.progress} c={c} />
          <Text style={s.small}>{o.indicator}: {o.current} de {o.target} {o.unit ?? ""} · {o.owner ?? "Sin responsable"} · {o.scope}</Text>
        </View>
      ))}
      <View style={{ flexDirection: "row", marginTop: 10, marginHorizontal: -5 }}>
        <View style={{ width: "40%", paddingHorizontal: 5 }}>
          <H2 c={c}>Planes por estado</H2>
          <Table c={c} rows={d.plansByStatus} cols={[{ header: "Estado", width: 70, cell: (p) => p.status }, { header: "Planes", width: 30, align: "right", cell: (p) => String(p.count) }]} />
        </View>
        <View style={{ width: "60%", paddingHorizontal: 5 }}>
          <H2 c={c}>Riesgos principales</H2>
          <Table c={c} rows={d.topRisks} empty="Sin riesgos abiertos." cols={[{ header: "Riesgo", width: 65, cell: (r) => r.title }, { header: "Nivel", width: 35, cell: (r) => `${r.score} · ${r.level}` }]} />
        </View>
      </View>
    </>
  );
}

// ------------------------------------------------------------------ Identidad

function IdentityBlocks({ blocks, c }: { blocks: IdentityBlock[]; c: Ctx }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case "quote":
            return (
              <View key={i} style={{ borderLeftWidth: 4, borderLeftColor: c.color, backgroundColor: c.tint, padding: 12, marginBottom: 10 }} wrap={false}>
                <Text style={{ fontFamily: "Helvetica-Oblique", fontSize: 14, lineHeight: 1.45 }}>“{b.text}”</Text>
              </View>
            );
          case "paragraphs":
            return <View key={i} style={{ marginBottom: 6 }}>{b.items.map((p, j) => <Text key={j} style={s.p}>{p}</Text>)}</View>;
          case "cards":
            return (
              <View key={i} style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4, marginBottom: 6 }}>
                {b.items.map((it, j) => (
                  <View key={j} style={{ width: "50%", padding: 4 }} wrap={false}>
                    <View style={{ borderWidth: 0.75, borderColor: INK, borderTopWidth: 3, borderTopColor: c.color, padding: 8, minHeight: 54 }}>
                      <Text style={{ ...s.bold, fontSize: 11, marginBottom: 2 }}>{it.title}</Text>
                      {it.text ? <Text>{it.text}</Text> : null}
                    </View>
                  </View>
                ))}
              </View>
            );
          case "list":
            return (
              <View key={i} style={{ marginBottom: 6 }}>
                {b.items.map((t, j) => (
                  <View key={j} style={{ flexDirection: "row", marginBottom: 4 }} wrap={false}>
                    <View style={{ width: 20, height: 16, backgroundColor: j % 2 ? c.tint : c.color, borderWidth: 0.75, borderColor: INK, alignItems: "center", justifyContent: "center", marginRight: 7 }}>
                      <Text style={{ ...s.bold, fontSize: 8.5, color: j % 2 ? INK : "#FFFFFF" }}>{j + 1}</Text>
                    </View>
                    <Text style={{ flex: 1, paddingTop: 2 }}>{t}</Text>
                  </View>
                ))}
              </View>
            );
          case "timeline":
            return (
              <View key={i} style={{ marginBottom: 8 }}>
                {b.items.map((t, j) => (
                  <View key={j} style={{ flexDirection: "row" }} wrap={false}>
                    <Text style={{ width: 58, ...s.bold, fontSize: 9, textAlign: "right", paddingTop: 1 }}>{t.when}</Text>
                    <View style={{ width: 22, alignItems: "center" }}>
                      <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: c.color, borderWidth: 0.75, borderColor: INK, marginTop: 2 }} />
                      {j < b.items.length - 1 ? <View style={{ width: 1.5, flexGrow: 1, backgroundColor: INK, minHeight: 8 }} /> : null}
                    </View>
                    <Text style={{ flex: 1, paddingBottom: 9, lineHeight: 1.35 }}>{t.text}</Text>
                  </View>
                ))}
              </View>
            );
          case "colors":
            return (
              <View key={i} style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 }}>
                {b.items.map((col, j) => (
                  <View key={j} style={{ width: "33.3%", padding: 4 }} wrap={false}>
                    <View style={{ borderWidth: 0.75, borderColor: INK }}>
                      <View style={{ height: 42, backgroundColor: col.hex ?? "#FFFFFF", borderBottomWidth: 0.75, borderBottomColor: INK }} />
                      <View style={{ padding: 5 }}>
                        <Text style={s.bold}>{col.name}</Text>
                        <Text style={s.small}>{col.hex ?? "Sin código"}</Text>
                        {col.note ? <Text style={{ fontSize: 8 }}>{col.note}</Text> : null}
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            );
        }
      })}
    </>
  );
}

function IdentityItem({ it, c }: { it: IdentityData["items"][number]; c: Ctx }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <View minPresenceAhead={70}>
        <Text style={{ ...s.bold, fontSize: 13, marginBottom: 2 }}>{it.title}</Text>
        <Text style={{ ...s.small, marginBottom: 8 }}>Versión {it.version} · {it.status} · {it.scope} · {it.date}</Text>
      </View>
      {it.blocks.length ? <IdentityBlocks blocks={it.blocks} c={c} /> : <Text style={s.small}>Sin contenido.</Text>}
    </View>
  );
}

function IdentityBody({ d, c, showType }: { d: IdentityData; c: Ctx; showType?: boolean }) {
  if (!showType) return <>{d.items.map((it, i) => <IdentityItem key={i} it={it} c={c} />)}</>;
  // En el plan completo: un apartado por tipo (Misión, Visión, Valores…), sin hojas a medio llenar.
  const groups: { label: string; items: IdentityData["items"] }[] = [];
  for (const it of d.items) {
    const g = groups.find((x) => x.label === it.typeLabel);
    if (g) g.items.push(it); else groups.push({ label: it.typeLabel, items: [it] });
  }
  return (
    <>
      {groups.map((g) => (
        <View key={g.label} style={{ marginBottom: 6 }}>
          <H2 c={c}>{g.label}</H2>
          {g.items.map((it, i) => <IdentityItem key={i} it={it} c={c} />)}
        </View>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ Plan estratégico completo

function Cover({ meta, brand, sections }: { meta: ReportMeta; brand: PdfBrand; sections: string[] }) {
  return (
    <Page size="LETTER" style={{ ...s.page, paddingTop: 70 }}>
      <View style={{ alignItems: "center", marginTop: 40 }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de react-pdf no admite alt */}
        {brand.logo ? <Image src={{ data: brand.logo.data, format: brand.logo.format }} style={{ maxWidth: 200, maxHeight: 110, objectFit: "contain" }} /> : null}
        <View style={{ width: 80, height: 3, backgroundColor: brand.color, marginTop: 30, marginBottom: 18 }} />
        <Text style={{ ...s.bold, fontSize: 30, color: brand.color }}>Plan estratégico</Text>
        <Text style={{ fontSize: 15, marginTop: 8 }}>{meta.orgName}</Text>
        <Text style={{ fontSize: 12, color: MUTED, marginTop: 4 }}>{meta.scopeLabel}</Text>
        <Text style={{ fontSize: 10, color: MUTED, marginTop: 4 }}>{meta.generatedAt}</Text>
      </View>
      <View style={{ marginTop: 50, marginHorizontal: 60, borderWidth: 0.75, borderColor: INK }}>
        <Text style={{ ...s.bold, fontSize: 11, padding: 8, backgroundColor: brand.color, color: "#FFFFFF" }}>Contenido</Text>
        {sections.map((t, i) => (
          <View key={t} style={{ flexDirection: "row", padding: 7, borderTopWidth: 0.5, borderTopColor: LINE }}>
            <Text style={{ ...s.bold, width: 24 }}>{i + 1}.</Text><Text>{t}</Text>
          </View>
        ))}
      </View>
      <Text style={{ position: "absolute", bottom: 30, left: 40, right: 40, fontSize: 7.5, color: MUTED, textAlign: "center" }}>
        Incluye únicamente la identidad corporativa oficial (publicada) y la información estratégica del ámbito indicado. Documento interno.
      </Text>
    </Page>
  );
}

function StrategicPlan({ meta, brand, d, c, signatures }: { meta: ReportMeta; brand: PdfBrand; d: StrategicPlanData; c: Ctx; signatures: boolean }) {
  const sections: { title: string; orientation?: "landscape"; body: React.ReactNode }[] = [];
  sections.push({ title: "Identidad corporativa", body: d.identity.length ? <IdentityBody d={{ items: d.identity }} c={c} showType /> : <Text style={s.small}>Aún no hay elementos de identidad corporativa publicados.</Text> });
  sections.push({ title: "Análisis FODA", body: d.swots.length ? d.swots.map((x, i) => <View key={i} break={i > 0}><SwotBody d={x} c={c} /></View>) : <Text style={s.small}>Sin análisis FODA registrados.</Text> });
  sections.push({ title: "Análisis PESTEL", orientation: "landscape", body: d.pestels.length ? d.pestels.map((x, i) => <View key={i} break={i > 0}><PestelBody d={x} c={c} /></View>) : <Text style={s.small}>Sin análisis PESTEL registrados.</Text> });
  sections.push({ title: "Avance estratégico", body: <OverviewBody d={d.overview} c={c} /> });
  sections.push({ title: "Objetivos SMART", orientation: "landscape", body: <ObjectivesTable rows={d.objectives} c={c} /> });
  sections.push({ title: "Planes de acción", orientation: "landscape", body: <PlansBody rows={d.plans} c={c} /> });
  sections.push({ title: "Matriz de riesgos", body: <RisksBody rows={d.risks} c={c} /> });
  return (
    <>
      <Cover meta={meta} brand={brand} sections={sections.map((x) => x.title)} />
      {sections.map((sec, i) => (
        <Shell key={sec.title} meta={{ ...meta, subtitle: `${i + 1}. ${sec.title}` }} brand={brand} orientation={sec.orientation} signatures={signatures && i === sections.length - 1}>
          {sec.body}
        </Shell>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ documento

export function ReportDocument({ report, brand, signatures }: { report: Report; brand: PdfBrand; signatures: boolean }) {
  const c: Ctx = { color: brand.color, tint: tintColor(brand.color, 0.9) };
  const { meta } = report;
  const shell = (body: React.ReactNode) => <Shell meta={meta} brand={brand} signatures={signatures}>{body}</Shell>;
  let pages: React.ReactNode;
  switch (report.kind) {
    case "swot": pages = shell(<SwotBody d={report.data} c={c} />); break;
    case "pestel": pages = shell(<PestelBody d={report.data} c={c} />); break;
    case "objective": pages = shell(<ObjectiveBody d={report.data} c={c} />); break;
    case "objectives": pages = shell(<><Text style={{ ...s.small, marginBottom: 6 }}>Específicos (S), medibles (M), alcanzables (A), relevantes (R) y con fecha (T). El avance se calcula entre el valor inicial y la meta.</Text><ObjectivesTable rows={report.data.rows} c={c} /></>); break;
    case "plans": pages = shell(<PlansBody rows={report.data.rows} c={c} />); break;
    case "risks": pages = shell(<RisksBody rows={report.data.rows} c={c} />); break;
    case "overview": pages = shell(<OverviewBody d={report.data} c={c} />); break;
    case "identity": pages = shell(<IdentityBody d={report.data} c={c} />); break;
    case "org-chart": pages = shell(<OrgChartBody d={report.data} c={c} />); break;
    case "position-description": pages = shell(<PositionDescriptionBody d={report.data} c={c} />); break;
    case "schedule-individual": pages = shell(<ScheduleIndividualBody d={report.data} c={c} />); break;
    case "schedule-general": pages = shell(<ScheduleGeneralBody d={report.data} c={c} />); break;
    case "responsibilities": pages = shell(<ResponsibilitiesBody d={report.data} c={c} />); break;
    case "training": pages = shell(<TrainingBody d={report.data} c={c} />); break;
    case "job-poster": pages = shell(<JobPosterBody d={report.data} c={c} />); break;
    case "strategic-plan": pages = <StrategicPlan meta={meta} brand={brand} d={report.data} c={c} signatures={signatures} />; break;
  }
  return (
    <Document title={`${meta.title}${meta.subtitle ? ` — ${meta.subtitle}` : ""}`} author={meta.orgName} creator="El Puente Business Management" producer="El Puente Business Management" language="es-MX">
      {pages}
    </Document>
  );
}
