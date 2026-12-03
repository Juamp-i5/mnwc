"use client";

import { useSyncExternalStore } from "react";
import { CopyButton } from "@/components/copy-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const subscribe = () => () => {};

/** El enlace completo, con el dominio donde se abrió la página, para copiarlo. */
export function InviteLink({ path }: { path: string }) {
  // En el servidor no se sabe el dominio; al hidratar se completa.
  const origin = useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => "",
  );
  const url = `${origin}${path}`;

  return (
    <div className="grid gap-2">
      <Label htmlFor="enlace_invitacion">Enlace de invitación</Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id="enlace_invitacion"
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
          className="min-w-0 flex-1 font-mono text-sm"
        />
        <CopyButton value={url} label="Copiar enlace de invitación" />
      </div>
    </div>
  );
}
