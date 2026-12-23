"use client";

import { useEffect, useState } from "react";
import { DEFAULT_LIVING_FLOOR } from "@/lib/budget";
import type { BootstrapPayload } from "@/lib/types";

export interface SavingsPatch {
  savings_target_mode: BootstrapPayload["settings"]["savings_target_mode"];
  savings_target_amount: number;
  savings_target_percent: number;
  living_floor_amount: number;
}

/** What the user is trying out, before saving. It follows the saved values at each opening. */
export function useSavingsDraft(settings: BootstrapPayload["settings"], open: boolean) {
  const {
    savings_target_mode: savedMode,
    savings_target_amount: savedAmount,
    savings_target_percent: savedPercent,
  } = settings;
  const savedFloor = Number.isFinite(settings.living_floor_amount)
    ? settings.living_floor_amount
    : DEFAULT_LIVING_FLOOR;
  const [mode, setMode] = useState(savedMode);
  const [amount, setAmount] = useState(savedAmount);
  const [percent, setPercent] = useState(savedPercent);
  const [floor, setFloor] = useState(savedFloor);

  useEffect(() => {
    if (!open) return;
    setMode(savedMode);
    setAmount(savedAmount);
    setPercent(savedPercent);
    setFloor(savedFloor);
  }, [open, savedMode, savedAmount, savedPercent, savedFloor]);

  return { mode, setMode, amount, setAmount, percent, setPercent, floor, setFloor };
}

export type SavingsDraft = ReturnType<typeof useSavingsDraft>;
