import { faqItems } from "../faq.ts";
import type { View } from "../model.ts";

/** "Časté otázky", answered from the day's data (search-visibility spec). */
export function Faq({ view }: { view: View }) {
  return (
    <section class="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">Časté otázky</h2>
      <dl>
        {faqItems(view).map((item) => (
          <div key={item.question}>
            <dt>{item.question}</dt>
            <dd>{item.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
