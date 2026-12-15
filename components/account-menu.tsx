"use client";

import Image from "next/image";
import Link from "next/link";
import { signOut } from "@/app/auth/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * Menú de la cuenta. username: null si falta crear el perfil o si la cuenta
 * está anonimizada (anonymized), que solo puede salir.
 */
export function AccountMenu({
  username,
  avatarUrl,
  anonymized,
}: {
  username: string | null;
  avatarUrl: string | null;
  anonymized: boolean;
}) {
  const initial = (username ?? "?").charAt(0).toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex size-10 items-center justify-center rounded-full transition-colors hover:bg-accent">
        {avatarUrl ? (
          // Sin optimizar: viene de Storage, ya limitada a 1 MB.
          <Image
            src={avatarUrl}
            alt=""
            width={36}
            height={36}
            unoptimized
            className="size-9 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="grid size-9 place-items-center rounded-full bg-primary/20 font-semibold"
          >
            {initial}
          </span>
        )}
        {/* El nombre va dentro del menú: junto a la foto saturaba el encabezado. */}
        <span className="sr-only">Menú de cuenta{username ? ` de ${username}` : ""}</span>
      </DropdownMenuTrigger>
      {/* Solo lo que no está a la vista en otro lado: Mensajes y avisos tienen su
          ícono, Equipos está en el menú principal, Editar se abre desde tu perfil
          y Soporte está en el pie de página. */}
      <DropdownMenuContent align="end" className="min-w-48">
        {username && (
          <DropdownMenuLabel className="font-semibold">{username}</DropdownMenuLabel>
        )}
        {!anonymized && (
          <>
            <DropdownMenuItem asChild>
              {/* Tu perfil se abre como lo ven los demás; desde ahí se edita. */}
              <Link href={username ? `/jugadores/${username}` : "/perfil/crear"}>
                {username ? "Mi perfil" : "Completar perfil"}
              </Link>
            </DropdownMenuItem>
            {username && (
              <DropdownMenuItem asChild>
                <Link href="/calendario">Calendario</Link>
              </DropdownMenuItem>
            )}
          </>
        )}
        <DropdownMenuSeparator />
        <form action={signOut}>
          <DropdownMenuItem asChild>
            <button type="submit" className="w-full">
              Salir
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
