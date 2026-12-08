import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { Section } from "@/components/shared/page";
import { EntityForm } from "@/components/shared/entity-form";
import { savePrivacyNoticeAction } from "@/app/actions/recruitment";
import { getSetting } from "@/server/services/settings";
import { PRIVACY_TEMPLATE } from "@/lib/privacy-template";

export const metadata = { title: "Aviso de privacidad" };

export default async function PrivacyNoticePage() {
  const ctx = await requirePage("recruitment:view");
  const [notice, version] = await Promise.all([getSetting(ctx.orgId, "recruitment.privacyNotice"), getSetting(ctx.orgId, "recruitment.privacyNoticeVersion")]);
  const canEdit = can(ctx, "settings:manage", null);
  return (
    <div className="space-y-6">
      {!notice && (
        <div className="rounded-lg border border-warning/40 bg-warning-soft p-4 text-sm text-warning">
          <p className="font-semibold">Falta el aviso de privacidad — sin él no se pueden publicar vacantes ni guardar candidatos.</p>
          <p className="mt-1">Es obligatorio por la Ley Federal de Protección de Datos Personales. Abajo tiene una plantilla lista: llene los datos entre [CORCHETES] y guárdela.{canEdit ? "" : " Pida a la dirección que lo registre."}</p>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Aviso vigente" description={notice ? `Versión ${version}. Lo ve cada candidato antes de enviar su solicitud, y se guarda qué versión aceptó.` : "Aún no hay aviso registrado."}>
          {notice ? <p className="prose-content text-sm">{notice}</p> : <p className="text-sm text-muted">—</p>}
        </Section>
        {canEdit ? (
          <Section title={notice ? "Actualizar aviso" : "Registrar aviso"} info="La versión se pone sola con la fecha de hoy al guardar. Los candidatos anteriores conservan la versión que aceptaron.">
            <div className="mb-3 rounded-md border border-border bg-canvas p-3 text-xs text-muted">
              <strong className="text-ink">Importante:</strong> esta plantilla es un punto de partida. Antes de usarla, <strong>revísela con un abogado</strong> para que corresponda exactamente a cómo maneja El Puente los datos.
            </div>
            <EntityForm columns={1} action={savePrivacyNoticeAction} defaultValues={{ value: notice || PRIVACY_TEMPLATE }} successMessage="Aviso guardado. La versión se actualizó con la fecha de hoy." submitLabel="Guardar aviso"
              fields={[
                { name: "value", label: "Texto del aviso", type: "textarea", rows: 22, required: true, info: "Llene todo lo que está entre [CORCHETES]: razón social, domicilio, correo de contacto y plazos. No se puede guardar si queda alguno." },
                { name: "reason", label: "Motivo del cambio (opcional)", placeholder: "P. ej. Cambio de domicilio" },
              ]} />
          </Section>
        ) : <Section title="Edición"><p className="text-sm text-muted">Solo la dirección (permiso de configuración) puede modificar el aviso.</p></Section>}
      </div>
    </div>
  );
}
