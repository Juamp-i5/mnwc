import { Skeleton, SkeletonCard } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/*
  Esqueletos con la forma de las piezas que se repiten en las páginas: cada
  uno copia el contenedor real (rejilla, tarjeta, tabla, sección de
  formulario) para que al llegar el contenido nada salte. Van dentro de
  Deferred, que pone el aria-busy y el «Cargando…» para lectores.
  Los anchos de las líneas varían para que se lean como texto, no como barras.
*/

const LINE_WIDTHS = ["w-3/4", "w-1/2", "w-2/3", "w-5/12", "w-7/12"];

function width(index: number) {
  return LINE_WIDTHS[index % LINE_WIDTHS.length];
}

/** Líneas de texto pequeño (text-sm): una caja de 20 px con el hueso dentro. */
export function TextLines({ count, offset = 0 }: { count: number; offset?: number }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className="flex h-5 items-center">
      <Skeleton className={cn("h-3", width(index + offset))} />
    </div>
  ));
}

/** Un título de sección (text-base seminegrita). */
export function HeadingBone({ className }: { className?: string }) {
  return (
    <div className="flex h-6 items-center">
      <Skeleton className={cn("h-4 w-40", className)} />
    </div>
  );
}

/** Un título de página (text-3xl), para las páginas que cargan con todo y su h1. */
export function TitleBone({ className }: { className?: string }) {
  return (
    <div className="flex h-9 items-center">
      <Skeleton className={cn("h-7 w-full max-w-64", className)} />
    </div>
  );
}

/** Un logo de equipo o avatar redondo. */
export function MediaBone({ className }: { className?: string }) {
  return <Skeleton className={cn("size-10 shrink-0 rounded-full", className)} />;
}

/** Un campo de formulario: etiqueta arriba y el control de 40 px. */
export function FieldBone({ className }: { className?: string }) {
  return (
    <div className={cn("grid gap-2", className)}>
      <div className="flex h-5 items-center">
        <Skeleton className="h-3 w-24" />
      </div>
      <Skeleton className="h-10 w-full" />
    </div>
  );
}

/** Un botón (h-10, radio de control). */
export function ButtonBone({ className }: { className?: string }) {
  return <Skeleton className={cn("h-10 w-28", className)} />;
}

/** La barra de filtros de las listas (.filtros), con sus campos y el botón. */
export function FiltersSkeleton({ fields = 3 }: { fields?: number }) {
  return (
    <div aria-hidden className="filtros">
      {Array.from({ length: fields }, (_, index) => (
        <FieldBone key={index} />
      ))}
      <ButtonBone className="w-24" />
    </div>
  );
}

/**
 * Rejilla de tarjetas de las listas (torneos, scrims, equipos, fichajes):
 * título con su estado a la derecha y unas líneas debajo; con `media`, un
 * logo o avatar a la izquierda.
 */
export function CardGridSkeleton({
  count = 6,
  lines = 2,
  media = false,
  className = "md:grid-cols-2 xl:grid-cols-3",
}: {
  count?: number;
  lines?: number;
  media?: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("grid gap-4", className)}>
      {Array.from({ length: count }, (_, index) => (
        <SkeletonCard key={index} className="flex items-start gap-4 p-4">
          {media && <MediaBone className="size-12" />}
          <div className="grid min-w-0 flex-1 gap-2">
            <div className="flex h-6 items-center justify-between gap-4">
              <Skeleton className={cn("h-4", index % 2 ? "w-1/2" : "w-2/3")} />
              {!media && <Skeleton className="h-3 w-16" />}
            </div>
            <TextLines count={lines} offset={index} />
          </div>
        </SkeletonCard>
      ))}
    </div>
  );
}

/**
 * Una sección de lista: título, barra de filtros (si tiene) y la rejilla de
 * tarjetas, como la de torneos o scrims.
 */
export function ListSectionSkeleton({
  fields = 0,
  ...grid
}: {
  fields?: number;
} & React.ComponentProps<typeof CardGridSkeleton>) {
  return (
    <div aria-hidden className="grid gap-4">
      <HeadingBone />
      {fields > 0 && <FiltersSkeleton fields={fields} />}
      <CardGridSkeleton {...grid} />
    </div>
  );
}

/** Una tabla en su tarjeta: fila de encabezados y filas de datos. */
export function TableSkeleton({
  columns,
  rows = 8,
  media = false,
  className,
}: {
  columns: number;
  rows?: number;
  /** Avatar o logo en la primera columna. */
  media?: boolean;
  className?: string;
}) {
  const cells = Array.from({ length: columns }, (_, index) => index);
  const template = { gridTemplateColumns: `minmax(0, 2fr) repeat(${columns - 1}, minmax(0, 1fr))` };
  return (
    <div aria-hidden className={cn("overflow-hidden rounded-xl border bg-card", className)}>
      <div className="grid gap-4 border-b px-4 py-3" style={template}>
        {cells.map((cell) => (
          <Skeleton key={cell} className={cn("h-3", cell === 0 ? "w-20" : "w-12")} />
        ))}
      </div>
      <div className="divide-y">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="grid items-center gap-4 px-4 py-3" style={template}>
            {cells.map((cell) =>
              cell === 0 ? (
                <div key={cell} className="flex min-w-0 items-center gap-3">
                  {media && <MediaBone className="size-7" />}
                  <Skeleton className={cn("h-3", width(row))} />
                </div>
              ) : (
                <Skeleton key={cell} className={cn("h-3", (row + cell) % 3 ? "w-2/3" : "w-1/2")} />
              ),
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Lista de filas en una tarjeta con divisiones (salón de la fama, cuentas, notificaciones). */
export function RowListSkeleton({
  rows = 5,
  lines = 2,
  media = false,
  className,
}: {
  rows?: number;
  lines?: number;
  media?: boolean;
  className?: string;
}) {
  return (
    <SkeletonCard className={cn("divide-y", className)}>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex items-center gap-4 p-4">
          {media && <MediaBone />}
          <div className="grid min-w-0 flex-1 gap-1">
            <TextLines count={lines} offset={row} />
          </div>
        </div>
      ))}
    </SkeletonCard>
  );
}

/** Una sección de formulario (FormSection): título a la izquierda, campos en tarjeta. */
export function FormSectionSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <div
      aria-hidden
      className="grid gap-5 border-b py-8 last:border-b-0 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10"
    >
      <div className="grid content-start gap-1.5">
        <HeadingBone className="w-32" />
        <TextLines count={2} />
      </div>
      <SkeletonCard className="grid min-w-0 gap-4 p-5 sm:p-6">
        {Array.from({ length: fields }, (_, index) => (
          <FieldBone key={index} />
        ))}
      </SkeletonCard>
    </div>
  );
}

/** Las secciones de un formulario, con el botón de guardar al final. */
export function FormSkeleton({
  sections = 1,
  fields = 3,
}: {
  sections?: number;
  fields?: number;
}) {
  return (
    <div aria-hidden className="grid">
      {Array.from({ length: sections }, (_, index) => (
        <FormSectionSkeleton key={index} fields={index === 0 ? fields : 2} />
      ))}
      <div className="flex justify-end pt-6">
        <ButtonBone className="w-32" />
      </div>
    </div>
  );
}

/**
 * Una página de formulario entera (FormPage), para las que cargan con todo y
 * su título: el título va en hueso porque depende de los datos.
 */
export function FormPageSkeleton({
  sections,
  narrow = false,
}: {
  sections: number;
  narrow?: boolean;
}) {
  return (
    <div
      className={cn(
        "mx-auto grid w-full content-start gap-2 px-5 pb-16 pt-8 sm:px-8",
        narrow ? "max-w-3xl" : "max-w-5xl",
      )}
    >
      <div className="grid gap-1.5 border-b pb-6">
        <Skeleton className="h-3 w-28" />
        <TitleBone />
      </div>
      <FormSkeleton sections={sections} />
    </div>
  );
}

/** La lista de datos fijos de una página de detalle (DetailList). */
export function DetailListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <SkeletonCard className="divide-y">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="grid gap-1.5 px-4 py-3">
          <Skeleton className="h-2.5 w-16" />
          <Skeleton className={cn("h-3", width(row))} />
        </div>
      ))}
    </SkeletonCard>
  );
}

/** Un bloque de contenido: título de sección y una tarjeta con líneas. */
export function SectionSkeleton({
  lines = 3,
  className,
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("grid gap-3", className)}>
      <HeadingBone />
      <SkeletonCard className="grid gap-1.5 p-5">
        <TextLines count={lines} />
      </SkeletonCard>
    </div>
  );
}

/** Página de detalle (DetailColumns): bloques a la izquierda y datos a la derecha. */
export function DetailSkeleton({
  sections = 2,
  details = 6,
  lead,
}: {
  sections?: number;
  details?: number;
  /** Lo que va arriba de la columna principal (marcador, portada…). */
  lead?: React.ReactNode;
}) {
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid min-w-0 gap-8">
        {lead}
        {Array.from({ length: sections }, (_, index) => (
          <SectionSkeleton key={index} lines={index === 0 ? 4 : 3} />
        ))}
      </div>
      <div aria-hidden className="grid min-w-0 gap-3">
        <HeadingBone className="w-24" />
        <DetailListSkeleton rows={details} />
      </div>
    </div>
  );
}

/** Encabezado de una página de detalle: título y una línea de estado. */
export function DetailHeadingSkeleton() {
  return (
    <div aria-hidden className="grid gap-2">
      <TitleBone />
      <TextLines count={1} />
    </div>
  );
}

/** El banner de un equipo o jugador: logo o foto, nombre, datos y franja inferior. */
export function BannerSkeleton({
  mediaClassName = "size-24",
  footer = false,
}: {
  mediaClassName?: string;
  footer?: boolean;
}) {
  return (
    <SkeletonCard>
      <div className="flex flex-wrap items-center gap-6 p-6">
        <MediaBone className={mediaClassName} />
        <div className="grid min-w-0 flex-1 gap-2">
          <TitleBone />
          <TextLines count={2} />
        </div>
      </div>
      {footer && (
        <div className="flex flex-wrap gap-8 border-t px-6 py-4">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-28" />
        </div>
      )}
    </SkeletonCard>
  );
}

/** Mensajes: lista de conversaciones a la izquierda y la conversación a la derecha. */
export function ChatSkeleton({ conversation = true }: { conversation?: boolean }) {
  return (
    <SkeletonCard className="grid overflow-hidden lg:h-[calc(100vh-12rem)] lg:min-h-[32rem] lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="divide-y border-b lg:border-b-0 lg:border-r">
        {Array.from({ length: 6 }, (_, row) => (
          <div key={row} className="flex items-center gap-3 px-4 py-3">
            <MediaBone />
            <div className="grid min-w-0 flex-1 gap-1">
              <TextLines count={2} offset={row} />
            </div>
          </div>
        ))}
      </div>
      {conversation ? (
        <div className="hidden grid-rows-[auto_minmax(0,1fr)_auto] lg:grid">
          <div className="flex items-center gap-3 border-b px-5 py-3">
            <MediaBone />
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="grid content-end gap-3 p-5">
            {["w-2/5", "ml-auto w-1/3", "w-1/2", "ml-auto w-2/5"].map((bubble, index) => (
              <Skeleton key={index} className={cn("h-10 rounded-2xl", bubble)} />
            ))}
          </div>
          <div className="border-t p-4">
            <Skeleton className="h-16 w-full" />
          </div>
        </div>
      ) : (
        <div className="hidden place-items-center lg:grid">
          <Skeleton className="h-3 w-56" />
        </div>
      )}
    </SkeletonCard>
  );
}

/** Navegación de semana y las siete columnas del calendario. */
export function WeekSkeleton() {
  return (
    <div aria-hidden className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <HeadingBone className="w-48" />
        <div className="flex gap-2">
          <ButtonBone className="w-10" />
          <ButtonBone className="w-20" />
          <ButtonBone className="w-10" />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-7">
        {Array.from({ length: 7 }, (_, day) => (
          <SkeletonCard key={day} className="grid content-start gap-2 p-3 md:min-h-40">
            <Skeleton className="h-3 w-12" />
            {day % 3 !== 2 && <Skeleton className="h-12 w-full" />}
            {day % 2 === 0 && <Skeleton className="h-12 w-full" />}
          </SkeletonCard>
        ))}
      </div>
    </div>
  );
}

/** Un bloque de la portada: título de sección y unas filas, del alto del bloque real. */
export function BlockSkeleton({ className }: { className?: string }) {
  return (
    <SkeletonCard className={cn("grid min-h-48 content-start gap-4 p-6", className)}>
      <HeadingBone />
      <div className="grid gap-1.5">
        <TextLines count={3} />
      </div>
    </SkeletonCard>
  );
}
