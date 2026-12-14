import { Lock, LockOpen, Users, UserX } from "lucide-react";
import { Avatar, Button, IconButton, glass, tones } from "@/design/components";
import type { Member, RoomView } from "@/lib/contracts";
import type { HostCommand } from "@/lib/room-commands";
import { useApp } from "../shell";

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
  manage,
}: {
  room: RoomView;
  userId: string;
  manage: (command: HostCommand) => Promise<unknown>;
}) {
  const { busy } = useApp();
  const isHost = room.host === userId;
  const open =
    room.phase !== "COMPLETED" && room.phase !== "SYNTHESIZING_MEMORY";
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
            {isHost && open && member.id !== userId && (
              <IconButton
                variant="ghost"
                label={"Remove " + member.name}
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      `Remove ${member.name}? They won't be able to rejoin this room.`,
                    )
                  )
                    void manage({ op: "remove", user: member.id });
                }}
              >
                <UserX size={17} />
              </IconButton>
            )}
          </div>
        );
      })}
      {isHost && open && (
        <Button
          variant="secondary"
          className="room-lock-btn"
          disabled={busy}
          aria-pressed={room.locked}
          onClick={() => void manage({ op: "lock", locked: !room.locked })}
        >
          {room.locked ? <Lock size={16} /> : <LockOpen size={16} />}
          {room.locked
            ? "Room closed to new students"
            : "Close room to new students"}
        </Button>
      )}
    </aside>
  );
}
