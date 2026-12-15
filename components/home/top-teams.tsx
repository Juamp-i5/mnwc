import Link from "next/link";
import { SectionHeading } from "@/components/section-heading";
import { TeamBadge } from "@/components/team-badge";
import { EmptyNote } from "@/components/home/empty-note";
import { getRanking, type TeamStats } from "@/lib/teams/stats";

const SHOWN = 5;

export async function TopTeams() {
  let teams: TeamStats[] | null;
  try {
    teams = (await getRanking({ sort: "ganadas", query: "" }))
      .filter((team) => !team.isDissolved)
      .slice(0, SHOWN);
  } catch {
    teams = null;
  }

  return (
    <section aria-labelledby="mejores-equipos" className="grid content-start gap-4">
      <SectionHeading
        id="mejores-equipos"
        title="Ranking de equipos"
        link={{ href: "/ranking", label: "Completo" }}
      />
      {!teams || teams.length === 0 ? (
        <EmptyNote>
          {teams ? "El ranking empieza con la primera serie jugada." : "No se pudo cargar el ranking."}
        </EmptyNote>
      ) : (
        <ol className="grid divide-y rounded-xl border bg-card text-sm text-card-foreground">
          {teams.map((team, index) => (
            <li
              key={team.slug}
              className="grid grid-cols-[1.25rem_auto_1fr_auto] items-center gap-2.5 px-5 py-3"
            >
              <span className="text-muted-foreground">{index + 1}</span>
              <TeamBadge name={team.name} logoUrl={team.logoUrl} />
              <Link
                href={`/equipos/${team.slug}`}
                className="font-medium [overflow-wrap:anywhere] hover:underline"
              >
                {team.name}
              </Link>
              <span className="text-muted-foreground" title="Series ganadas y perdidas">
                {team.won}–{team.lost}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
