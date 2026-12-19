"use client";

import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/*
  Un select con un ícono en cada opción (un <select> no puede mostrar
  imágenes). Envía el valor en un campo oculto, como un select, y avisa el
  change para los filtros que se aplican solos.

  Teclado como un select: flechas, Inicio y Fin para moverse; Enter o espacio
  eligen; Esc cierra; una letra salta a la opción que empieza con ella. Hasta
  que carga JavaScript, un <select> normal con las mismas opciones.
*/

const subscribeNothing = () => () => {};

export type IconSelectItem = {
  /** "" es «ninguno»: como la opción vacía de un select. */
  value: string;
  text: string;
  /** Decorativo: el texto va al lado. */
  icon?: React.ReactNode;
};

export function IconSelect({
  id,
  name,
  label,
  items,
  defaultValue = "",
  describedBy,
}: {
  id: string;
  name: string;
  label: string;
  items: IconSelectItem[];
  defaultValue?: string;
  describedBy?: string;
}) {
  // Como un select: si el valor no está en la lista, la primera opción.
  const initial = items.some((item) => item.value === defaultValue)
    ? defaultValue
    : (items[0]?.value ?? "");
  const anyIcon = items.some((item) => item.icon);
  const hydrated = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  const [value, setValue] = useState(initial);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);
  // Al vaciar el formulario, vuelve a lo guardado: lo de la última vez que se
  // mostró, como un select (tras guardar, lo recién guardado). Con
  // [hydrated]: antes, el campo oculto todavía no existe.
  const resetTo = useRef(initial);
  useEffect(() => {
    resetTo.current = initial;
  });
  useEffect(() => {
    const form = hiddenRef.current?.form;
    if (!form) return;
    const onReset = () => setValue(resetTo.current);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [hydrated]);

  // Como en el selector de día: el campo oculto no avisa solo.
  const [changes, setChanges] = useState(0);

  // Lo que se eligió en el <select> de antes de cargar no se pierde: se lee
  // al quitarlo y, si cambió, avisa como si se eligiera ahora.
  const beforeHydration = useRef<string | null>(null);
  useLayoutEffect(() => {
    const chosen = beforeHydration.current;
    beforeHydration.current = null;
    if (!hydrated || chosen === null || chosen === initial) return;
    setValue(chosen);
    setChanges((count) => count + 1);
    // Solo al cambiar de <select> a lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);
  useEffect(() => {
    if (changes > 0) hiddenRef.current?.dispatchEvent(new Event("change", { bubbles: true }));
  }, [changes]);

  const selectedIndex = Math.max(
    0,
    items.findIndex((item) => item.value === value),
  );
  const selected = items[selectedIndex];
  const labelId = `${id}-etiqueta`;
  const valueId = `${id}-valor`;
  const optionId = (index: number) => `${id}-opcion-${index}`;

  const show = (next: boolean) => {
    if (next) setActive(selectedIndex);
    setOpen(next);
  };
  const choose = (index: number) => {
    const next = items[index].value;
    setOpen(false);
    buttonRef.current?.focus();
    if (next === value) return;
    setValue(next);
    setChanges((count) => count + 1);
  };

  const onListKeyDown = (event: React.KeyboardEvent) => {
    const last = items.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      setActive(moves[event.key]);
    } else if (event.key === "Enter" || event.key === " ") {
      choose(active);
    } else if (event.key === "Tab") {
      setOpen(false);
      return;
    } else if (event.key.length === 1) {
      const letter = event.key.toLowerCase();
      const found = items.findIndex(
        (item) => item.value !== "" && item.text.toLowerCase().startsWith(letter),
      );
      if (found === -1) return;
      setActive(found);
    } else {
      return;
    }
    event.preventDefault();
  };

  useEffect(() => {
    if (open) document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
  });

  if (!hydrated) {
    return (
      <div className="grid content-start gap-2">
        <label htmlFor={id} className="text-sm font-medium leading-none">
          {label}
        </label>
        <Select
          id={id}
          name={name}
          defaultValue={initial}
          aria-describedby={describedBy}
          ref={(select) => () => {
            if (select) beforeHydration.current = select.value;
          }}
        >
          {items.map((item) => (
            <option key={item.value} value={item.value}>
              {item.text}
            </option>
          ))}
        </Select>
      </div>
    );
  }

  return (
    <div className="grid content-start gap-2">
      <label id={labelId} htmlFor={id} className="text-sm font-medium leading-none">
        {label}
      </label>
      <Popover.Root open={open} onOpenChange={show}>
        <Popover.Trigger asChild>
          <button
            ref={buttonRef}
            type="button"
            id={id}
            role="combobox"
            aria-haspopup="listbox"
            aria-controls={`${id}-lista`}
            aria-expanded={open}
            aria-labelledby={`${labelId} ${valueId}`}
            aria-describedby={describedBy}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                show(true);
              }
            }}
            className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background pl-3 pr-2.5 text-left text-sm shadow-sm transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring data-[state=open]:ring-1 data-[state=open]:ring-ring"
          >
            <span id={valueId} className="flex min-w-0 items-center gap-2 truncate">
              {selected.icon && <IconSlot>{selected.icon}</IconSlot>}
              {selected.text}
            </span>
            <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </Popover.Trigger>
        {/* Sin portal: dentro de un <dialog> modal, lo de fuera no se puede tocar. */}
        <Popover.Content
          align="start"
          sideOffset={4}
          collisionPadding={12}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            document.getElementById(`${id}-lista`)?.focus();
          }}
          // Esc cierra solo la lista, no el <dialog> que la contiene.
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            buttonRef.current?.focus();
          }}
          className="z-50 w-[var(--radix-popover-trigger-width)] min-w-44 rounded-md border bg-popover p-1 text-popover-foreground shadow-lg outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none"
        >
          <ul
            id={`${id}-lista`}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={labelId}
            aria-activedescendant={optionId(active)}
            onKeyDown={onListKeyDown}
            className="max-h-72 overflow-y-auto outline-none"
          >
            {items.map((item, index) => (
              <li
                key={item.value}
                id={optionId(index)}
                role="option"
                aria-selected={index === selectedIndex}
                onPointerMove={() => setActive(index)}
                onClick={() => choose(index)}
                className={cn(
                  "flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm",
                  index === active && "bg-accent text-accent-foreground",
                )}
              >
                {anyIcon && <IconSlot>{item.icon}</IconSlot>}
                <span className="flex-1">{item.text}</span>
                {index === selectedIndex && <Check aria-hidden className="size-4 shrink-0" />}
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Root>
      <input ref={hiddenRef} type="hidden" name={name} value={value} data-focus-id={id} />
    </div>
  );
}

/** Mismo ancho con o sin ícono, para que los textos queden alineados. */
function IconSlot({ children }: { children?: React.ReactNode }) {
  return (
    <span aria-hidden className="flex w-5 shrink-0 items-center justify-center">
      {children}
    </span>
  );
}
