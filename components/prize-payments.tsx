import Link from "next/link";
import { verifyPrize, voidPrize } from "@/app/torneos/prize-actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ProofForm } from "@/components/proof-form";
import { ReasonField } from "@/components/reason-field";
import { getSession } from "@/lib/auth/session";
import { formatMoney } from "@/lib/tournaments/format";
import { describePrizeState } from "@/lib/tournaments/prize";
import { getPrizePayments } from "@/lib/tournaments/prize-queries";

/**
 * Premios del torneo: el admin los paga por fuera, sube el comprobante y los
 * verifica; el capitán que cobra ve el suyo. RLS no muestra nada a los demás.
 */
export async function PrizePayments({
  tournamentId,
  canManage,
}: {
  tournamentId: number;
  canManage: boolean;
}) {
  // Anónimo no puede leer pagos_premios.
  if (!(await getSession())) return null;
  const payments = await getPrizePayments(tournamentId);
  if (payments.length === 0) return null;

  return (
    <section aria-labelledby="premios" className="grid gap-3">
      <h2 id="premios" className="text-xl font-semibold">
        Premios
      </h2>
      <ul className="divide-y rounded-xl border">
        {payments.map((payment) => (
          <li key={payment.id} className="grid gap-3 p-4">
            <div className="grid gap-1">
              <p className="break-words font-medium">
                {payment.place}.º lugar:{" "}
                <Link
                  href={`/equipos/${payment.team.slug}`}
                  className="underline-offset-4 hover:underline"
                >
                  {payment.team.nombre}
                </Link>
              </p>
              <p className="break-words text-sm">
                {formatMoney(payment.amount)} para {payment.beneficiary}, propietario
                del equipo
              </p>
              <p className="text-sm text-muted-foreground">
                {describePrizeState(payment.state)}
              </p>
              {payment.proofUrl && (
                <a
                  href={payment.proofUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-fit text-sm underline underline-offset-4"
                >
                  Ver comprobante
                  <span className="sr-only"> del {payment.place}.º lugar (se abre en otra pestaña)</span>
                </a>
              )}
            </div>
            {canManage && payment.state === "pendiente" && (
              <ProofForm paymentId={payment.id} />
            )}
            {canManage && (payment.state === "pendiente" || payment.state === "pagado") && (
              <div className="flex flex-wrap gap-2">
                {payment.state === "pagado" && (
                  <ConfirmDialog
                    action={verifyPrize}
                    fields={{ pago_id: payment.id }}
                    label="Verificar"
                    ariaLabel={`Verificar el premio del ${payment.place}.º lugar`}
                    title="¿Verificar el pago?"
                    description="Confirma que el comprobante corresponde al monto y al propietario. No se puede deshacer."
                    confirmLabel="Verificar"
                    variant="default"
                  />
                )}
                <ConfirmDialog
                  action={voidPrize}
                  fields={{ pago_id: payment.id }}
                  label="Anular"
                  ariaLabel={`Anular el premio del ${payment.place}.º lugar`}
                  title="¿Anular el premio?"
                  description="Queda en la auditoría con el motivo. No se puede deshacer."
                  confirmLabel="Anular premio"
                >
                  <ReasonField id={`motivo-premio-${payment.id}`} />
                </ConfirmDialog>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
