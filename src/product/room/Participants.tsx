import { Lock, LockOpen, Users, UserX } from "lucide-react";
import { Avatar, Button, IconButton, glass, tones } from "@/design/components";
import type { Member, RoomView } from "@/lib/contracts";
import type { HostCommand } from "@/lib/room-commands";
import { useApp } from "../shell";
import { useI18n } from "../i18n";

function presence(member: Member) {
  if (!member.online) return "Away" as const;
  switch (member.voice) {
    case "off":
      return "Online" as const;
    case "live":
      return "In voice" as const;
    case "speaking":
      return "Speaking" as const;
    default:
      return "Muted" as const;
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
  manage?: (command: HostCommand) => Promise<unknown>;
}) {
  const { busy } = useApp();
  const { m } = useI18n();
  const isHost = room.host === userId;
  const open =
    room.phase !== "COMPLETED" && room.phase !== "SYNTHESIZING_MEMORY";
  return (
    <aside className={glass("reading") + " people stack"}>
      <h3 className="rail-title">
        <Users size={16} />
        {m.participants.heading(room.members.length)}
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
                {member.id === userId ? m.participants.you : ""}
              </strong>
              <p className="small person-status">
                {member.id === room.host && (
                  <span className="host-tag">{m.participants.host}</span>
                )}
                <span>{m.participants.status[state]}</span>
              </p>
            </div>
            {isHost && open && manage && member.id !== userId && (
              <IconButton
                variant="ghost"
                label={m.participants.remove(member.name)}
                disabled={busy}
                onClick={() => {
                  if (confirm(m.participants.removeConfirm(member.name)))
                    return manage({ op: "remove", user: member.id });
                }}
              >
                <UserX size={17} />
              </IconButton>
            )}
          </div>
        );
      })}
      {isHost && open && manage && (
        <Button
          variant="secondary"
          className="room-lock-btn"
          disabled={busy}
          aria-pressed={room.locked}
          onClick={() => manage({ op: "lock", locked: !room.locked })}
        >
          {room.locked ? <Lock size={16} /> : <LockOpen size={16} />}
          {room.locked ? m.participants.roomClosed : m.participants.closeRoom}
        </Button>
      )}
    </aside>
  );
}
