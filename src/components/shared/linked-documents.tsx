import { FileText } from "lucide-react";
import type { AuthContext } from "@/server/authz";
import { linkedDocuments } from "@/server/services/documents";
import { resolveEntity } from "@/modules/documents/entity-resolver";
import { can } from "@/server/authz";
import { UploadDialog } from "@/components/shared/upload";
import { uploadDocumentAction } from "@/app/actions/documents";
import { Section, StatusBadge } from "@/components/shared/page";
import { formatDate } from "@/lib/dates";

function size(n: number) {
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`;
}

/** Documentos vinculados a un registro, filtrados por permisos, con carga opcional. */
export async function LinkedDocuments({ ctx, entityType, entityId, title = "Documentos", roleLabel }: { ctx: AuthContext; entityType: string; entityId: string; title?: string; roleLabel?: string }) {
  const [links, resolved] = await Promise.all([linkedDocuments(ctx, entityType, entityId), resolveEntity(ctx.orgId, entityType, entityId)]);
  const canUpload = can(ctx, resolved.writePermission, resolved.branchId);
  return (
    <Section
      title={title}
      flush
      actions={canUpload ? <UploadDialog action={uploadDocumentAction} hidden={{ entityType, entityId, ...(roleLabel ? { role: roleLabel } : {}) }} defaultVisibility={resolved.defaultVisibility} /> : null}
    >
      {links.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Sin documentos.</p> : (
        <ul className="divide-y divide-border">
          {links.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-muted" />
                <div className="min-w-0">
                  {l.document.currentVersion ? (
                    <a className="block truncate text-sm font-medium hover:text-brand" href={`/api/files/${l.document.currentVersion.id}`}>{l.document.title}</a>
                  ) : <span className="text-sm">{l.document.title}</span>}
                  <p className="text-xs text-muted">{formatDate(l.document.createdAt)}{l.document.currentVersion ? ` · ${size(l.document.currentVersion.sizeBytes)}` : ""}{l.role ? ` · ${l.role}` : ""}</p>
                </div>
              </div>
              <StatusBadge group="DocumentVisibility" value={l.document.visibility} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
