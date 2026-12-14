"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { checkRiotIcon, findRiotAccount } from "@/app/perfil/riot/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatWait } from "@/lib/riot/rules";
import { shakeInvalidField } from "@/lib/motion";

// Si una comprobación no llega al servidor, se repite sola.
const RETRY_MS = 30_000;

export function RiotSearchForm({
  isRetry,
  servers,
}: {
  isRetry: boolean;
  servers: { code: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState(findRiotAccount, {});
  const label = isRetry ? "Buscar otra cuenta" : "Buscar cuenta";

  return (
    <form action={formAction} className="grid gap-4" onInvalidCapture={shakeInvalidField}>
      <div className="grid gap-2">
        <Label htmlFor="servidor">Servidor</Label>
        <Select
          id="servidor"
          name="servidor"
          // Un select no controlado no sigue los cambios de defaultValue.
          key={state.server}
          defaultValue={state.server ?? "LAN"}
        >
          {servers.map(({ code, name }) => (
            <option key={code} value={code}>
              {code} · {name}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="riot_id">Riot ID</Label>
        <Input
          id="riot_id"
          name="riot_id"
          defaultValue={state.riotId}
          placeholder="Nombre#LAN"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
          aria-invalid={Boolean(state.error)}
          aria-describedby="riot_id_ayuda riot_id_estado"
        />
        <p id="riot_id_ayuda" className="text-sm text-muted-foreground">
          Con la etiqueta después de #. Para jugar torneos, la cuenta debe ser
          de LAN.
        </p>
        <div id="riot_id_estado">
          <FormMessage error={state.error} attempt={state} />
        </div>
      </div>
      <Button
        type="submit"
        variant={isRetry ? "outline" : "default"}
        disabled={pending}
      >
        {pending ? "Buscando…" : label}
      </Button>
    </form>
  );
}

/** Comprueba el ícono cuando termina la espera. */
export function RiotAutoCheck({
  waitSeconds,
  hidden = false,
}: {
  waitSeconds: number;
  hidden?: boolean;
}) {
  const [remaining, setRemaining] = useState(waitSeconds);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let dueAt = Date.now() + waitSeconds * 1000;
    let running = false;

    function tick() {
      // Con la hora y no contando: las pestañas ocultas atrasan los timers.
      const left = Math.max(0, Math.ceil((dueAt - Date.now()) / 1000));
      setRemaining(left);
      if (left > 0 || running) return;

      running = true;
      startTransition(async () => {
        try {
          await checkRiotIcon();
        } catch {
          // Sin conexión: se vuelve a intentar.
        }
        dueAt = Date.now() + RETRY_MS;
        running = false;
      });
    }

    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [waitSeconds]);

  if (hidden) return null;

  return (
    <p role="timer" className="text-sm font-medium">
      {pending || remaining === 0
        ? "Comprobando…"
        : `Comprobaremos en ${formatWait(remaining)}`}
    </p>
  );
}
