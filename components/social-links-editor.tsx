"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { SocialIcon } from "@/components/social-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  MAX_SOCIAL_LINKS,
  SOCIAL_GROUPS,
  SOCIAL_NETWORK_KEYS,
  SOCIAL_NETWORKS,
  type SocialLinks,
  type SocialNetwork,
} from "@/lib/profile/social-networks";

/**
 * Solo las redes agregadas, y una lista por región para agregar otra. Cada
 * campo se llama como su red; la que se quita no se envía y se borra al
 * guardar.
 */
export function SocialLinksEditor({ values }: { values: SocialLinks }) {
  const [shown, setShown] = useState<SocialNetwork[]>(
    SOCIAL_NETWORK_KEYS.filter((network) => values[network]),
  );
  const [choice, setChoice] = useState("");
  const isFull = shown.length >= MAX_SOCIAL_LINKS;

  function add() {
    if (!choice || isFull) return;
    setShown([...shown, choice as SocialNetwork]);
    setChoice("");
  }

  return (
    <div className="grid gap-4">
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no agregas redes.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((network) => {
            const { label, hint } = SOCIAL_NETWORKS[network] as { label: string; hint?: string };
            const id = `red-${network}`;
            return (
              <li key={network} className="grid content-start gap-2">
                <span className="flex items-center gap-2">
                  {/* Fuera de la etiqueta: el nombre del campo es solo el de la red. */}
                  <SocialIcon network={network} className="size-4 text-muted-foreground" />
                  <Label htmlFor={id}>{label}</Label>
                </span>
                <div className="flex gap-2">
                  <Input
                    id={id}
                    name={network}
                    defaultValue={values[network]}
                    aria-describedby={hint ? `${id}-ayuda` : undefined}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={41}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Quitar ${label}`}
                    onClick={() => setShown(shown.filter((item) => item !== network))}
                  >
                    <X aria-hidden />
                  </Button>
                </div>
                {hint && (
                  <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">
                    {hint}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-2 border-t pt-4">
        <div className="grid min-w-56 flex-1 gap-2">
          <Label htmlFor="red-nueva">Agregar red</Label>
          <Select
            id="red-nueva"
            value={choice}
            disabled={isFull}
            onChange={(event) => setChoice(event.target.value)}
          >
            <option value="">{isFull ? `Ya tienes ${MAX_SOCIAL_LINKS} redes` : "Elige una red"}</option>
            {Object.entries(SOCIAL_GROUPS).map(([group, groupLabel]) => (
              <optgroup key={group} label={groupLabel}>
                {SOCIAL_NETWORK_KEYS.filter(
                  (network) =>
                    SOCIAL_NETWORKS[network].group === group && !shown.includes(network),
                ).map((network) => (
                  <option key={network} value={network}>
                    {SOCIAL_NETWORKS[network].label}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </div>
        <Button type="button" variant="outline" disabled={!choice || isFull} onClick={add}>
          Agregar
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Escribe solo el usuario, sin el enlace. Hasta {MAX_SOCIAL_LINKS} redes.
      </p>
    </div>
  );
}
