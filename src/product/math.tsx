import { Formula } from "@/design/components";

// Capturing the delimiters leaves ordinary text at even positions.
export function MathText({ text }: { text: string }) {
  text = text
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => "$$" + tex + "$$")
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => "$" + tex + "$");
  return (
    <>
      {text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g).map((part, i) => {
        if (i % 2 === 0) return part;
        const display = part.startsWith("$$"),
          delimiterLength = display ? 2 : 1;
        return (
          <Formula
            key={i}
            tex={part.slice(delimiterLength, -delimiterLength)}
            display={display}
          />
        );
      })}
    </>
  );
}
