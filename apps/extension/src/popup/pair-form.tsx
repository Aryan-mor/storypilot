import { useId, useState } from "react";
import { PAIRING_CODE_LENGTH } from "@packages/protocol/limits";
import type { PairProblem } from "../link/link-state";
import { askToPair } from "./background-api";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "./ui/input-otp";
import { Label } from "./ui/label";

const PROBLEMS = {
  appClosed: "The program is not running. Start it and try again.",
  codeExpired: "This code no longer works. Get a new one in the program.",
  codeWrong: "This is not the code of the program. Check it and try again.",
  notPaired: "The pairing did not finish. Get a new code in the program.",
  notSaved: "The program could not save the pairing on this computer.",
} as const satisfies Record<PairProblem, string>;

const SLOTS = Array.from({ length: PAIRING_CODE_LENGTH }, (_, index) => index);

export const PairForm = () => {
  const id = useId();
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<null | PairProblem>(null);
  const [tries, setTries] = useState(0);
  const [isPairing, setIsPairing] = useState(false);

  const pair = async (completeCode: string): Promise<void> => {
    setIsPairing(true);
    setProblem(await askToPair(completeCode));
    setIsPairing(false);
    setCode("");
    setTries((count) => count + 1);
  };

  return (
    <div className="space-y-3">
      <Label htmlFor={id}>Pairing code</Label>
      <InputOTP
        autoFocus
        disabled={isPairing}
        id={id}
        // A new key focuses the empty field again after a failed try.
        key={tries}
        maxLength={PAIRING_CODE_LENGTH}
        onChange={setCode}
        onComplete={(completeCode: string) => {
          void pair(completeCode);
        }}
        value={code}
      >
        <InputOTPGroup>
          {SLOTS.map((index) => (
            <InputOTPSlot index={index} key={index} />
          ))}
        </InputOTPGroup>
      </InputOTP>
      {problem ? (
        <p className="text-sm text-destructive" role="alert">
          {PROBLEMS[problem]}
        </p>
      ) : (
        <p className="text-sm text-pretty text-muted-foreground">
          Type pair in tabgate, or get a code in StoryPilot under Connections.
        </p>
      )}
    </div>
  );
};
