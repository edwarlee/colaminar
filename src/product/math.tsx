import { Formula } from "@/design/components";
import { splitMath } from "@/lib/math";

export function MathText({ text }: { text: string }) {
  return (
    <>
      {splitMath(text).map((part, i) => {
        if (typeof part === "string") return part;
        if (!part.tex.trim()) return null;
        return <Formula key={i} {...part} />;
      })}
    </>
  );
}
