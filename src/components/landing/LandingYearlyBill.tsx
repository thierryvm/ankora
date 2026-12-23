"use client";

import { SPRING, usePlayOnView } from "./motion";
import { BODY, HEADING, SECTION } from "./styles";

const MONTHS = "Jan Fév Mar Avr Mai Juin Juil Août Sep Oct Nov Déc".split(" ");

/**
 * One yearly peak melts into twelve small steps. Everything is scheduled at once and nothing is
 * kept afterwards: the page is drawn in its final state, so the chart can never stay empty.
 */
function spreadBill(chart: HTMLElement) {
  for (const animation of chart.getAnimations({ subtree: true })) animation.cancel();
  const move = (name: string, frames: Keyframe[], options: KeyframeAnimationOptions) => {
    for (const element of chart.querySelectorAll(`.is-${name}`)) {
      element.animate(frames, { fill: "backwards", ...options });
    }
  };

  move(
    "ghost",
    [
      { opacity: 1, transform: "scaleY(0)", easing: SPRING },
      { opacity: 1, transform: "none", offset: 0.28 },
      { opacity: 1, transform: "none", offset: 0.7, easing: "cubic-bezier(.6,0,.2,1)" },
      { opacity: 1, transform: "scaleY(.093)", offset: 0.95 },
      { opacity: 0, transform: "scaleY(.093)" },
    ],
    { duration: 2850 }
  );
  move(
    "big",
    [
      { opacity: 0, transform: "translateY(20px)" },
      { opacity: 1, transform: "none", offset: 0.22 },
      { opacity: 1, transform: "none", offset: 0.72, easing: "ease-in" },
      { opacity: 0, transform: "translateY(150px) scale(.6)" },
    ],
    { duration: 2300, delay: 350 }
  );
  chart.querySelectorAll(".is-step").forEach((step, index) =>
    step.animate(
      [
        { transform: "scaleY(0)" },
        { transform: "scaleY(2.6)", offset: 0.45 },
        { transform: "none" },
      ],
      {
        duration: 850,
        delay: 2420 + (MONTHS.length - 1 - index) * 70,
        easing: "ease-out",
        fill: "backwards",
      }
    )
  );
  const appear = [{ opacity: 0 }, { opacity: 1 }];
  move("small", appear, { duration: 600, delay: 3500 });
  move("trace", appear, { duration: 700, delay: 3700 });
  move("instead", appear, { duration: 700, delay: 3700 });
}

export function LandingYearlyBill() {
  const chart = usePlayOnView<HTMLDivElement>(spreadBill, { visible: 0.75, replay: true });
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
          data-testid="yearly-bill"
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
