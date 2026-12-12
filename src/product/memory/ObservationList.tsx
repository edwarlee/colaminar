import { MathText } from "../math";

export function ObservationList({
  title,
  items,
}: {
  title: string;
  items: string[];
}) {
  return (
    <section className="group">
      <h3>{title}</h3>
      {items.length ? (
        <ul>
          {items.map((s, i) => (
            <li key={i}>
              <MathText text={s} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="small">No observations yet.</p>
      )}
    </section>
  );
}
