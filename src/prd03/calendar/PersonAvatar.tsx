import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { Person } from "../types";

export function PersonAvatar({ person, className }: { person: Person | undefined; className?: string }) {
  return (
    <Avatar className={cn("size-7", className)}>
      {person?.photo && <AvatarImage src={person.photo} alt={person.name} className="object-cover" />}
      <AvatarFallback className="text-[10px]">{person?.initials ?? "?"}</AvatarFallback>
    </Avatar>
  );
}
