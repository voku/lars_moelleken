import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { useLanguage } from './LanguageContext';
import { REFACTOR_STEPS, PhpStanError } from './refactorSteps';
import './RefactorSlider.css';

const LAST_STEP = REFACTOR_STEPS.length - 1;
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

const PHP_TOKENS = new RegExp(
  [
    /(?<string>'[^']*'|"[^"]*")/,
    /(?<variable>\$\w+)/,
    /(?<keyword><\?php|\b(?:function|return|global|or|die|declare|final|readonly|class|public|private|null)\b)/,
    /(?<type>\??\b(?:PDO|UserRepository|User|int|array)\b)/,
    /(?<arrow>->)/,
    /(?<call>\b\w+(?=\())/,
  ].map((token) => token.source).join('|'),
  'g',
);

const highlight = (code: string): React.ReactNode[] => {
  const nodes: React.ReactNode[] = [];
  let end = 0;

  for (const match of code.matchAll(PHP_TOKENS)) {
    const [text] = match;
    const [kind] = Object.entries(match.groups ?? {}).find(([, value]) => value !== undefined) ?? [''];
    nodes.push(code.slice(end, match.index));
    if (kind === 'arrow') {
      // On narrow screens, break before the arrow and never inside it.
      nodes.push(<wbr key={`break-${match.index}`} />);
    }
    nodes.push(
      <span key={match.index} className={`refactor-${kind}`}>
        {/* A variable inside a double-quoted SQL string is the injection. */}
        {text.startsWith('"')
          ? text.split(/(\$\w+)/).map((part, i) =>
              part.startsWith('$') ? <mark key={i} className="refactor-injection">{part}</mark> : part)
          : text}
      </span>,
    );
    end = match.index + text.length;
  }

  nodes.push(code.slice(end));
  return nodes;
};

const errorId = ({ line, message }: PhpStanError) => `${line}:${message}`;

// Every error of every step, so rows can collapse when a step fixes them.
const ALL_ERRORS = [
  ...new Map(REFACTOR_STEPS.flatMap((step) => step.errors).map((error) => [errorId(error), error])).values(),
];

const errorCount = (count: number) => `${count} error${count === 1 ? '' : 's'}`;

const phpStanResult = (count: number) => (count === 0 ? '[OK] No errors' : `[ERROR] Found ${errorCount(count)}`);

interface EditorProps {
  step: number;
  codeRef?: React.Ref<HTMLElement>;
  ghostsRef?: React.Ref<HTMLDivElement>;
}

/** The code window. Its look follows the era of the code: `data-era` selects the theme. */
const Editor: React.FC<EditorProps> = ({ step, codeRef, ghostsRef }) => {
  const { file, lines, errors } = REFACTOR_STEPS[step];
  const openErrors = new Set(errors.map(errorId));
  const errorLines = new Set(errors.map((error) => error.line));

  return (
    <div className="refactor-editor" data-era={step}>
      <div className="refactor-titlebar">
        <span>{file}</span>
        {/* The full result can be below the fold on small screens, so the count is repeated up here. */}
        <span className={`refactor-count ${errors.length === 0 ? 'is-ok' : 'is-error'}`} aria-hidden={true}>
          {errors.length === 0 ? 'OK' : errorCount(errors.length)}
        </span>
        <span className="refactor-controls" aria-hidden={true}><i /><i /><i /></span>
      </div>

      <div className="refactor-body">
        <pre translate="no">
          <code ref={codeRef}>
            {lines.map(({ key, code }, index) => {
              const text = code.trimStart();
              const indent = code.length - text.length;
              return (
                <span
                  key={key}
                  data-line={key}
                  className={`refactor-line${errorLines.has(index + 1) ? ' has-error' : ''}`}
                  style={{ '--indent': indent / 4 } as React.CSSProperties}
                >
                  {indent > 0 && <span className="refactor-indent">{code.slice(0, indent)}</span>}
                  {text ? highlight(text) : <br />}
                </span>
              );
            })}
          </code>
        </pre>
        <div ref={ghostsRef} className="refactor-ghosts" aria-hidden={true} />
      </div>

      <div className="refactor-phpstan" lang="en" translate="no">
        <p>$ vendor/bin/phpstan analyse --level=max</p>
        <ul>
          {ALL_ERRORS.map((error) => {
            const id = errorId(error);
            return (
              <li key={id} className={openErrors.has(id) ? 'is-open' : ''} aria-hidden={!openErrors.has(id)}>
                <div>
                  <span>{error.line}</span>
                  <span>{error.message}</span>
                </div>
              </li>
            );
          })}
        </ul>
        <p className={`refactor-result ${errors.length === 0 ? 'is-ok' : 'is-error'}`}>
          {phpStanResult(errors.length)}
        </p>
      </div>
    </div>
  );
};

interface Snapshot {
  tops: Map<string, number>;
  texts: Map<string, string | null>;
  clones: Map<string, HTMLElement>;
}

const linesOf = (code: HTMLElement) => Array.from(code.querySelectorAll<HTMLElement>('[data-line]'));

const takeSnapshot = (code: HTMLElement): Snapshot => {
  const origin = code.getBoundingClientRect().top;
  const snapshot: Snapshot = { tops: new Map(), texts: new Map(), clones: new Map() };

  for (const element of linesOf(code)) {
    const key = element.dataset.line!;
    snapshot.tops.set(key, element.getBoundingClientRect().top - origin);
    snapshot.texts.set(key, element.textContent);
    snapshot.clones.set(key, element.cloneNode(true) as HTMLElement);
  }

  return snapshot;
};

/** Plays the step change like a diff: removed lines fade out, kept lines move, new and edited lines light up. */
const playDiff = (code: HTMLElement, ghosts: HTMLElement, before: Snapshot) => {
  const lines = linesOf(code);
  lines.forEach((element) => element.getAnimations().forEach((animation) => animation.cancel()));

  const origin = code.getBoundingClientRect().top;
  const colors = getComputedStyle(code);
  const added = colors.getPropertyValue('--added').trim();
  const removed = colors.getPropertyValue('--removed').trim();
  const kept = new Set<string>();
  const tops = lines.map((element) => element.getBoundingClientRect().top - origin);

  lines.forEach((element, index) => {
    const key = element.dataset.line!;
    const previousTop = before.tops.get(key);
    kept.add(key);

    if (previousTop === undefined) {
      element.animate(
        [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
        { duration: 360, delay: 100 + index * 16, easing: EASE_OUT, fill: 'backwards' },
      );
    } else if (previousTop !== tops[index]) {
      element.animate(
        [{ transform: `translateY(${previousTop - tops[index]}px)` }, { transform: 'none' }],
        { duration: 460, easing: EASE_OUT },
      );
    }

    if (element.textContent && before.texts.get(key) !== element.textContent) {
      element.animate(
        [{ backgroundColor: added }, { backgroundColor: added, offset: 0.5 }, { backgroundColor: 'transparent' }],
        { duration: 1600, easing: 'ease-out' },
      );
    }
  });

  ghosts.replaceChildren();
  before.clones.forEach((ghost, key) => {
    if (kept.has(key)) {
      return;
    }
    ghost.style.top = `${before.tops.get(key)}px`;
    ghosts.append(ghost);
    ghost.animate(
      [{ opacity: 1, backgroundColor: removed }, { opacity: 0, backgroundColor: removed }],
      { duration: 340, easing: 'ease-in', fill: 'forwards' },
    ).onfinish = () => ghost.remove();
  });
};

const RefactorSlider: React.FC = () => {
  const { t } = useLanguage();
  const [step, setStep] = useState(0);
  const titleId = useId();
  const codeRef = useRef<HTMLElement>(null);
  const ghostsRef = useRef<HTMLDivElement>(null);
  const beforeRef = useRef<Snapshot | null>(null);
  const pressedStepRef = useRef(0);

  const goTo = (next: number) => {
    if (next === step) {
      return;
    }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (codeRef.current && !reducedMotion) {
      beforeRef.current = takeSnapshot(codeRef.current);
    }
    setStep(next);
  };

  useLayoutEffect(() => {
    const before = beforeRef.current;
    beforeRef.current = null;
    if (before && codeRef.current && ghostsRef.current) {
      playDiff(codeRef.current, ghostsRef.current, before);
    }
  }, [step]);

  const { php, year } = REFACTOR_STEPS[step];
  const isDone = step === LAST_STEP;

  return (
    <figure className="refactor print:hidden" aria-labelledby={titleId}>
      <figcaption id={titleId} className="text-xl font-extrabold text-slate-900 tracking-tight text-balance">
        {t.refactor.title}
      </figcaption>

      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start gap-3 sm:gap-5 mt-4">
        <div className="refactor-slider" style={{ '--progress': step / LAST_STEP } as React.CSSProperties}>
          <input
            type="range"
            min={0}
            max={LAST_STEP}
            step={1}
            value={step}
            onChange={(event) => goTo(Number(event.target.value))}
            // A finger that lands here to scroll the page moves the slider first; undo that once scrolling takes over.
            onPointerDown={() => { pressedStepRef.current = step; }}
            onPointerCancel={() => goTo(pressedStepRef.current)}
            aria-label={t.refactor.sliderLabel}
            aria-valuetext={`PHP ${php}, ${year}`}
          />
          <div className="refactor-track" aria-hidden={true}>
            <div className="refactor-thumb" />
          </div>
          <ol className="refactor-ticks" aria-hidden={true}>
            {REFACTOR_STEPS.map((tick, index) => (
              <li key={tick.php} className={index === step ? 'is-active' : ''}>
                <b>PHP {tick.php}</b>
                {tick.year}
              </li>
            ))}
          </ol>
        </div>

        <button
          type="button"
          onClick={() => goTo(isDone ? 0 : step + 1)}
          className="refactor-button inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-sunset-dark text-sm font-extrabold border border-white shadow-sm transition-all hover:shadow-lg hover:border-sunset/30 active:scale-95 focus-visible:ring-2 focus-visible:ring-sunset"
        >
          {isDone ? t.refactor.restart : t.refactor.next}
          {isDone
            ? <RotateCcw className="w-4 h-4" aria-hidden={true} />
            : <ArrowRight className="w-4 h-4" aria-hidden={true} />}
        </button>
      </div>

      {/* The invisible copies reserve the height of the tallest step, so nothing below jumps. */}
      <div className="refactor-stack mt-3 text-slate-700 font-medium">
        {t.refactor.steps.map((text) => (
          <p key={text} className="invisible" aria-hidden={true}>{text}</p>
        ))}
        <p aria-live="polite">{t.refactor.steps[step]}</p>
      </div>

      <div className="refactor-stack mt-4">
        {REFACTOR_STEPS.map((_, index) => (
          <div key={index} className="invisible" aria-hidden={true}><Editor step={index} /></div>
        ))}
        <div className="refactor-live"><Editor step={step} codeRef={codeRef} ghostsRef={ghostsRef} /></div>
      </div>
    </figure>
  );
};

export default RefactorSlider;
