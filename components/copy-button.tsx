"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Swap } from "@/components/ui/swap";

/** Cuánto se queda «Copiado» antes de volver a «Copiar». */
const CONFIRM_MS = 2000;

/** Copia un texto, como un Riot ID, y avisa a los lectores de pantalla. */
export function CopyButton({
  value,
  label,
  compact = false,
}: {
  value: string;
  label: string;
  /** Solo el ícono, para tablas; el aviso queda para lectores de pantalla. */
  compact?: boolean;
}) {
  const [message, setMessage] = useState("");
  // Cambia en cada copia para que una segunda copia reinicie el plazo.
  const [copiedAt, setCopiedAt] = useState(0);
  const copied = copiedAt > 0;

  useEffect(() => {
    if (!copiedAt) return;
    const timer = setTimeout(() => {
      setCopiedAt(0);
      // Así una nueva copia se vuelve a anunciar.
      setMessage("");
    }, CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [copiedAt]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Copiado");
      setCopiedAt(Date.now());
    } catch {
      setCopiedAt(0);
      setMessage("No se pudo copiar; selecciónalo a mano");
    }
  }

  const state = copied ? "copiado" : "copiar";

  if (compact) {
    return (
      <span className="inline-flex">
        <button
          type="button"
          onClick={copy}
          aria-label={label}
          title={message || label}
          // El área de clic llega a 40 px aunque el botón se vea de 28.
          className="relative grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors before:absolute before:-inset-1.5 hover:bg-accent hover:text-foreground"
        >
          <Swap
            value={state}
            items={{
              copiar: <Copy aria-hidden className="size-3.5" />,
              copiado: <Check aria-hidden className="size-3.5 text-available" />,
            }}
          />
        </button>
        <span role="status" className="sr-only">
          {message}
        </span>
      </span>
    );
  }

  const failed = message !== "" && message !== "Copiado";

  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={copy}
        aria-label={label}
      >
        <Swap
          kind="text"
          value={state}
          items={{
            copiar: (
              <>
                <Copy aria-hidden />
                Copiar
              </>
            ),
            copiado: (
              <>
                <Check aria-hidden className="text-available" />
                Copiado
              </>
            ),
          }}
        />
      </Button>
      {/* El éxito ya se ve en el botón; el texto solo se muestra si falla. */}
      <span role="status" className={failed ? "text-sm text-muted-foreground" : "sr-only"}>
        {message}
      </span>
    </span>
  );
}
