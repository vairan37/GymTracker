"use client";

import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { useBackClose } from "@/lib/useBackClose";

/** The app's small centred dialog (same look as the simulation's « i »). */
export function Modal({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
}) {
  useBackClose(open, () => onOpenChange(false));
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-[70] max-h-[85dvh] w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-background p-5 shadow-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="font-heading text-lg font-bold">{title}</Dialog.Title>
            <Dialog.Close aria-label="Fermer" className="rounded-full p-1 text-muted active:bg-border">
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>
          <div className="mt-3">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
