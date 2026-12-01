import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { unlinkRiotAccount } from "@/app/perfil/riot/actions";
import { CenteredCard } from "@/components/centered-card";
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

function LinkedAccount({ id, riotId, server, rank }: Account) {
  return (
    <li className="grid gap-3 p-4">
      <dl className="grid gap-2 text-sm">
        <div>
          <dt className="text-muted-foreground">Riot ID en {server}</dt>
          <dd className="break-words text-base font-medium">{riotId}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Rango de SoloQ</dt>
          <dd>{rank}</dd>
        </div>
      </dl>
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
    <section aria-labelledby="verificar" className="grid gap-4">
      <h2 id="verificar" className="break-words font-semibold">
        Verifica {riotId}
      </h2>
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
    </section>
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
    <div className="grid gap-6">
      {/* Siempre presente: así el lector de pantalla anuncia el cambio. */}
      <p role="status" className="text-sm font-medium empty:sr-only">
        {statusMessage(accounts.length > 0 && !verification, verification)}
      </p>
      {accounts.length > 0 && (
        <ul aria-label="Cuentas vinculadas" className="divide-y rounded-xl border">
          {accounts.map((account) => (
            <LinkedAccount key={account.id} {...account} />
          ))}
        </ul>
      )}
      {pending && <PendingVerification {...pending} />}
      {free.length > 0 && (
        <section aria-labelledby="vincular" className="grid gap-3">
          <h2 id="vincular" className="font-semibold">
            {accounts.length > 0 ? "Vincular otra cuenta" : "Vincular una cuenta"}
          </h2>
          <p className="text-sm text-muted-foreground">
            Una por servidor. Para jugar un torneo necesitas la de su servidor.
          </p>
          <RiotSearchForm isRetry={pending !== null} servers={free} />
        </section>
      )}
    </div>
  );
}

export default function RiotPage() {
  return (
    <>
      <SiteHeader checkRiot={false} />
      <CenteredCard
        title="Cuentas de Riot"
        description="Tus Riot ID y tus rangos serán públicos."
      >
        <div className="grid gap-6">
          <Suspense fallback={<p>Cargando…</p>}>
            <RiotAccount />
          </Suspense>
          <Link
            href="/perfil"
            className="text-sm underline underline-offset-4"
          >
            Volver a mi perfil
          </Link>
        </div>
      </CenteredCard>
    </>
  );
}
