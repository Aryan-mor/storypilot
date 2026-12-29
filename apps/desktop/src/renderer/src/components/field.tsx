import { useId, type ReactNode } from "react";
import { Label } from "@packages/ui/components/label";

interface FieldProps {
  children: (ids: { hintId: string; id: string }) => ReactNode;
  hint?: string | undefined;
  label: string;
}

export const Field = ({ children, hint, label }: FieldProps) => {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children({ hintId, id })}
      {hint ? (
        <p className="text-sm text-pretty text-muted-foreground" id={hintId}>
          {hint}
        </p>
      ) : null}
    </div>
  );
};
