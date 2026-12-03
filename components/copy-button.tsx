"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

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

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Copiado");
    } catch {
      setMessage("No se pudo copiar; selecciónalo a mano");
    }
  }

  if (compact) {
    return (
      <span className="inline-flex">
        <button
          type="button"
          onClick={copy}
          aria-label={label}
          title={message || label}
          className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          {message === "Copiado" ? (
            <Check aria-hidden className="size-3.5 text-available" />
          ) : (
            <Copy aria-hidden className="size-3.5" />
          )}
        </button>
        <span role="status" className="sr-only">
          {message}
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={copy}
        aria-label={label}
      >
        Copiar
      </Button>
      <span role="status" className="text-sm text-muted-foreground">
        {message}
      </span>
    </span>
  );
}
