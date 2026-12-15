"use client";

import { Button } from "@/components/ui/button";
import { Swap } from "@/components/ui/swap";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/** label: texto visible junto al ícono (en el pie de página). */
const ThemeSwitcher = ({ label }: { label?: string }) => {
  // false on the server and during hydration, true afterwards on the client,
  // so the theme UI never causes a hydration mismatch
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const { theme, setTheme } = useTheme();

  if (!mounted) {
    return null;
  }

  const ICON_SIZE = 16;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* 40 px de alto, como la campana. */}
        <Button
          variant="ghost"
          size={label ? "default" : "icon"}
          className={label ? "h-10 gap-2 px-3" : "size-10"}
          aria-label="Cambiar tema"
        >
          <Swap
            value={theme === "light" || theme === "dark" ? theme : "system"}
            items={{
              light: <Sun size={ICON_SIZE} className="text-muted-foreground" />,
              dark: <Moon size={ICON_SIZE} className="text-muted-foreground" />,
              system: <Laptop size={ICON_SIZE} className="text-muted-foreground" />,
            }}
          />
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-content" align="start">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(e) => setTheme(e)}
        >
          <DropdownMenuRadioItem className="flex gap-2" value="light">
            <Sun size={ICON_SIZE} className="text-muted-foreground" />{" "}
            <span>Claro</span>
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem className="flex gap-2" value="dark">
            <Moon size={ICON_SIZE} className="text-muted-foreground" />{" "}
            <span>Oscuro</span>
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem className="flex gap-2" value="system">
            <Laptop size={ICON_SIZE} className="text-muted-foreground" />{" "}
            <span>Sistema</span>
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export { ThemeSwitcher };
