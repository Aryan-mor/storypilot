import { Button } from "@packages/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@packages/ui/components/dialog";

interface ConnectDialogProps {
  /** The dialog is shown while there is a code. */
  code: string | undefined;
  onCancel: () => void;
  /** Hides the dialog. The request stays open. */
  onClose: () => void;
  onOpenTabgate: () => void;
}

export const ConnectDialog = ({ code, onCancel, onClose, onOpenTabgate }: ConnectDialogProps) => (
  <Dialog
    onOpenChange={(isOpen) => {
      if (!isOpen) {
        onClose();
      }
    }}
    open={code !== undefined}
  >
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Allow StoryPilot in tabgate</DialogTitle>
        <DialogDescription>
          Allow it only if tabgate shows the same code as the one here.
        </DialogDescription>
      </DialogHeader>
      <p className="text-center font-mono text-3xl tracking-[0.25em] select-all">{code}</p>
      <DialogFooter>
        <Button onClick={onCancel} variant="ghost">
          Cancel
        </Button>
        <Button onClick={onOpenTabgate}>Open tabgate</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
