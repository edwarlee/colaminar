import { RichText } from "../math";

export function ObservationList({
  title,
  items,
  empty = "No observations yet.",
}: {
  title: string;
  items: string[];
  empty?: string | null;
}) {
  if (!items.length && empty === null) return null;
  return (
    <section className="obs-list">
      <h3>{title}</h3>
      {items.length ? (
        <ul>
          {items.map((s, i) => (
            <li key={i}>
              <RichText text={s} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="small">{empty}</p>
      )}
    </section>
  );
}
