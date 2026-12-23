"use client";

import { SPRING, usePlayOnView, wait } from "./motion";
import { BODY, HEADING, SECTION } from "./styles";

const MONTHS = "Jan Fév Mar Avr Mai Juin Juil Août Sep Oct Nov Déc".split(" ");

/** One yearly peak melts into twelve small steps. The page is drawn in its final state. */
async function spreadBill(chart: HTMLElement, isCurrent: () => boolean) {
  const part = (name: string) => chart.querySelectorAll<HTMLElement>(`.is-${name}`);
  const steps = [...part("step")];
  const move = (
    elements: Iterable<HTMLElement>,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
  ) => {
    for (const element of elements) element.animate(frames, { fill: "both", ...options });
  };
  const hidden = [{ opacity: 0 }, { opacity: 0 }];

  move([...steps, ...part("small"), ...part("trace"), ...part("instead")], hidden, { duration: 1 });
  move(
    part("ghost"),
    [
      { opacity: 1, transform: "scaleY(0)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 800, easing: SPRING },
  );
  move(
    part("big"),
    [
      { opacity: 0, transform: "translateY(20px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 500, delay: 350 },
  );
  await wait(2000);
  if (!isCurrent()) return;

  move(
    part("ghost"),
    [
      { opacity: 1, transform: "none" },
      { opacity: 1, transform: "scaleY(.093)", offset: 0.85 },
      { opacity: 0, transform: "scaleY(.093)" },
    ],
    { duration: 850, easing: "cubic-bezier(.6,0,.2,1)" },
  );
  move(
    part("big"),
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: "translateY(150px) scale(.6)" },
    ],
    { duration: 650, easing: "ease-in" },
  );
  steps.forEach((step, index) =>
    move(
      [step],
      [
        { opacity: 1, transform: "scaleY(0)" },
        { opacity: 1, transform: "scaleY(2.6)", offset: 0.45 },
        { opacity: 1, transform: "none" },
      ],
      { duration: 850, delay: 420 + (MONTHS.length - 1 - index) * 70, easing: "ease-out" },
    ),
  );
  const appear = [{ opacity: 0 }, { opacity: 1 }];
  move(part("small"), appear, { duration: 600, delay: 1500 });
  move([...part("trace"), ...part("instead")], appear, { duration: 700, delay: 1700 });
}

export function LandingYearlyBill() {
  const chart = usePlayOnView<HTMLDivElement>(spreadBill);
  return (
    <section className={SECTION}>
      <div className="landing-wave">
        <div data-reveal="" className="space-y-4">
          <h2 className={HEADING}>La grosse facture de l&apos;année devient une petite habitude</h2>
          <p className={`${BODY} text-[17px]`}>
            540 € d&apos;assurance auto en décembre, ça pique. 45 € par mois, on n&apos;y pense
            plus. Ankora fait le calcul et te dit combien garder.
          </p>
        </div>
        <div
          ref={chart}
          role="img"
          aria-label="540 € en décembre deviennent 45 € par mois pendant douze mois"
          className="landing-months"
        >
          {MONTHS.map((month) => (
            <div key={month}>
              <u className="is-step" />
              {month}
            </div>
          ))}
          <u className="is-trace" />
          <u className="is-ghost" />
          <p className="is-big">540 € d&apos;un coup</p>
          <p className="is-instead">au lieu de 540 € d&apos;un coup</p>
          <p className="is-small">45 € par mois</p>
        </div>
      </div>
    </section>
  );
}
