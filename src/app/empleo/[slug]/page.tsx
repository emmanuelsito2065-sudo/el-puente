import { notFound } from "next/navigation";
import { publicVacancy } from "@/modules/recruitment/service";
import { label } from "@/lib/labels";
import { formatMXN } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { ApplicationForm } from "./application-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vacante", robots: { index: false } };

export default async function PublicVacancyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await publicVacancy(slug);
  if (!data) notFound();
  const { vacancy: v, branchName, notice } = data;
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-brand text-sm font-bold text-white">EP</span>
          <span className="font-semibold">Dulcería y Abarrotes El Puente · Bolsa de trabajo</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div className="card p-6">
          <p className="text-sm text-muted">{branchName}</p>
          <h1 className="mt-1 text-2xl font-semibold">{v.title}</h1>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <span>{label("EmploymentType", v.employmentType)}</span>
            {v.schedule && <span>Horario: {v.schedule}</span>}
            {v.showSalary && v.salaryMin && <span>Sueldo: {formatMXN(v.salaryMin)}{v.salaryMax ? ` (puede llegar hasta ${formatMXN(v.salaryMax)})` : ""}</span>}
            {v.closesAt && <span>Recibimos solicitudes hasta el {formatDate(v.closesAt)}</span>}
          </div>
          <div className="mt-5 space-y-4 text-sm">
            {v.description && <div><h2 className="font-semibold">¿Qué harás?</h2><p className="prose-content mt-1">{v.description}</p></div>}
            {v.requirements && <div><h2 className="font-semibold">Requisitos</h2><p className="prose-content mt-1">{v.requirements}</p></div>}
            {v.responsibilities && <div><h2 className="font-semibold">Te ofrecemos</h2><p className="prose-content mt-1">{v.responsibilities}</p></div>}
          </div>
        </div>
        <div className="card p-6">
          <h2 className="text-lg font-semibold">Enviar solicitud</h2>
          {notice ? <ApplicationForm slug={slug} notice={notice} /> : <p className="mt-2 text-sm text-muted">Esta vacante no está recibiendo solicitudes en este momento.</p>}
        </div>
        <p className="text-center text-xs text-muted">Solo solicitamos la información necesaria para evaluar su candidatura. No solicitamos datos sobre edad, estado civil, religión, salud ni otros datos sensibles.</p>
      </main>
    </div>
  );
}
