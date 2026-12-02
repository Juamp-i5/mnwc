"use client";

import { Check } from "lucide-react";
import { useState } from "react";

/**
 * El logo de una red sin página de perfil (Discord, WeChat, LINE…): al
 * picarle se copia el usuario.
 */
export function CopyHandleButton({
  label,
  handle,
  children,
}: {
  label: string;
  handle: string;
  /** El logo de la red. */
  children: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(handle);
      setCopied(true);
      setMessage(`Copiado: ${handle}`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage(`No se pudo copiar. Su ${label} es ${handle}`);
    }
  }

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={copy}
        aria-label={`Copiar el ${label} ${handle}`}
        title={`${label}: ${handle} (clic para copiar)`}
        className="grid size-10 place-items-center rounded-md border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        {copied ? <Check aria-hidden className="size-[18px] text-available" /> : children}
      </button>
      <span role="status" className="sr-only">
        {message}
      </span>
      {copied && (
        <span
          aria-hidden
          className="absolute left-1/2 top-full z-10 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow"
        >
          Copiado
        </span>
      )}
    </span>
  );
}
