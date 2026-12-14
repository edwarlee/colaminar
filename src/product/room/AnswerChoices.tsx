import { Check, X } from "lucide-react";
import { MathText } from "../math";

export function AnswerChoices({
  options,
  value,
  correctAnswer,
  onSelect,
}: {
  options: string[];
  value?: string;
  correctAnswer?: string;
  onSelect?: (value: string) => void;
}) {
  const rows = options.map((option, i) => {
    const selected = value === option;
    const result =
      !onSelect && correctAnswer
        ? option === correctAnswer
          ? "Correct"
          : selected
            ? "Incorrect"
            : undefined
        : undefined;
    const Mark = result === "Correct" ? Check : X;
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
      <li key={i} data-result={result}>
        {content}
        {result && (
          <strong className="choice-mark">
            <Mark size={16} aria-hidden />
            {selected
              ? result === "Correct"
                ? "Your answer is correct"
                : "Your answer is incorrect"
              : "Correct answer"}
          </strong>
        )}
      </li>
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
