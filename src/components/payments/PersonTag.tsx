import { personColor, type People } from "@/lib/people";

export default function PersonTag({ people, userId, meId, you }: { people: People; userId: string; meId?: string; you: string }) {
  const person = people[userId];
  if (!person) return null;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        aria-hidden="true"
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
        style={{ backgroundColor: personColor(people, userId) }}
      >
        {person.name[0]?.toUpperCase()}
      </span>
      <span className="truncate">{userId === meId ? you : person.name}</span>
    </span>
  );
}
