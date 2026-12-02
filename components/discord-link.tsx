import { siDiscord } from "simple-icons";
import { linkDiscord, unlinkDiscord } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";

/** En Editar perfil: el Discord vinculado, o el botón para vincularlo. */
export function DiscordLink({
  username,
  canUnlink,
}: {
  username: string | null;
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
            <form action={unlinkDiscord}>
              <Button type="submit" variant="outline" size="sm">
                Desvincular
              </Button>
            </form>
          )
        ) : (
          <form action={linkDiscord}>
            <Button type="submit" size="sm">
              Vincular Discord
            </Button>
          </form>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {username
          ? "Se ve en tu perfil para todos; al picarle, se copia. Viene de Discord, así que siempre es el correcto."
          : "Lo tomamos directo de Discord, así nadie puede poner uno falso. Se ve en tu perfil y al picarle se copia."}
      </p>
    </div>
  );
}
