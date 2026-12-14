import { siDiscord } from "simple-icons";
import { linkDiscord, unlinkDiscord } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

const LINK_FORM = "discord-vincular";
const UNLINK_FORM = "discord-desvincular";

/**
 * Los formularios de vincular y desvincular. Van fuera del formulario de
 * Editar perfil (no se anidan) y sus botones los usan con el atributo form.
 */
export function DiscordLinkForms() {
  return (
    <>
      <form id={LINK_FORM} action={linkDiscord} hidden />
      <form id={UNLINK_FORM} action={unlinkDiscord} hidden />
    </>
  );
}

/**
 * En Editar perfil: el Discord vinculado con la casilla para mostrarlo, o el
 * botón para vincularlo. La casilla se guarda con el resto del perfil.
 */
export function DiscordLink({
  username,
  shown,
  canUnlink,
}: {
  username: string | null;
  shown: boolean;
  canUnlink: boolean;
}) {
  return (
    <div className="grid gap-2 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2.5">
          <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className="size-5 text-[#5865F2]">
            <path d={siDiscord.path} />
          </svg>
          {username ? (
            <span>
              Discord: <span className="font-semibold">{username}</span>{" "}
              <span className="text-sm text-muted-foreground">· vinculado</span>
            </span>
          ) : (
            <span>Discord sin vincular</span>
          )}
        </p>
        {username ? (
          canUnlink && (
            <Button type="submit" form={UNLINK_FORM} variant="outline" size="sm">
              Desvincular
            </Button>
          )
        ) : (
          <Button type="submit" form={LINK_FORM} size="sm">
            Vincular Discord
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {username
          ? "Viene de Discord, así que siempre es el correcto. Si lo muestras, solo lo ven quienes iniciaron sesión, y al picarle se copia. En scrims confirmadas y duos aceptados el otro lo ve aunque no lo muestres."
          : "Lo tomamos directo de Discord, así nadie puede poner uno falso. Tú decides si se ve en tu perfil."}
      </p>
      {username && (
        <label className="flex items-start gap-2 text-sm">
          <input type="hidden" name="discord_vinculado" value="1" />
          <Checkbox name="mostrar_discord" defaultChecked={shown} className="mt-0.5" />
          Mostrar mi Discord en mi perfil
        </label>
      )}
    </div>
  );
}
