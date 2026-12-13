import { Users } from "lucide-react";
import { Avatar, glass, tones } from "@/design/components";
import type { Member, RoomView } from "@/lib/contracts";

function presence(member: Member) {
  if (!member.online) return "Away";
  switch (member.voice) {
    case "off":
      return "Online";
    case "live":
      return "In voice";
    case "speaking":
      return "Speaking";
    default:
      return "Muted";
  }
}

export function ParticipantAvatar({ member }: { member: Member }) {
  const status = presence(member);
  return (
    <Avatar
      person={{
        name: member.name,
        tone: tones[member.tone % tones.length],
        status: status === "In voice" ? "Online" : status,
      }}
    />
  );
}

export function Participants({
  room,
  userId,
}: {
  room: RoomView;
  userId: string;
}) {
  return (
    <aside className={glass("frosted") + " people stack"}>
      <h3 className="cl-row">
        <Users size={18} /> Students ({room.members.length})
      </h3>
      {room.members.map((member) => (
        <div key={member.id} className="person">
          <ParticipantAvatar member={member} />
          <div>
            <strong>
              {member.name}
              {member.id === userId ? " (you)" : ""}
            </strong>
            <p className="small">
              {member.id === room.host ? "Host · " : ""}
              {presence(member)}
            </p>
          </div>
        </div>
      ))}
    </aside>
  );
}
