import {
  LayoutGrid,
  Shapes,
  Palette,
  Type,
  Layers,
  MoveHorizontal,
  MousePointer2,
  TextCursorInput,
  PanelsTopLeft,
  Users,
  GraduationCap,
  AudioLines,
} from "lucide-react";
export const links = [
  ["Overview", LayoutGrid],
  ["Brand", Shapes],
  ["Colors", Palette],
  ["Typography", Type],
  ["Glass materials", Layers],
  ["Spacing & shape", MoveHorizontal],
  ["Motion", AudioLines],
  ["Buttons", MousePointer2],
  ["Form controls", TextCursorInput],
  ["Overlays", PanelsTopLeft],
  ["Participants", Users],
  ["Study tools", GraduationCap],
] as const;
export type Page = (typeof links)[number][0];
export const slug = (title: Page) =>
  "#" + title.toLowerCase().replace(" & ", "-").replaceAll(" ", "-");
