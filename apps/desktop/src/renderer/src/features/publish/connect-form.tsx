import { useState } from "react";
import { Field } from "@/components/field";
import { OptionField } from "@/components/option-field";
import { ProblemText } from "@/components/problem-text";
import { TestConnection } from "@/features/services/test-connection";
import { useSaving } from "@/lib/use-saving";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import type { PostizInput } from "../../../../shared/publish";

const KINDS = ["cloud", "own"] as const;
type Kind = (typeof KINDS)[number];

const KIND_TITLES = {
  cloud: "Postiz Cloud",
  own: "My own Postiz",
} as const satisfies Record<Kind, string>;

interface ConnectFormProps {
  /** The address that is saved, if any. */
  savedAddress: string;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (input: PostizInput) => Promise<string>;
}

export const ConnectForm = ({ savedAddress, onSubmit }: ConnectFormProps) => {
  const [kind, setKind] = useState<Kind>(savedAddress ? "own" : "cloud");
  const [address, setAddress] = useState(savedAddress);
  const [key, setKey] = useState("");
  const { isSaving, problem, submit } = useSaving(() =>
    onSubmit({ address: kind === "own" ? address.trim() : "", key }),
  );
  const isIncomplete = key.trim() === "" || (kind === "own" && address.trim() === "");

  return (
    <form className="space-y-4" onSubmit={submit}>
      <OptionField
        label="Where Postiz runs"
        onChange={setKind}
        options={KINDS}
        titleOf={(option) => KIND_TITLES[option]}
        value={kind}
      />
      {kind === "own" ? (
        <Field
          hint="Such as https://postiz.example.com. Plain http works only on this computer."
          label="Address"
        >
          {({ hintId, id }) => (
            <Input
              aria-describedby={hintId}
              id={id}
              onChange={(event) => {
                setAddress(event.target.value);
              }}
              value={address}
            />
          )}
        </Field>
      ) : null}
      <Field hint="In Postiz under Settings, Public API." label="API key">
        {({ hintId, id }) => (
          <Input
            aria-describedby={hintId}
            autoComplete="off"
            id={id}
            onChange={(event) => {
              setKey(event.target.value);
            }}
            type="password"
            value={key}
          />
        )}
      </Field>
      <ProblemText problem={problem} />
      <div className="flex flex-wrap items-start gap-3">
        <Button disabled={isSaving || isIncomplete} type="submit">
          Connect Postiz
        </Button>
        <TestConnection
          input={{
            input: { address: kind === "own" ? address.trim() : "", key },
            kind: "postiz",
          }}
          key={`${kind}:${address}:${key}`}
        />
      </div>
    </form>
  );
};
