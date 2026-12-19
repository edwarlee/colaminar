import { useI18n } from "../i18n";
import { en } from "./en";
import { de } from "./de";
import { zh } from "./zh";

const copy = { en, de, zh };
export function useDemoCopy() {
  const { locale } = useI18n();
  return copy[locale];
}
