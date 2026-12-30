import { describe, expect, it } from "vitest";
import { redactSecrets } from "./connection-redact";

describe("redactSecrets", () => {
  it("removes a key from a message", () => {
    expect(redactSecrets("Bearer sk-live-secret failed", ["sk-live-secret"])).toBe(
      "Bearer [redacted] failed",
    );
  });

  it("removes the private key inside a Vertex JSON file", () => {
    const secret = JSON.stringify({
      // eslint-disable-next-line @typescript-eslint/naming-convention -- the field names of Google's key file
      client_email: "bot@example.com",
      // eslint-disable-next-line @typescript-eslint/naming-convention -- the field names of Google's key file
      private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----",
      // eslint-disable-next-line @typescript-eslint/naming-convention -- the field names of Google's key file
      project_id: "demo",
    });
    const text = `failed with -----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----`;
    expect(redactSecrets(text, [secret])).not.toContain("BEGIN PRIVATE KEY");
  });

  it("leaves short values that are not secrets", () => {
    expect(redactSecrets("code 12", ["12"])).toBe("code 12");
  });
});
