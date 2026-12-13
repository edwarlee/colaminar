import { MathText } from "../math";

export function AnswerChoices({
  options,
  value,
  onSelect,
}: {
  options: string[];
  value?: string;
  onSelect?: (value: string) => void;
}) {
  const rows = options.map((option, i) => {
    const content = (
      <>
        <span className="choice-letter">{String.fromCharCode(65 + i)}</span>
        <span className="choice-text">
          <MathText text={option} />
        </span>
      </>
    );
    return onSelect ? (
      <label key={i}>
        <input
          type="radio"
          name="choice"
          checked={value === option}
          onChange={() => onSelect(option)}
        />
        {content}
      </label>
    ) : (
      <li key={i}>{content}</li>
    );
  });
  return onSelect ? (
    <fieldset className="choices answers">
      <legend>Choose one answer</legend>
      {rows}
    </fieldset>
  ) : (
    <ol className="answers" type="A">
      {rows}
    </ol>
  );
}
