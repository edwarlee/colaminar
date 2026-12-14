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
    <aside className={glass("reading") + " people stack"}>
      <h3 className="rail-title">
        <Users size={16} />
        Students ({room.members.length})
      </h3>
      {room.members.map((member) => {
        const state = presence(member);
        return (
          <div
            key={member.id}
            className="person"
            data-speaking={state === "Speaking" ? "true" : undefined}
          >
            <ParticipantAvatar member={member} />
            <div className="group">
              <strong>
                {member.name}
                {member.id === userId ? " (you)" : ""}
              </strong>
              <p className="small person-status">
                {member.id === room.host && (
                  <span className="host-tag">Host</span>
                )}
                <span>{state}</span>
              </p>
            </div>
          </div>
        );
      })}
    </aside>
  );
}
