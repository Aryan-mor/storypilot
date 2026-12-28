import { useState } from "react";
import { PageHeader } from "@/layout/page-header";
import { Label } from "@packages/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@packages/ui/components/radio-group";
import { THEMES, themeSchema, type Theme } from "../../../../shared/theme";
import { AboutApp } from "./about-app";
import { savedTheme, saveTheme } from "./theme-preference";

const THEME_LABELS: Record<Theme, string> = {
  dark: "Dark",
  light: "Light",
  system: "Same as the computer",
};

export const SettingsPage = () => {
  const [theme, setTheme] = useState(savedTheme);

  const changeTheme = (value: string): void => {
    const next = themeSchema.parse(value);
    setTheme(next);
    saveTheme(next);
  };

  return (
    <>
      <PageHeader
        summary="How StoryPilot looks on this computer, and which version it is."
        title="Settings"
      />
      <h2 className="mb-4 font-medium" id="theme-heading">
        Theme
      </h2>
      <RadioGroup aria-labelledby="theme-heading" onValueChange={changeTheme} value={theme}>
        {THEMES.map((option) => (
          <Label className="flex items-center gap-3 py-1 font-normal" key={option}>
            <RadioGroupItem value={option} />
            {THEME_LABELS[option]}
          </Label>
        ))}
      </RadioGroup>
      <AboutApp />
    </>
  );
};
