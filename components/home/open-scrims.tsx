import Link from "next/link";
import { LocalShortDateTime } from "@/components/local-time";
import { SectionHeading } from "@/components/section-heading";
import { TeamBadge } from "@/components/team-badge";
import { Card } from "@/components/ui/card";
import { getAvailableScrims, type Scrim } from "@/lib/scrims/queries";
import { describeServers, SCRIM_FORMATS } from "@/lib/scrims/status";
import { logoUrl } from "@/lib/storage-url";
import { formatRankRange } from "@/lib/tournaments/format";

const SHOWN = 5;

export async function OpenScrims() {
  let scrims: Scrim[] | null;
  try {
    scrims = (await getAvailableScrims()).slice(0, SHOWN);
  } catch {
    scrims = null;
  }

  return (
    <Card aria-labelledby="scrims-abiertas" role="region" className="overflow-hidden lg:col-span-2">
      <div className="px-6 py-5">
        <SectionHeading
          id="scrims-abiertas"
          title="Scrims abiertas"
          link={{ href: "/scrims", label: "Ver todas" }}
        />
      </div>
      {!scrims || scrims.length === 0 ? (
        <p className="border-t px-6 py-5 text-sm text-muted-foreground">
          {scrims ? "No hay scrims abiertas ahora. Publica la tuya." : "No se pudieron cargar las scrims."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-t text-left text-xs text-muted-foreground">
                <th className="px-6 py-2.5 font-medium">Equipo</th>
                <th className="px-3 py-2.5 font-medium">Fecha</th>
                <th className="px-3 py-2.5 font-medium">Rango</th>
                <th className="px-3 py-2.5 font-medium">Formato</th>
                <th className="px-6 py-2.5 font-medium">Servidor</th>
              </tr>
            </thead>
            <tbody>
              {scrims.map((scrim) => (
                <tr key={scrim.id} className="border-t transition-colors hover:bg-accent/50">
                  <td className="px-6 py-3">
                    <Link href={`/scrims/${scrim.id}`} className="flex items-center gap-2.5 font-medium hover:underline">
                      <TeamBadge name={scrim.host.nombre} logoUrl={logoUrl(scrim.host.logo_ruta)} />
                      <span className="[overflow-wrap:anywhere]">{scrim.host.nombre}</span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <LocalShortDateTime iso={scrim.startsAt} />
                  </td>
                  <td className="px-3 py-3">{formatRankRange(scrim.minRank, scrim.maxRank)}</td>
                  <td className="whitespace-nowrap px-3 py-3">{SCRIM_FORMATS[scrim.format]}</td>
                  <td className="px-6 py-3">{describeServers(scrim)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
