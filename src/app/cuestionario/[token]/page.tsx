import { publicQuestionnaire } from "@/modules/recruitment/service";
import { QuestionnaireForm } from "./questionnaire-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cuestionario", robots: { index: false } };

export default async function PublicQuestionnairePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await publicQuestionnaire(token);
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-brand text-sm font-bold text-white">EP</span>
          <span className="font-semibold">Dulcería y Abarrotes El Puente · Proceso de selección</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        {!data ? (
          <div className="card p-6"><h1 className="text-lg font-semibold">Enlace no disponible</h1><p className="mt-2 text-sm text-muted">El cuestionario ya fue respondido o el enlace no es válido.</p></div>
        ) : (
          <div className="card p-6">
            <h1 className="text-xl font-semibold">{data.questionnaire.name}</h1>
            <p className="mt-1 text-sm text-muted">Hola, {data.application.firstName}. Vacante: {data.application.vacancy.title}. Elija la opción que mejor describa lo que haría. No hay límite de tiempo; solo puede enviarse una vez.</p>
            <QuestionnaireForm
              token={token}
              questions={data.questionnaire.questions.map((q) => ({ id: q.id, criterion: q.criterion, text: q.text, type: q.type, required: q.required, options: q.options.map((o) => ({ id: o.id, label: o.label })) }))}
            />
          </div>
        )}
      </main>
    </div>
  );
}
