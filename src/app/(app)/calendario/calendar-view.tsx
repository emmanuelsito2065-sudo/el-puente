"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import multiMonthPlugin from "@fullcalendar/multimonth";
import interactionPlugin from "@fullcalendar/interaction";
import esLocale from "@fullcalendar/core/locales/es";

const SOURCES = [
  ["events", "Eventos"], ["tasks", "Tareas"], ["meetings", "Reuniones"], ["interviews", "Entrevistas"], ["maintenance", "Mantenimiento"],
  ["finance", "Vencimientos y cierres"], ["timeoff", "Ausencias"], ["training", "Capacitación"], ["marketing", "Marketing"],
] as const;

export function CalendarView({ timeZone, legend }: { timeZone: string; legend: { name: string; color: string }[] }) {
  const router = useRouter();
  const [active, setActive] = React.useState<string[]>(SOURCES.map((s) => s[0]));
  const ref = React.useRef<FullCalendar>(null);
  React.useEffect(() => { ref.current?.getApi().refetchEvents(); }, [active]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-xs">
        {SOURCES.map(([k, l]) => (
          <label key={k} className="flex items-center gap-1.5 rounded-full border border-border bg-white px-2.5 py-1">
            <input type="checkbox" className="accent-brand" checked={active.includes(k)} onChange={(e) => setActive(e.target.checked ? [...active, k] : active.filter((x) => x !== k))} />{l}
          </label>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-muted">{legend.map((l) => <span key={l.name} className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: l.color }} />{l.name}</span>)}</div>
      <div className="card p-3">
        <FullCalendar
          ref={ref}
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, multiMonthPlugin, interactionPlugin]}
          locale={esLocale}
          timeZone={timeZone}
          initialView="dayGridMonth"
          headerToolbar={{ left: "prev,next today", center: "title", right: "timeGridDay,timeGridWeek,dayGridMonth,multiMonthYear,listMonth" }}
          buttonText={{ day: "Día", week: "Semana", month: "Mes", year: "Año", list: "Lista", today: "Hoy" }}
          height="auto"
          nowIndicator
          dayMaxEvents={4}
          events={(info, success, failure) => {
            fetch(`/api/calendar?start=${encodeURIComponent(info.startStr)}&end=${encodeURIComponent(info.endStr)}&fuentes=${active.join(",")}`, { credentials: "same-origin" })
              .then((r) => (r.ok ? r.json() : Promise.reject(new Error("No se pudo cargar el calendario"))))
              .then(success)
              .catch(failure);
          }}
          eventClick={(arg) => {
            arg.jsEvent.preventDefault();
            if (arg.event.url) router.push(arg.event.url);
          }}
        />
      </div>
    </div>
  );
}
