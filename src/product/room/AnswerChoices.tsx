import { Check, X } from "lucide-react";
import { MathText } from "../math";
import { useI18n } from "../i18n";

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
  const { m } = useI18n();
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
                ? m.stage.choseCorrectly
                : m.stage.choseIncorrectly
              : m.stage.correctChoice}
          </strong>
        )}
      </li>
    );
  });
  return onSelect ? (
    <fieldset
      className="choices answers"
      data-compact={
        (options.length === 4 &&
          options.every((option) => option.length <= 48)) ||
        undefined
      }
    >
      <legend>{m.stage.chooseOne}</legend>
      {rows}
    </fieldset>
  ) : (
    <ol className="answers" type="A">
      {rows}
    </ol>
  );
}
