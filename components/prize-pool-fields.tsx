"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatHundredths, type PrizePool } from "@/lib/tournaments/format";
import { POOL_TYPES, type PoolType } from "@/lib/tournaments/options";

/** Pide el monto o el porcentaje según el tipo de bolsa. */
export function PrizePoolFields({ pool }: { pool?: PrizePool }) {
  const [type, setType] = useState<PoolType>(pool?.type ?? "fija");

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid content-start gap-2">
        <Label htmlFor="tipo_bolsa">Tipo de bolsa</Label>
        <Select
          id="tipo_bolsa"
          name="tipo_bolsa"
          value={type}
          onChange={(event) => setType(event.target.value as PoolType)}
        >
          {Object.entries(POOL_TYPES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      {type === "fija" ? (
        <div key="fija" className="grid content-start gap-2">
          <Label htmlFor="bolsa_fija">Bolsa (USD)</Label>
          <Input
            id="bolsa_fija"
            name="bolsa_fija"
            type="number"
            min={0}
            step={0.01}
            required
            defaultValue={formatHundredths(
              pool?.type === "fija" ? pool.amount : 0,
            )}
            aria-describedby="bolsa_fija_ayuda"
          />
          <p id="bolsa_fija_ayuda" className="text-xs text-muted-foreground">
            Al menos el 70 % de la cuota por el cupo.
          </p>
        </div>
      ) : (
        <div key="variable" className="grid content-start gap-2">
          <Label htmlFor="bolsa_variable">Porcentaje de las inscripciones</Label>
          <Input
            id="bolsa_variable"
            name="bolsa_variable"
            type="number"
            min={70}
            max={100}
            step={0.01}
            required
            defaultValue={formatHundredths(
              pool?.type === "variable" ? pool.share : 7000,
            )}
            aria-describedby="bolsa_variable_ayuda"
          />
          <p
            id="bolsa_variable_ayuda"
            className="text-xs text-muted-foreground"
          >
            De 70 a 100. Necesita una cuota.
          </p>
        </div>
      )}
    </div>
  );
}
