import { OptionField } from "@/components/option-field";
import {
  DEFAULT_ORIGINAL_LANGUAGE,
  DEFAULT_STORY_LANGUAGES,
  languageName,
  LANGUAGES,
  type Language,
} from "@packages/db/episodes/languages";
import { Checkbox } from "@packages/ui/components/checkbox";
import { Label } from "@packages/ui/components/label";

export interface LanguageChoice {
  languages: Language[];
  /** "" while an old story still waits for the user to choose its original language. */
  originalLanguage: Language | "";
}

export const defaultLanguageChoice = (): LanguageChoice => ({
  languages: [...DEFAULT_STORY_LANGUAGES],
  originalLanguage: DEFAULT_ORIGINAL_LANGUAGE,
});

interface LanguageFieldsProps {
  lockedOriginal?: boolean;
  onChange: (choice: LanguageChoice) => void;
  value: LanguageChoice;
}

const withLanguage = (
  languages: readonly Language[],
  language: Language,
  on: boolean,
): Language[] => {
  if (on) {
    return LANGUAGES.filter((code) => code === language || languages.includes(code));
  }
  return languages.filter((code) => code !== language);
};

export const LanguageFields = ({
  lockedOriginal = false,
  onChange,
  value,
}: LanguageFieldsProps) => {
  const toggle = (language: Language, on: boolean): void => {
    const languages = withLanguage(value.languages, language, on);
    if (languages.length === 0) {
      return;
    }
    const originalLanguage =
      value.originalLanguage !== "" && languages.includes(value.originalLanguage)
        ? value.originalLanguage
        : (languages[0] ?? value.originalLanguage);
    onChange({ languages, originalLanguage });
  };

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Languages</legend>
        {LANGUAGES.map((language) => {
          const checked = value.languages.includes(language);
          const locked = language === value.originalLanguage;
          return (
            <div className="flex items-center gap-2" key={language}>
              <Checkbox
                checked={checked}
                disabled={locked}
                id={`language-${language}`}
                onCheckedChange={(next) => {
                  toggle(language, next === true);
                }}
              />
              <Label htmlFor={`language-${language}`}>{languageName(language)}</Label>
            </div>
          );
        })}
      </fieldset>
      <OptionField
        hint={
          lockedOriginal
            ? "The original cannot change once an episode has a script."
            : "Scripts are written in this language. The others are translations."
        }
        label="Original language"
        onChange={(originalLanguage) => {
          if (lockedOriginal) {
            return;
          }
          onChange({
            languages: value.languages.includes(originalLanguage)
              ? value.languages
              : [...value.languages, originalLanguage],
            originalLanguage,
          });
        }}
        options={value.languages}
        placeholder="Choose the original language"
        titleOf={languageName}
        value={value.originalLanguage}
      />
    </div>
  );
};
