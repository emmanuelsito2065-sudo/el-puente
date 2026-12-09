import { redirect } from "next/navigation";

/** La página «Turnos» ahora se llama «Plantillas». */
export default function OldShiftsPage() {
  redirect("/horarios/plantillas");
}
