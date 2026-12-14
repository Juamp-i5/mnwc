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
      <DropdownMenuTrigger className="flex min-h-10 items-center gap-2 rounded-full py-0.5 pl-0.5 pr-0.5 text-sm font-medium transition-colors hover:bg-accent xl:pr-3">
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
        <span className="sr-only">Menú de cuenta</span>
        {/* Solo en pantallas anchas: en las demás no cabe junto al menú. */}
        {username && (
          <span className="hidden max-w-36 truncate xl:inline">{username}</span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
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
              <>
                <DropdownMenuItem asChild>
                  <Link href="/perfil">Editar perfil</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/equipos">Mis equipos</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/mensajes">Mensajes</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/calendario">Calendario</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/notificaciones">Notificaciones</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/soporte">Soporte</Link>
                </DropdownMenuItem>
              </>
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
