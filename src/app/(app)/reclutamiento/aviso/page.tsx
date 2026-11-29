import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { Section } from "@/components/shared/page";
import { EntityForm } from "@/components/shared/entity-form";
import { setSettingAction } from "@/app/actions/settings";
import { getSetting } from "@/server/services/settings";

export const metadata = { title: "Aviso de privacidad" };

export default async function PrivacyNoticePage() {
  const ctx = await requirePage("recruitment:view");
  const [notice, version] = await Promise.all([getSetting(ctx.orgId, "recruitment.privacyNotice"), getSetting(ctx.orgId, "recruitment.privacyNoticeVersion")]);
  const canEdit = can(ctx, "settings:manage", null);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Section title="Aviso de privacidad vigente para candidatos" description={`Versión ${version}. Se muestra en el formulario público y cada consentimiento guarda la versión aceptada.`}>
        {notice ? <p className="prose-content">{notice}</p> : (
          <div className="rounded-md bg-warning-soft p-3 text-sm text-warning">
            <strong>Pendiente — requiere decisión de la dirección.</strong> No hay aviso de privacidad configurado; por ello las vacantes no pueden publicarse ni recibir solicitudes. El texto debe cumplir la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (identidad y domicilio del responsable, finalidades, datos recabados, transferencias, medios para ejercer derechos ARCO y revocación del consentimiento, y mecanismo de cambios al aviso). Le recomendamos que lo revise un asesor legal.
          </div>
        )}
      </Section>
      {canEdit ? (
        <div className="space-y-6">
          <Section title="Actualizar aviso">
            <EntityForm columns={1} action={setSettingAction} hidden={{ key: "recruitment.privacyNotice", branchId: null }} defaultValues={{ value: notice }} successMessage="Aviso actualizado. Recuerde actualizar también la versión."
              fields={[{ name: "value", label: "Texto del aviso de privacidad", type: "textarea", rows: 16, required: true }, { name: "reason", label: "Motivo del cambio" }]} />
          </Section>
          <Section title="Versión del aviso">
            <EntityForm columns={1} action={setSettingAction} hidden={{ key: "recruitment.privacyNoticeVersion", branchId: null }} defaultValues={{ value: version }}
              fields={[{ name: "value", label: "Identificador de versión", required: true, placeholder: "P. ej. 2026-11" }, { name: "reason", label: "Motivo" }]} />
          </Section>
        </div>
      ) : <Section title="Edición"><p className="text-sm text-muted">Solo usuarios con permiso de configuración corporativa pueden modificar el aviso.</p></Section>}
    </div>
  );
}
