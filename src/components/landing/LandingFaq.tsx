import { LANDING_FAQ_ITEMS } from "@/lib/seo";
import { BODY, HEADING, SECTION } from "./styles";

/** Native disclosure: it opens without JavaScript, and engines read the closed answers too. */
export function LandingFaq() {
  return (
    <section id="faq" className={`${SECTION} space-y-5`}>
      <h2 className={HEADING}>Questions fréquentes</h2>
      <div>
        {LANDING_FAQ_ITEMS.map((item, index) => (
          <details
            key={item.q}
            open={index === 0}
            data-reveal=""
            className="border-b border-white/10"
          >
            <summary className="cursor-pointer py-[18px] text-[17px] font-semibold leading-snug text-white marker:text-teal-300">
              {item.q}
            </summary>
            <p className={`${BODY} max-w-[68ch] pb-5 text-[16px]`}>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
