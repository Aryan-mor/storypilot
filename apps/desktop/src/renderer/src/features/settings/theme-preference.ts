import { DEFAULT_THEME, themeSchema, type Theme } from "../../../../shared/theme";

const STORAGE_KEY = "theme";

export const savedTheme = (): Theme =>
  themeSchema.catch(DEFAULT_THEME).parse(localStorage.getItem(STORAGE_KEY));

export const applySavedTheme = (): void => {
  void window.storypilot.setTheme(savedTheme());
};

export const saveTheme = (theme: Theme): void => {
  localStorage.setItem(STORAGE_KEY, theme);
  applySavedTheme();
};
