"use client";

import { BottomSheet } from "./BottomSheet";
import { SavingsStrategyForm } from "./SavingsStrategyForm";
import { useSavingsDraft, type SavingsPatch } from "@/lib/use-savings-draft";
import type { BootstrapPayload } from "@/lib/types";

interface SavingsSheetProps {
  open: boolean;
  onClose: () => void;
  data: BootstrapPayload;
  onSave: (patch: SavingsPatch) => Promise<boolean>;
}

/** Opened from the transfer plan, so that the effect shows there once saved. */
export function SavingsSheet({ open, onClose, data, onSave }: SavingsSheetProps) {
  const draft = useSavingsDraft(data.settings, open);
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Régler mon épargne"
      subtitle="Ton plan de virements du mois suit ce réglage"
      compact
    >
      <SavingsStrategyForm
        data={data}
        draft={draft}
        onSave={async (patch) => {
          if (await onSave(patch)) onClose();
        }}
      />
    </BottomSheet>
  );
}
