import { RoleIcon } from "@/components/role-icon";
import { IconSelect } from "@/components/ui/icon-select";

/** Un rol de la lista, cada uno con su ícono. */
export function RoleSelect({
  id,
  name = id,
  label,
  roles,
  emptyLabel,
  defaultValue,
  describedBy,
}: {
  id: string;
  name?: string;
  label: string;
  roles: Record<string, string>;
  /** La opción vacía («Cualquiera», «Ninguno»); sin ella, hay que elegir un rol. */
  emptyLabel?: string;
  defaultValue?: string | null;
  describedBy?: string;
}) {
  const items = [
    ...(emptyLabel === undefined ? [] : [{ value: "", text: emptyLabel }]),
    ...Object.entries(roles).map(([value, text]) => ({
      value,
      text,
      icon: <RoleIcon role={value} className="size-4" />,
    })),
  ];
  return (
    <IconSelect
      id={id}
      name={name}
      label={label}
      items={items}
      defaultValue={defaultValue ?? ""}
      describedBy={describedBy}
    />
  );
}

/** Los íconos de roles para las etiquetas de MultiSelect. */
export function roleIcons(roles: Record<string, string>) {
  return Object.fromEntries(
    Object.keys(roles).map((role) => [role, <RoleIcon key={role} role={role} className="size-4" />]),
  );
}
