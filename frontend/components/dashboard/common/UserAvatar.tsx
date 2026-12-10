import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";

// Deterministic accent per person so the same name always gets the same colour.
const AVATAR_TONES = [
  "bg-brand-purple-soft text-[#7a3fc4]",
  "bg-brand-blue-soft text-[#2f68c0]",
  "bg-brand-lime-soft text-[#55700a]",
  "bg-[#fde8f4] text-[#b4387f]",
];

function toneFor(name: string) {
  const hash = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

type UserAvatarProps = {
  name: string;
  size?: "sm" | "default" | "lg";
  className?: string;
};

export function UserAvatar({ name, size = "default", className }: UserAvatarProps) {
  return (
    <Avatar size={size} className={className}>
      <AvatarFallback className={cn("text-[10px] font-medium", toneFor(name))}>
        {getInitials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

/** Overlapping avatars, e.g. a project team. */
export function AvatarStack({ names, max = 4 }: { names: string[]; max?: number }) {
  const visible = names.slice(0, max);
  const hidden = names.length - visible.length;

  return (
    <div className="flex -space-x-2">
      {visible.map((name) => (
        <UserAvatar key={name} name={name} size="sm" className="ring-2 ring-white" />
      ))}
      {hidden > 0 && (
        <span className="grid size-6 place-items-center rounded-full bg-surface text-[10px] text-ink-muted ring-2 ring-white">
          +{hidden}
        </span>
      )}
    </div>
  );
}
