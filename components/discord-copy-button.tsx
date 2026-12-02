"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { siDiscord } from "simple-icons";

/** El logo de Discord: al picarle copia el usuario, porque Discord no tiene enlaces a perfiles. */
export function DiscordCopyButton({ username }: { username: string }) {
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(username);
      setCopied(true);
      setMessage(`Copiado: ${username}`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage(`No se pudo copiar. Su Discord es ${username}`);
    }
  }

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={copy}
        aria-label={`Copiar el Discord ${username}`}
        title={`Discord: ${username} (clic para copiar)`}
        className="grid size-10 place-items-center rounded-md border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        {copied ? (
          <Check aria-hidden className="size-[18px] text-available" />
        ) : (
          <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className="size-[18px]">
            <path d={siDiscord.path} />
          </svg>
        )}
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
