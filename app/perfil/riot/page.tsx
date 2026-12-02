import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { refreshRiotRank, unlinkRiotAccount } from "@/app/perfil/riot/actions";
import { ActionForm } from "@/components/action-form";
import { LocalShortDateTime } from "@/components/local-time";
import { RANK_REFRESH_MINUTES, winRate } from "@/lib/riot/ladder";
import { FormPage } from "@/components/form-page";
import { FormSection } from "@/components/form-section";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { RiotAutoCheck, RiotSearchForm } from "@/components/riot-forms";
import { getServers } from "@/lib/servers";
import { SiteHeader } from "@/components/site-header";
import { SiteImage } from "@/components/site-image";
import { requireProfile } from "@/lib/auth/session";
import {
  getLinkedAccounts,
  getVerification,
  isRiotEnabled,
} from "@/lib/riot/server";
import { RankLabel } from "@/components/rank-label";

export const metadata: Metadata = { title: "Cuentas de Riot" };

// Los íconos 0 a 28 están en todas las versiones de Data Dragon.
const ICONS_URL =
  "https://ddragon.leagueoflegends.com/cdn/16.23.1/img/profileicon";

type Verification = NonNullable<Awaited<ReturnType<typeof getVerification>>>;

/** El aviso que se anuncia al cambiar; null si no hay. */
function statusMessage(isLinked: boolean, verification: Verification | null) {
  if (isLinked) {
    return "Tu cuenta ya está vinculada. Ya puedes cambiar tu ícono.";
  }
  if (verification?.failed) {
    return `No se pudo vincular ${verification.riotId}: no pudimos confirmar el ícono a tiempo. Ya puedes cambiarlo, o busca la cuenta otra vez para recibir otro.`;
  }
  if (verification?.isRetry) {
    return "Riot todavía no muestra el ícono. Déjalo puesto: lo intentaremos una vez más en un minuto.";
  }
  return null;
}

type Account = Awaited<ReturnType<typeof getLinkedAccounts>>[number];

function LinkedAccount({ id, riotId, server, rank, points, wins, losses, updatedAt }: Account) {
  const rate = winRate(wins, losses);
  return (
    <li className="grid gap-3 p-4">
      <dl className="grid gap-2 text-sm">
        <div>
          <dt className="text-muted-foreground">Riot ID en {server}</dt>
          <dd className="break-words text-base font-medium">{riotId}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Rango de SoloQ</dt>
          <dd className="flex flex-wrap items-center gap-x-2">
            <RankLabel rank={rank} />
            {points !== null && <span>· {points} LP</span>}
            {wins !== null && losses !== null && (
              <span className="text-muted-foreground">
                · {wins} V – {losses} D{rate !== null && ` (${rate}%)`}
              </span>
            )}
          </dd>
        </div>
        {updatedAt && (
          <div>
            <dt className="text-muted-foreground">Actualizado</dt>
            <dd>
              <LocalShortDateTime iso={updatedAt} />
            </dd>
          </div>
        )}
      </dl>
      <ActionForm action={refreshRiotRank} submitLabel="Actualizar rango">
        <input type="hidden" name="cuenta_id" value={id} />
        <p className="text-xs text-muted-foreground">
          Lo vuelve a leer de Riot; puedes pedirlo cada {RANK_REFRESH_MINUTES} minutos.
        </p>
      </ActionForm>
      <ConfirmDialog
        action={unlinkRiotAccount}
        fields={{ cuenta_id: id }}
        label="Desvincular"
        ariaLabel={`Desvincular ${riotId}`}
        title="¿Desvincular la cuenta?"
        description={`${riotId} dejará de aparecer en tu perfil. Para volver a vincularla tendrás que verificarla otra vez.`}
        confirmLabel="Sí, desvincular"
      />
    </li>
  );
}

function PendingVerification({
  riotId,
  iconId,
  nextAt,
  waitSeconds,
}: Verification) {
  return (
    <FormSection
      id="verificar"
      title={`Verifica ${riotId}`}
      description="Así comprobamos que la cuenta es tuya."
    >
      <ol className="grid list-decimal gap-1 pl-5 text-sm">
        <li>En el cliente de League of Legends, abre tu perfil.</li>
        <li>Cambia tu ícono de invocador por este:</li>
      </ol>
      <SiteImage
        src={`${ICONS_URL}/${iconId}.png`}
        alt={`Ícono de invocador número ${iconId}`}
        width={96}
        height={96}
        unoptimized
        className="rounded-xl border"
      />
      <p className="text-sm">
        <strong>Déjalo puesto</strong> hasta que te avisemos si la cuenta quedó
        vinculada o no se pudo. Puedes usar otras páginas de este sitio, pero
        mantén alguna abierta: Riot tarda unos minutos en mostrar el cambio.
      </p>
      <RiotAutoCheck key={nextAt} waitSeconds={waitSeconds} />
    </FormSection>
  );
}

async function RiotAccount() {
  const { userId } = await requireProfile();
  if (!isRiotEnabled()) notFound();

  const [accounts, verification, servers] = await Promise.all([
    getLinkedAccounts(userId),
    getVerification(userId),
    getServers(),
  ]);
  const pending = verification?.failed ? null : verification;
  // Una por servidor: solo se ofrecen los que le faltan.
  const free = servers.filter(
    ({ code }) => !accounts.some(({ server }) => server === code),
  );

  return (
    <>
      {/* Siempre presente: así el lector de pantalla anuncia el cambio. */}
      <p role="status" className="pt-6 text-sm font-medium empty:sr-only">
        {statusMessage(accounts.length > 0 && !verification, verification)}
      </p>
      {accounts.length > 0 && (
        <FormSection
          id="vinculadas"
          title="Cuentas vinculadas"
          description="Sus Riot ID y rangos se ven en tu perfil."
        >
          <ul aria-label="Cuentas vinculadas" className="-my-2 divide-y">
            {accounts.map((account) => (
              <LinkedAccount key={account.id} {...account} />
            ))}
          </ul>
        </FormSection>
      )}
      {pending && <PendingVerification {...pending} />}
      {free.length > 0 && (
        <FormSection
          id="vincular"
          title={accounts.length > 0 ? "Vincular otra cuenta" : "Vincular una cuenta"}
          description="Una por servidor. Para jugar un torneo necesitas la de su servidor."
        >
          <RiotSearchForm isRetry={pending !== null} servers={free} />
        </FormSection>
      )}
    </>
  );
}

export default function RiotPage() {
  return (
    <>
      <SiteHeader checkRiot={false} />
      <FormPage
        title="Cuentas de Riot"
        description="Tus Riot ID y tus rangos serán públicos."
        back={{ href: "/perfil", label: "Editar perfil" }}
      >
        <Suspense fallback={<p className="py-8">Cargando…</p>}>
          <RiotAccount />
        </Suspense>
      </FormPage>
    </>
  );
}
