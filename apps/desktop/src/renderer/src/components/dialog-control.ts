/** Opens and closes a dialog from outside of it. */
export interface DialogControl {
  isOpen: boolean;
  /** Where the focus goes after closing. A dialog with its own trigger returns there by itself. */
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (isOpen: boolean) => void;
}
