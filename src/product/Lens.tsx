// The same glass lens appears at the start and end of a study session.
export function Lens() {
  return (
    <div className="study-lens" aria-hidden>
      <div className="lens-core">
        <i />
        <i />
        <i />
      </div>
      <span />
      <span />
    </div>
  );
}
