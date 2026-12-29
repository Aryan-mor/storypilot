/**
 * Everything tabgate looks for in the Gemini page. Gemini has two layouts, and an account can have
 * either: one marks its parts with test ids (seen on 2026-12-24), the other names them only by
 * their tags and labels (seen on 2026-12-29).
 */
export const SELECTORS = {
  code: '[data-testid="code-content"], code-block code',
  /** Shown under an answer once it is complete. */
  copyAnswer: '[data-testid="response-copy-button"], message-actions button[aria-label="Copy"]',
  notice: '[role="alert"], [role="status"], [role="alertdialog"], mat-snack-bar-container',
  promptBox: '[role="textbox"][contenteditable="true"]',
  query: '[data-test-id="user-query"], user-query',
  response: '[data-test-id="model-response"], model-response',
  send: 'button[aria-label="Send message"]',
  signIn: '[data-test-id="sign-in-button"]',
  stop: 'button[aria-label="Stop response"]',
  tab: '[role="tab"], gem-segmented-button button',
} as const;

export const TEXTS = {
  /** Gemini shows JSON as a tree, and its text only on this tab. */
  codeTab: "Code",
} as const;
