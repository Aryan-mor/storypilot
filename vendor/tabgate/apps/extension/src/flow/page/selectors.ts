/** Everything tabgate looks for in the Flow page. Seen in Flow on 2026-12-23. */
export const SELECTORS = {
  addIngredients: 'button[aria-label="Add ingredients to the prompt box"]',
  /** The list of the project's pictures that the button above opens. */
  addToPrompt: "flow-add-menu-popover-content .detail-add-to-prompt-btn",
  aspectRatio: 'button[aria-label^="Aspect ratio"]',
  /** On an opened picture. Seen on 2026-12-28. */
  back: 'button[aria-label="Back button to go to previous page"]',
  asset: "flow-add-menu-asset-item",
  assetKind: "flow-add-menu-side-nav .side-nav-list-item-title",
  assetList: "flow-add-menu-asset-list",
  assetName: ".asset-title",
  assetPreview: "flow-add-menu-popover-content img",
  assetSearch: 'input[aria-label="Search assets"]',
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
  /** On the home page. Reported on 2026-12-29. */
  tab: '[role="tab"]',
  tile: "flow-grid-tile-container",
  tilePicture: 'img[src*="/asb/"]',
} as const;

export const TEXTS = {
  allAssets: "All",
  backToProjects: /Back to projects$/,
  cost: /Generating will use (\d+) credits?/i,
  failed: /not been charged/i,
  model: "Nano Banana 3",
  noAssets: "No assets found",
  newProject: /New project$/,
  /** The home page tab with that button. An icon's name may come before the label. */
  projectsTab: /^(?:[a-z0-9_]+\s*)?Projects$/,
  retry: /retry/i,
} as const;
