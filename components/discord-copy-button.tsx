import { siDiscord } from "simple-icons";
import { CopyHandleButton } from "@/components/copy-handle-button";

/** El logo de Discord: al picarle copia el usuario, porque Discord no tiene enlaces a perfiles. */
export function DiscordCopyButton({ username }: { username: string }) {
  return (
    <CopyHandleButton label="Discord" handle={username}>
      <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className="size-[18px]">
        <path d={siDiscord.path} />
      </svg>
    </CopyHandleButton>
  );
}
