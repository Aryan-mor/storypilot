import { useId, useState } from "react";
import { PAIRING_CODE_LENGTH } from "@packages/protocol/limits";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@packages/ui/components/input-otp";
import { Label } from "@packages/ui/components/label";
import type { PairProblem } from "../link/link-state";
import { askToPair } from "./background-api";

const PROBLEMS = {
  appClosed: "The app is not running. Open it and try again.",
  codeExpired: "This code no longer works. Get a new one in the app.",
  codeWrong: "This is not the code in the app. Check it and try again.",
  notPaired: "The pairing did not finish. Get a new code in the app.",
  notSaved: "The app could not save the pairing on this computer.",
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
          Get a code in the app: in StoryPilot under Connections, or type pair in tabgate.
        </p>
      )}
    </div>
  );
};
