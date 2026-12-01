import { RoleIcon } from "@/components/role-icon";

/** Roles como etiquetas con el ícono de su posición; `ranked` los numera. */
export function RoleTags({
  roles,
  labels,
  ranked = false,
}: {
  roles: readonly string[];
  labels: Readonly<Record<string, string>>;
  ranked?: boolean;
}) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {roles.map((role, index) => (
        <li
          key={role}
          className="flex items-center gap-1.5 rounded-md bg-secondary py-1 pl-1.5 pr-2.5 text-xs font-semibold"
        >
          <RoleIcon role={role} className="size-4" />
          {ranked && `${index + 1}. `}
          {labels[role]}
        </li>
      ))}
    </ul>
  );
}
