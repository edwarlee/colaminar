import { ArrowUpRight } from "lucide-react";
import { glass } from "@/design/components";
import { slug, type Page } from "./pages";

export function Panel({
  title,
  link,
  children,
}: {
  title: string;
  link?: Page;
  children: React.ReactNode;
}) {
  return (
    <section className={glass("reading") + " ds-panel"}>
      <header>
        <h2>{title}</h2>
        {link && (
          <a aria-label={"Explore " + link} href={slug(link)}>
            <ArrowUpRight size={19} />
          </a>
        )}
      </header>
      {children}
    </section>
  );
}
