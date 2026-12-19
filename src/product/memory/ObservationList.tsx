import { useI18n } from "../i18n";
import { RichText } from "../math";

export function ObservationList({
  title,
  heading: Heading = "h2",
  items,
  empty,
}: {
  title: string;
  heading?: "h2" | "h3";
  items: string[];
  empty?: string | null;
}) {
  const { m } = useI18n();
  if (!items.length && empty === null) return null;
  return (
    <section className="obs-list">
      <Heading>{title}</Heading>
      {items.length ? (
        <ul>
          {items.map((s, i) => (
            <li key={i}>
              <RichText text={s} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="small">{empty ?? m.memory.noObservations}</p>
      )}
    </section>
  );
}
