import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { type DuoContact } from "@/lib/duo/queries";

/** El contacto del otro jugador, una vez aceptada la postulación. */
export function DuoContactInfo({ contact }: { contact: DuoContact }) {
  return (
    <div className="grid gap-2 rounded-md border border-primary p-3 text-sm">
      <p>
        Contacto de{" "}
        <Link
          href={`/jugadores/${contact.username}`}
          className="font-semibold underline underline-offset-4"
        >
          {contact.username}
        </Link>
      </p>
      {contact.riotId ? (
        <p className="flex flex-wrap items-center gap-2">
          Riot ID: <span className="font-semibold">{contact.riotId}</span>
          <CopyButton
            value={contact.riotId}
            label={`Copiar el Riot ID ${contact.riotId}`}
          />
        </p>
      ) : (
        <p className="text-muted-foreground">
          No tiene cuenta de Riot en ese servidor.
        </p>
      )}
      {contact.discordUsername && contact.discordId ? (
        <p className="flex flex-wrap items-center gap-2">
          Discord:{" "}
          <a
            href={`https://discord.com/users/${contact.discordId}`}
            target="_blank"
            rel="noreferrer"
            className="font-semibold underline underline-offset-4"
          >
            {contact.discordUsername}
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
          <CopyButton
            value={contact.discordUsername}
            label={`Copiar el usuario de Discord ${contact.discordUsername}`}
          />
        </p>
      ) : (
        <p className="text-muted-foreground">
          No entró con Discord; búscalo por su Riot ID o su nombre de usuario.
        </p>
      )}
    </div>
  );
}
