"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { SOCIAL_ICON_CLASS } from "@/components/social-icon-class";
import { Swap } from "@/components/ui/swap";
import { cn } from "@/lib/utils";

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
  // Cambia en cada copia para que una segunda copia reinicie el plazo.
  const [copiedAt, setCopiedAt] = useState(0);
  const [message, setMessage] = useState("");
  const copied = copiedAt > 0;

  useEffect(() => {
    if (!copiedAt) return;
    const timer = setTimeout(() => {
      setCopiedAt(0);
      // Así una nueva copia se vuelve a anunciar.
      setMessage("");
    }, 2000);
    return () => clearTimeout(timer);
  }, [copiedAt]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(handle);
      setCopiedAt(Date.now());
      setMessage(`Copiado: ${handle}`);
    } catch {
      setCopiedAt(0);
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
        className={SOCIAL_ICON_CLASS}
      >
        <Swap
          value={copied ? "copiado" : "logo"}
          items={{
            logo: children,
            copiado: <Check aria-hidden className="size-[18px] text-available" />,
          }}
        />
      </button>
      <span role="status" className="sr-only">
        {message}
      </span>
      {/* Aviso pasajero: siempre montado para que también salga con
          transición (más corta que la entrada). */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute left-1/2 top-full z-10 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow",
          "transition-[opacity,transform] ease-out motion-reduce:translate-y-0 motion-reduce:scale-100",
          copied
            ? "translate-y-0 scale-100 opacity-100 duration-200"
            : "-translate-y-1 scale-95 opacity-0 duration-100",
        )}
      >
        Copiado
      </span>
    </span>
  );
}
