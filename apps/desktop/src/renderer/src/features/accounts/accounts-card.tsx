import { useState, type SyntheticEvent } from "react";
import { Field } from "@/components/field";
import { ProblemText } from "@/components/problem-text";
import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import { Textarea } from "@packages/ui/components/textarea";
import type { Accounts } from "../../../../shared/accounts";

const toLines = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

const describe = ({ length }: Accounts): string =>
  length === 0 ? "Saved. Any signed-in account is used." : "Saved. Only these accounts are used.";

interface AccountsCardProps {
  saved: Accounts;
}

export const AccountsCard = ({ saved }: AccountsCardProps) => {
  const [text, setText] = useState(saved.join("\n"));
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");

  const save = async (): Promise<void> => {
    const result = await window.storypilot.accounts.save(toLines(text));
    setProblem(result.ok ? "" : result.problem);
    setNotice(result.ok ? describe(result.accounts) : "");
    if (result.ok) {
      setText(result.accounts.join("\n"));
    }
  };

  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    void save();
  };

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Google accounts</CardTitle>
        <CardDescription>
          Which accounts StoryPilot may use in Flow and Gemini. Leave it empty to use the one that
          is open. You sign in to them in Chrome yourself.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={submit}>
          <Field
            hint="One email address per line, the preferred one first."
            label="Email addresses"
          >
            {({ hintId, id }) => (
              <Textarea
                aria-describedby={hintId}
                id={id}
                onChange={(event) => {
                  setText(event.target.value);
                  setNotice("");
                }}
                placeholder="name@gmail.com"
                spellCheck={false}
                value={text}
              />
            )}
          </Field>
          <ProblemText problem={problem} />
          <div className="flex items-center gap-3">
            <Button type="submit">Save</Button>
            <p className="text-sm text-muted-foreground" role="status">
              {notice}
            </p>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
