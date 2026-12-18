import type { AiCall, RoomView } from "@/lib/contracts";
import type { RoomCommand } from "@/lib/room-commands";
import { api } from "../client";

export function joinRoom(code: string) {
  return api(`rooms/${encodeURIComponent(code)}/join`);
}

// Only these operations return data. All other commands acknowledge the write.
type RoomResponses = {
  view: RoomView;
  ready: Pick<RoomView, "phase" | "version">;
  activity: AiCall[];
  "voice-token": { url: string; token: string };
};
type ResponseFor<Op> = Op extends keyof RoomResponses
  ? RoomResponses[Op]
  : void;

export function roomRequest<Command extends RoomCommand>(
  code: string,
  command: Command,
  version?: number,
) {
  const { op, ...fields } = command;
  return api<ResponseFor<Command["op"]>>(
    `rooms/${encodeURIComponent(code)}/${encodeURIComponent(op)}`,
    {
      ...fields,
      version,
    },
  );
}
