/** Everything StoryPilot looks for in the Gemini page. Seen in Gemini on 2026-12-24. */
export const SELECTORS = {
  code: '[data-testid="code-content"]',
  /** Shown under an answer once it is complete. */
  copyAnswer: '[data-testid="response-copy-button"]',
  notice: '[role="alert"], [role="status"], [role="alertdialog"], mat-snack-bar-container',
  promptBox: '[role="textbox"][contenteditable="true"]',
  query: '[data-test-id="user-query"]',
  response: '[data-test-id="model-response"]',
  send: 'button[aria-label="Send message"]',
  signIn: '[data-test-id="sign-in-button"]',
  stop: 'button[aria-label="Stop response"]',
  tab: '[role="tab"]',
} as const;

export const TEXTS = {
  /** Gemini shows JSON as a tree, and its text only on this tab. */
  codeTab: "Code",
} as const;
