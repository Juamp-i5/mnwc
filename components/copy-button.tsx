"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Copia un texto, como un Riot ID, y avisa a los lectores de pantalla. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Copiado");
    } catch {
      setMessage("No se pudo copiar; selecciónalo a mano");
    }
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
