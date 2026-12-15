import Link from "next/link";
import { LocalShortDateTime } from "@/components/local-time";
import { SectionHeading } from "@/components/section-heading";
import { TeamBadge } from "@/components/team-badge";
import { Card } from "@/components/ui/card";
import { EmptyNote } from "@/components/home/empty-note";
import { getAvailableScrims, type Scrim } from "@/lib/scrims/queries";
import { describeServers, SCRIM_FORMATS } from "@/lib/scrims/status";
import { logoUrl } from "@/lib/storage-url";
import { RankRange } from "@/components/rank-label";

const SHOWN = 5;

export async function OpenScrims() {
  let scrims: Scrim[] | null;
  try {
    scrims = (await getAvailableScrims()).slice(0, SHOWN);
  } catch {
    scrims = null;
  }

  return (
    <section aria-labelledby="scrims-abiertas" className="grid content-start gap-4 lg:col-span-2">
      <SectionHeading
        id="scrims-abiertas"
        title="Scrims abiertas"
        link={{ href: "/scrims", label: "Ver todas" }}
      />
      {!scrims || scrims.length === 0 ? (
        <EmptyNote>
          {scrims ? "No hay scrims abiertas ahora. Publica la tuya." : "No se pudieron cargar las scrims."}
        </EmptyNote>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Equipo</th>
                <th className="px-3 py-2.5 font-medium">Fecha</th>
                <th className="px-3 py-2.5 font-medium">Rango</th>
                <th className="px-3 py-2.5 font-medium">Formato</th>
                <th className="px-5 py-2.5 font-medium">Servidor</th>
              </tr>
            </thead>
            <tbody>
              {scrims.map((scrim) => (
                <tr key={scrim.id} className="border-t transition-colors hover:bg-accent/50">
                  <td className="min-w-48 px-5 py-3">
                    <Link href={`/scrims/${scrim.id}`} className="flex items-center gap-2.5 font-medium hover:underline">
                      <TeamBadge name={scrim.host.nombre} logoUrl={logoUrl(scrim.host.logo_ruta)} />
                      <span className="[overflow-wrap:anywhere]">{scrim.host.nombre}</span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <LocalShortDateTime iso={scrim.startsAt} />
                  </td>
                  <td className="px-3 py-3"><RankRange min={scrim.minRank} max={scrim.maxRank} /></td>
                  <td className="whitespace-nowrap px-3 py-3">{SCRIM_FORMATS[scrim.format]}</td>
                  <td className="px-5 py-3">{describeServers(scrim)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </section>
  );
}
