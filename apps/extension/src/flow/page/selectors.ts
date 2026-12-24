/** Everything StoryPilot looks for in the Flow page. Seen in Flow on 2026-12-23. */
export const SELECTORS = {
  aspectRatio: 'button[aria-label^="Aspect ratio"]',
  clearPrompt: 'button[aria-label="Clear prompt"]',
  flowAgent: 'button[aria-label="Flow Agent"]',
  generate: 'button[aria-label="Start generation"]',
  notice: '[role="alert"], [role="status"], [role="alertdialog"], mat-snack-bar-container',
  openPane: ".cdk-overlay-pane",
  promptBox: '[role="textbox"][contenteditable="true"]',
  ratioOption: '[role="menuitemradio"]',
  reference: 'img[alt="Ingredient image"]',
  settingChoice: '[role="radio"]',
  settings: 'button[aria-label="Settings trigger"]',
  tile: "flow-grid-tile-container",
  tilePicture: 'img[src*="/asb/"]',
} as const;

export const TEXTS = {
  backToProjects: /Back to projects$/,
  cost: /Generating will use (\d+) credits?/i,
  failed: /not been charged/i,
  model: "Nano Banana 3",
  newProject: /New project$/,
  retry: /retry/i,
} as const;
