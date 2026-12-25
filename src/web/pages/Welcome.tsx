import { Die, Picto } from "../stamp";
import { ImportProgress, OwnChats, PrivacyLine, useImport } from "./Import";

/** Four real asks from the example chats (Kettle & Crumb), oldest first: the same job, typed out again each time. */
const SAME_ASK = [
  { when: "26 Jul", text: "Can you calc ROAS and cost per acquisition? Ad spend: 330. Revenue: 906. New customers: 21. Margin: 60%." },
  { when: "14 Sep", text: "Can you calc ROAS and cost per acquisition? Ad spend: 1415. Revenue: 5278. New customers: 60. Margin: 64%." },
  { when: "28 Oct", text: "Can you calc ROAS and cost per acquisition? Ad spend: 919. Revenue: 2415. New customers: 66. Margin: 60%." },
  { when: "19 Dec", text: "Can you calc ROAS and cost per acquisition? Ad spend: 1558. Revenue: 2920. New customers: 59. Margin: 58%." },
];

/**
 * First visit. Says what Rote is and shows it in one picture before asking for anything:
 * the same question typed four times, and the one stamp that replaces it. Then two ways in.
 */
export function WelcomePage() {
  const imp = useImport();
  if (imp.busy) return <ImportProgress imp={imp} />;
  return (
    <div className="welcome">
      <header className="welcome-head">
        <h1>Stop asking AI the same thing every week</h1>
        <p className="lede">
          Rote reads your past AI chats, finds the jobs you keep repeating, and cuts each one into a small tool: like a rubber stamp, it makes the same right mark every time, instantly, without AI.
        </p>
      </header>

      <figure className="specimen" aria-labelledby="specimen-cap">
        <ol className="asks">
          {SAME_ASK.map((a, i) => (
            <li key={a.when} style={{ ["--i" as string]: i }}>
              <span className="ask-when">{a.when}</span>
              <span className="ask-text">“{a.text}”</span>
            </li>
          ))}
        </ol>
        <div className="becomes" aria-hidden="true"><Picto kind="stamp" px={2} /></div>
        <div className="cut">
          <Die kind="bars" size="l" />
          <div>
            <b>Ad performance calculator</b>
            <span>Four numbers in, ROAS and cost per customer out. The same answer every time.</span>
          </div>
        </div>
        <figcaption id="specimen-cap">From the example chats: the same question, typed four times in five months.</figcaption>
      </figure>

      <ol className="how" aria-label="How it works">
        <li><b>Bring your chats.</b> Rote counts the jobs you repeat.</li>
        <li><b>Check the rules it found.</b> They come from your own words. Nothing is used until you keep it.</li>
        <li><b>Use your tools.</b> Fill in the values, get the answer.</li>
      </ol>

      <div className="welcome-choices">
        <section className="choice" aria-labelledby="own">
          <h2 id="own">Use your own chats</h2>
          <OwnChats imp={imp} />
          <PrivacyLine imp={imp} />
        </section>
        <section className="choice quiet" aria-labelledby="try">
          <h2 id="try">Just looking?</h2>
          <p>Try Rote on 312 made-up chats from <b>Kettle &amp; Crumb</b>, a small shop selling sourdough kits. A few of its AI answers are wrong, so you can watch Rote catch them.</p>
          <button className="btn" onClick={imp.sample}>Try with example chats</button>
        </section>
      </div>
    </div>
  );
}
