import { useId } from "react";
import { Input } from "@/components/ui/input";
import { SAMPLE_ROOMS } from "../events/eventForm";

/** Room combobox: sample rooms for the office, free text allowed. Replaceable later by real resource reservations. */
export function RoomSelect({ officeId, value, onChange }: { officeId: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  const rooms = SAMPLE_ROOMS[officeId] ?? [];
  return (
    <>
      <Input list={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={rooms.length ? "Choose or type a room" : "Type a room"} aria-label="Room" />
      <datalist id={id}>{rooms.map((r) => <option key={r} value={r} />)}</datalist>
    </>
  );
}
