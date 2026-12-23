"use client";

import Image from "next/image";
import { useEffect } from "react";
import homeScreen from "@/assets/landing/home.webp";
import { SPRING, usePlayOnView, wait, wantsStillness } from "./motion";

// Same example figures as the screen capture: 2 100 € minus 890 € of bills leaves 1 210 €.
const BANK_BALANCE = 2100;
const BILLS = [
  { label: "Loyer", amount: 750 },
  { label: "Électricité", amount: 90 },
  { label: "Internet", amount: 50 },
];

const euro = new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" });

function countDown(
  target: Element,
  from: number,
  to: number,
  ms: number,
  isCurrent: () => boolean,
) {
  return new Promise<void>((resolve) => {
    const start = performance.now();
    const step = (now: number) => {
      if (!isCurrent()) return resolve();
      const progress = Math.min(1, Math.max(0, (now - start) / ms));
      const eased = 1 - (1 - progress) ** 3;
      target.textContent = euro.format(Math.round(from + (to - from) * eased));
      if (progress < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

/** The phone starts from the bank balance, takes the bills away one by one, then shows the app. */
async function subtractBills(stage: HTMLElement, isCurrent: () => boolean) {
  const sum = stage.querySelector("[data-sum]");
  const phone = stage.querySelector("[data-phone]");
  const bills = [...stage.querySelectorAll<HTMLElement>("[data-bill]")];
  if (!sum || !phone) return;

  let left = BANK_BALANCE;
  sum.textContent = euro.format(left);
  for (const bill of bills) bill.style.opacity = "0";
  stage.classList.replace("is-done", "is-playing");
  await wait(1100);

  for (const [index, bill] of bills.entries()) {
    if (!isCurrent()) return;
    const side = index % 2 ? 1 : -1;
    bill.style.opacity = "";
    bill.animate(
      [
        {
          opacity: 0,
          transform: `translate(${side * 150}px, 60px) rotate(${side * 9}deg) scale(.8)`,
        },
        { opacity: 1, transform: "none" },
      ],
      { duration: 650, easing: SPRING },
    );
    await wait(330);
    phone.animate([{ scale: 1 }, { scale: 0.982 }, { scale: 1 }], { duration: 380 });
    const next = left - BILLS[index].amount;
    await countDown(sum, left, next, 620, isCurrent);
    left = next;
    await wait(200);
  }

  await wait(350);
  stage.classList.replace("is-playing", "is-done");
}

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

export function LandingPhone() {
  const stage = usePlayOnView<HTMLDivElement>(subtractBills, { visible: 0.5 });

  // With a mouse, the phone turns towards the pointer.
  useEffect(() => {
    const element = stage.current;
    const area = element?.closest("section");
    if (!element || !area || wantsStillness()) return;
    if (!window.matchMedia("(hover: hover)").matches) return;
    const turn = (event: PointerEvent) => {
      const box = element.getBoundingClientRect();
      const x = clamp((event.clientX - box.left - box.width / 2) / 600);
      const y = clamp((event.clientY - box.top - box.height / 2) / 500);
      element.style.setProperty("--ry", `${x * 14}deg`);
      element.style.setProperty("--rx", `${-y * 9}deg`);
    };
    const rest = () => {
      element.style.removeProperty("--ry");
      element.style.removeProperty("--rx");
    };
    area.addEventListener("pointermove", turn);
    area.addEventListener("pointerleave", rest);
    return () => {
      area.removeEventListener("pointermove", turn);
      area.removeEventListener("pointerleave", rest);
    };
  }, [stage]);

  return (
    <div ref={stage} data-testid="phone" className="landing-stage is-done">
      <div data-phone className="landing-tilt">
        <div className="landing-phone w-[min(320px,82vw)]">
          <div className="landing-screen">
            <Image
              src={homeScreen}
              alt="Écran d'accueil d'Ankora : 1 210 € de disponible réel, soit 2 100 € de solde moins 890 € de factures à venir"
              width={390}
              height={640}
              unoptimized
              priority
              className="block h-auto w-full rounded-t-[40px]"
            />
            <div className="landing-dim" />
            <div className="landing-calc" aria-hidden="true">
              <span>Solde à la banque</span>
              <b data-sum />
              <small>moins les factures encore à passer</small>
            </div>
          </div>
        </div>
      </div>
      {BILLS.map((bill) => (
        <span key={bill.label} data-bill className="landing-bill" aria-hidden="true">
          {bill.label} <em>−{bill.amount} €</em>
        </span>
      ))}
    </div>
  );
}
