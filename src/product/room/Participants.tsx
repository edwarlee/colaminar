import { useState } from "react";
import {
  Check,
  ListOrdered,
  Lock,
  LockOpen,
  Presentation,
  Users,
  UserX,
} from "lucide-react";
import { Avatar, Button, Dialog, IconButton, tones } from "@/design/components";
import type { Member, RoomView } from "@/lib/contracts";
import type { HostCommand } from "@/lib/room-commands";
import { useApp } from "../shell";
import { useI18n } from "../i18n";
import { MathText } from "../math";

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
  const [removing, setRemoving] = useState<string>();
  const target = room.members.find((member) => member.id === removing);
  const isHost = room.host === userId;
  const open =
    room.phase !== "COMPLETED" && room.phase !== "SYNTHESIZING_MEMORY";
  return (
    <aside className="people stack">
      <h2 className="rail-title">
        <Users size={16} />
        {m.participants.heading(room.members.length)}
      </h2>
      {room.members.map((member) => {
        const state = presence(member);
        const explaining =
          room.phase === "PEER_EXPLAIN" &&
          room.spotlight?.explainer === member.id;
        return (
          <div
            key={member.id}
            className="person"
            data-explaining={explaining || undefined}
            data-speaking={state === "Speaking" ? "true" : undefined}
          >
            <ParticipantAvatar member={member} />
            <div className="group">
              <strong>
                {member.name}
                {member.id === userId ? m.participants.you : ""}
              </strong>
              <p className="small person-status">
                {explaining && (
                  <Presentation size={15} aria-label={m.phases.PEER_EXPLAIN} />
                )}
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
                onClick={() => setRemoving(member.id)}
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
      {target && isHost && open && manage && (
        <Dialog
          title={m.participants.remove(target.name)}
          onDismiss={() => setRemoving(undefined)}
        >
          <p>{m.participants.removeConfirm(target.name)}</p>
          <div className="cl-row">
            <Button variant="secondary" onClick={() => setRemoving(undefined)}>
              {m.agenda.cancel}
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                setRemoving(undefined);
                return manage({ op: "remove", user: target.id });
              }}
            >
              {m.participants.remove(target.name)}
            </Button>
          </div>
        </Dialog>
      )}
      {room.phase !== "LOBBY" && open && (
        <section className="session-outline">
          <h2 className="rail-title">
            <ListOrdered size={17} />
            {m.agenda.title}
          </h2>
          <ol>
            {room.plan.concepts.map((item, index) => (
              <li
                key={index}
                aria-current={index === room.index ? "step" : undefined}
              >
                <span className="outline-index" aria-hidden>
                  {index < room.index ? <Check size={14} /> : index + 1}
                </span>
                <MathText text={item.name} />
              </li>
            ))}
          </ol>
        </section>
      )}
    </aside>
  );
}
