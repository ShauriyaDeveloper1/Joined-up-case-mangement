import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import portrait from "../../assets/hero/portrait.webp";
import tileWalkway from "../../assets/hero/tile-walkway.webp";
import tileStudy from "../../assets/hero/tile-study.webp";
import tileDetail from "../../assets/hero/tile-detail.webp";
import avatarOne from "../../assets/hero/avatar-1.jpg";
import avatarTwo from "../../assets/hero/avatar-2.jpg";
import avatarThree from "../../assets/hero/avatar-3.jpg";
import "./orbit-cards-hero.css";

type PanelContent =
  | { title: string; detail: string; tone: string }
  | { image: string };
type Panel = readonly [angle: number, arc: number, y: number, height: number, content?: PanelContent];

const PANELS: Panel[] = [
  [-18, 34, -34, 84, { title: "Your story", detail: "Share it once", tone: "lime" }],
  [-5, 29, 102, 75, { title: "Consent", detail: "You choose who sees it", tone: "lilac" }],
  [47, 39, 44, 74, { title: "serviceNow", detail: "Warm handoffs", tone: "peach" }],
  [-42, 30, 86, 90, { image: tileWalkway }],
  [44, 29, 156, 76, { image: tileStudy }],
  [-104, 24, -30, 92, { title: "Check-ins", detail: "Stay in touch", tone: "blue" }],
  [113, 21, -22, 90],
  [-105, 21, 91, 73, { image: tileDetail }],
  [-127, 16, 73, 78],
  [116, 25, 120, 70, { title: "Progress", detail: "See what happens next", tone: "lilac" }],
  [150, 22, -30, 92, { title: "Your team", detail: "Support in one place", tone: "mint" }],
  [178, 26, 70, 84, { image: tileWalkway }],
  [-150, 22, -25, 100],
  [-175, 18, 150, 50],
];

const AVATARS = [avatarOne, avatarTwo, avatarThree];
const STEPS = [
  ["Share your story", "Tell your university support team what’s going on in the way that works for you."],
  ["Choose who sees it", "Review your story summary and decide what to share with each department."],
  ["Stay in the loop", "Follow your handoffs, appointments, and check-ins in one place."],
];

const STAGE_WIDTH = 1440;
const RADIUS = 339;
const RADIANS = Math.PI / 180;

// Narrow strips follow the curve of the ring and display successive parts of the same card.
const CURVED_PANELS = PANELS.map(([angle, arc, y, height, content]) => {
  const count = Math.ceil(arc / 3.4);
  const step = arc / count;
  const width = RADIUS * arc * RADIANS;
  const slice = width / count;
  const chord = 2 * RADIUS * Math.sin(step * RADIANS / 2) + 1.2;
  const depth = RADIUS * Math.cos(step * RADIANS / 2);
  const strips = Array.from({ length: count }, (_, index) => {
    const rotation = angle - arc / 2 + step * (index + 0.5);
    return { offset: -(index * slice) - (chord - slice) / 2, transform: `rotateY(${rotation}deg) translateZ(${depth}px)` };
  });
  return { angle, y, height, content, width, chord, strips };
});

function Arrow({ diagonal = false }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={diagonal ? "M4 12l8-8M5 4h7v7" : "M2.5 8h10m-4-4 4 4-4 4"} />
    </svg>
  );
}

function OrbitScene() {
  const frame = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;

    const fit = () => {
      const scale = Math.max(element.clientWidth, 665) / STAGE_WIDTH;
      element.style.setProperty("--orbit-scale", String(scale));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="orbit-visual" ref={frame} aria-hidden="true">
      <div className="orbit-scene">
        <div className="orbit-world">
          <img className="orbit-portrait" src={portrait} alt="" width="1440" height="1074" />
          <div className="orbit-axis">
            <div className="orbit-track" />
            <div className="orbit-spin">
              {CURVED_PANELS.map(({ angle, y, height, content, width, chord, strips }) => {
                const image = content && "image" in content ? content.image : undefined;
                const card = content && "title" in content ? content : undefined;
                return (
                  <div className="orbit-panel" key={angle}>
                    {strips.map(({ offset, transform }) => (
                      <div className="orbit-strip" key={transform} style={{ width: chord, height, left: -chord / 2, top: y - height / 2, transform }}>
                        <div className="orbit-strip-back" />
                        <div className="orbit-strip-front">
                          <div className="orbit-panel-face" style={{ left: offset, width, backgroundImage: image ? `url(${image})` : undefined }}>
                            {card && (
                              <>
                                <span className={`orbit-panel-icon orbit-tone-${card.tone}`}>
                                  <svg viewBox="0 0 12 12" fill="currentColor">
                                    <path d="M6 1.3C3.2 1.3 1.2 3.1 1.2 5.4c0 1.2.6 2.3 1.6 3l-.4 2 2.1-1.1c.5.1 1 .2 1.5.2 2.8 0 4.8-1.8 4.8-4.1S8.8 1.3 6 1.3z" />
                                  </svg>
                                </span>
                                <span className="orbit-panel-copy"><b>{card.title}</b><small>{card.detail}</small></span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OrbitHero({ signedIn }: { signedIn: boolean }) {
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const hero = useRef<HTMLElement>(null);
  const entryPath = signedIn ? "/dashboard" : "/login";
  const entryLabel = signedIn ? "Open dashboard" : "Sign in";

  useEffect(() => {
    const element = hero.current;
    if (!element) return;

    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="onestory-light orbit-page" id="top">
      <header className="orbit-header">
        <a className="orbit-wordmark" href="#top">OneStory<span aria-hidden="true">°</span></a>
        <nav className="orbit-nav" aria-label="Main navigation">
          <a className="orbit-nav-home" href="#top">Overview</a>
          <a href="#how-it-works">How it works</a>
          {!signedIn && <Link to="/register">Create account</Link>}
        </nav>
        <Link className="orbit-button orbit-button-dark orbit-header-entry" to={entryPath}>{entryLabel}<Arrow diagonal /></Link>
      </header>

      <main>
        <section className="orbit-hero" aria-labelledby="orbit-title" ref={hero} data-motion={!paused && visible}>
          <div className="orbit-intro">
            <h1 id="orbit-title">
              <span>One story.</span>{" "}<span>Connected care.</span>{" "}
              <em>No student left unheard.</em>
            </h1>
            <p>Share what you’re going through, choose who can see it, and get support from the right people at your university.</p>
            <div className="orbit-actions">
              <Link className="orbit-button orbit-button-dark" to={entryPath}>{entryLabel}<Arrow /></Link>
              <a className="orbit-button orbit-button-light" href="#how-it-works">How it works</a>
            </div>
          </div>

          <svg className="orbit-connectors" viewBox="0 0 1440 560" preserveAspectRatio="none" aria-hidden="true">
            <path d="M208 273C218 386 281 427 436 447M1236 359C1224 427 1183 459 1000 488" />
          </svg>

          <div className="orbit-artwork">
            <OrbitScene />
            <button className="orbit-motion-toggle" type="button" aria-label={paused ? "Play animation" : "Pause animation"} onClick={() => setPaused((value) => !value)}>
              <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d={paused ? "M5 3.5v9l7-4.5z" : "M5 3.5h2v9H5zm4 0h2v9H9z"} />
              </svg>
            </button>
          </div>

          <div className="orbit-callouts">
            <div className="orbit-callout orbit-callout-story">
              <div className="orbit-callout-inner">
                <span className="orbit-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>
                <h2>Share your story.</h2>
                <p>Write it down or record it when you’re ready.</p>
              </div>
            </div>
            <div className="orbit-callout orbit-callout-team">
              <div className="orbit-callout-inner">
                <span className="orbit-avatars" aria-hidden="true">
                  {AVATARS.map((avatar) => <img key={avatar} src={avatar} alt="" width="32" height="32" />)}
                </span>
                <h2>A team around you.</h2>
                <p>Connect with the people who can help.</p>
              </div>
            </div>
          </div>

        </section>

        <section className="orbit-how" id="how-it-works" aria-labelledby="orbit-how-title">
          <h2 id="orbit-how-title">How OneStory works</h2>
          <ol>
            {STEPS.map(([title, detail]) => (
              <li key={title}><h3>{title}</h3><p>{detail}</p></li>
            ))}
          </ol>
          {!signedIn && <Link className="orbit-button orbit-button-light" to="/register">Create an account<Arrow /></Link>}
        </section>
      </main>
    </div>
  );
}
