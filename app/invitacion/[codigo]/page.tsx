import type { Metadata } from "next";
import Link from "next/link";
import { joinWithLink } from "@/app/equipos/actions";
import { ActionForm } from "@/components/action-form";
import { FormPage } from "@/components/form-page";
import { SiteHeader } from "@/components/site-header";
import { TeamBadge } from "@/components/team-badge";
import { Button } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth/session";
import { getInvite } from "@/lib/teams/queries";
import { inviteCodeSchema } from "@/lib/teams/schemas";
import { ButtonBone, HeadingBone, MediaBone, TextLines } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

type Params = Promise<{ codigo: string }>;

// El código no se indexa ni se comparte en la vista previa.
export const metadata: Metadata = {
  title: "Invitación a un equipo",
  robots: { index: false },
};

async function Invite({ params }: { params: Params }) {
  await requireProfile();
  const code = inviteCodeSchema.safeParse((await params).codigo);
  const invite = code.success ? await getInvite(code.data) : null;

  if (!code.success || !invite) {
    return (
      <div className="grid gap-4 py-8">
        <h2 className="text-xl font-semibold">Este enlace ya no sirve</h2>
        <p className="text-muted-foreground">
          Lo desactivaron o cambió por uno nuevo. Pide el enlace actual a quien te lo
          pasó.
        </p>
        <div>
          <Button asChild variant="outline">
            <Link href="/equipos">Ir a Mis equipos</Link>
          </Button>
        </div>
      </div>
    );
  }

  const team = (
    <div className="flex items-center gap-4">
      <TeamBadge name={invite.name} logoUrl={invite.logoUrl} size={64} />
      <h2 className="break-words text-2xl font-semibold">{invite.name}</h2>
    </div>
  );

  if (invite.isMember) {
    return (
      <div className="grid gap-4 py-8">
        {team}
        <p className="text-muted-foreground">Ya estás en este equipo.</p>
        <div>
          <Button asChild>
            <Link href={`/equipos/${invite.slug}`}>Ver el equipo</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4 py-8">
      {team}
      <p className="max-w-[65ch] text-muted-foreground">
        Te invitaron a unirte. Entrarás sin asignar: el propietario o un manager te
        dará tu lugar (titular, suplente o staff) y tu rol. Puedes salir cuando
        quieras desde la página del equipo.
      </p>
      <ActionForm action={joinWithLink} submitLabel={`Unirme a ${invite.name}`}>
        <input type="hidden" name="codigo" value={code.data} />
      </ActionForm>
    </div>
  );
}

/** Lo que se ve mientras carga, con la forma de la página. */
function InviteSkeleton() {
  return (
    <div className="grid justify-items-start gap-4 py-8">
      <MediaBone className="size-16 rounded-xl" />
      <HeadingBone className="w-56" />
      <TextLines count={1} />
      <ButtonBone className="w-36" />
    </div>
  );
}

export default function InvitePage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <FormPage narrow title="Invitación a un equipo" back={{ href: "/equipos", label: "Mis equipos" }}>
        <Deferred fallback={<InviteSkeleton />}>
          <Invite params={params} />
        </Deferred>
      </FormPage>
    </>
  );
}
