import { memo, useMemo, type MouseEvent } from "react";
import { renderRichText } from "@/lib/rich-text";

async function copyFormula(event: MouseEvent<HTMLElement>) {
  const button = (event.target as Element).closest<HTMLButtonElement>(
    ".tex-copy",
  );
  if (!button?.dataset.tex) return;
  let result = "Copied";
  try {
    await navigator.clipboard.writeText(button.dataset.tex);
  } catch {
    result = "Copy failed";
  }
  button.dataset.result = result;
  button.setAttribute("aria-label", result);
  window.setTimeout(() => {
    delete button.dataset.result;
    button.setAttribute("aria-label", "Copy LaTeX");
  }, 1600);
}

type Props = { text: string; streaming?: boolean; className?: string };
export const RichText = memo(function RichText({
  text,
  streaming = false,
  className = "",
}: Props) {
  const html = useMemo(
    () => ({ __html: renderRichText(text, false, streaming) }),
    [text, streaming],
  );
  return (
    <div
      className={"rich-text " + className}
      onClick={copyFormula}
      dangerouslySetInnerHTML={html}
    />
  );
});

// Compact fields (headings, choice labels) cannot contain blocks or buttons.
export const MathText = memo(function MathText({ text }: { text: string }) {
  return (
    <span
      className="rich-inline"
      dangerouslySetInnerHTML={{ __html: renderRichText(text, true) }}
    />
  );
});
