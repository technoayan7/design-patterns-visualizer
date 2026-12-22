import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, GraduationCap, Hammer, X } from "lucide-react";
import { FlowStage } from "./components/flow/FlowStage";
import { Inspector } from "./components/inspector/Inspector";
import { PatternDrawer } from "./components/layout/PatternDrawer";
import { TopBar } from "./components/layout/TopBar";
import { useAudioPulse } from "./hooks/useAudioPulse";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useMediaQuery } from "./hooks/useMediaQuery";
import { usePlayback, type Playback } from "./hooks/usePlayback";
import { useRecorder } from "./hooks/useRecorder";
import { useSnippets } from "./hooks/useSnippets";
import { buildShareUrl, readUrlState, useSyncUrl } from "./hooks/useUrlState";
import { ANTI_COLOR, CATEGORY_META, SPRING, TRACK_META, ink, withAlpha } from "./lib/theme";
import { SITE_NAME } from "./lib/site";
import { useThemeMode } from "./lib/themeMode";
import { PATTERNS, buildSteps, getPattern } from "./patterns";
import { couplingStats, packetReceiver, type CouplingStats } from "./patterns/metrics";
import { buildRefactor } from "./patterns/refactor";
import type { Lang, PatternConfig, PatternId, SimStep } from "./patterns/types";

type ConfigMap = Record<PatternId, PatternConfig>;

function defaultConfigs(): ConfigMap {
  return Object.fromEntries(PATTERNS.map((p) => [p.id, { ...p.defaultConfig }])) as ConfigMap;
}

interface QuizState {
  correct: number;
  asked: number;
  /** Feedback for the answer just given, shown briefly before advancing. */
  feedback: { ok: boolean; answer: string } | null;
}

const QUIZ_START: QuizState = { correct: 0, asked: 0, feedback: null };

function CouplingBadge({ stats, accent, label }: { stats: CouplingStats; accent: string; label: string }) {
  return (
    <div
      className="glass pointer-events-auto flex items-center gap-3 rounded-xl px-3 py-1.5 text-[12.5px]"
      title={`How tightly the classes are tied together. ${stats.hub} talks to the most others: ${stats.maxFanOut}. Hard-coded links: ${stats.hardWired}.`}
    >
      <span className="whitespace-nowrap font-semibold text-zinc-100">{label}</span>
      <span className="text-zinc-400">tangled</span>
      <span className="relative h-1.5 w-16 overflow-hidden rounded-full bg-zinc-800" aria-hidden>
        <motion.span
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ background: accent }}
          initial={false}
          animate={{ width: `${Math.max(4, stats.score)}%` }}
          transition={SPRING}
        />
      </span>
      <span className="font-mono tabular-nums text-zinc-200">{stats.score}</span>
      <span className="whitespace-nowrap text-zinc-400 max-2xl:hidden">
        {stats.hardWired} hard-coded link{stats.hardWired === 1 ? "" : "s"}
      </span>
    </div>
  );
}

export default function App() {
  const [initial] = useState(readUrlState);
  const [patternId, setPatternId] = useState<PatternId>(initial.pattern ?? "observer");
  const [configs, setConfigs] = useState<ConfigMap>(() => {
    const base = defaultConfigs();
    if (initial.pattern && initial.config) base[initial.pattern] = { ...base[initial.pattern], ...initial.config };
    return base;
  });
  const [anti, setAnti] = useState(initial.anti ?? false);
  const [lang, setLang] = useState<Lang>(initial.lang ?? "java");
  const [audio, setAudio] = useState(false);
  const [theme, setTheme] = useThemeMode();
  const compact = useMediaQuery("(max-width: 1023px)");
  const phone = useMediaQuery("(max-width: 639px)");
  const direction = phone ? "TB" : "LR";
  // On laptops the diagram needs the room more than the menu does.
  const [drawerOpen, setDrawerOpen] = useState(() => window.innerWidth >= 1560);
  const [follow, setFollow] = useState(true);
  // Small screens use a separate, closed-by-default overlay sheet.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [split, setSplit] = useState(false);
  const [quiz, setQuiz] = useState(false);
  const [quizState, setQuizState] = useState<QuizState>(QUIZ_START);
  const [refactor, setRefactor] = useState(initial.refactor ?? false);

  const pattern = getPattern(patternId);
  const config = configs[patternId];
  const mainSteps = useMemo(() => buildSteps(pattern, config, false, direction), [pattern, config, direction]);
  const antiSteps = useMemo(() => buildSteps(pattern, config, true, direction), [pattern, config, direction]);
  const mainPlayback = usePlayback(mainSteps, { index: anti ? 0 : initial.step, speed: initial.speed });
  const antiPlayback = usePlayback(antiSteps, { index: anti ? initial.step : 0, speed: initial.speed });
  // The walkthrough is authored against the default trigger config, so it ignores the chips.
  const refactorSteps = useMemo(() => buildRefactor(pattern, undefined, undefined, direction), [pattern, direction]);
  const canRefactor = refactorSteps.length > 0;
  const refactorOn = refactor && canRefactor;
  const refactorPlayback = usePlayback(refactorSteps, { index: initial.refactor ? initial.step : 0, speed: initial.speed });
  const splitView = split && !compact && !refactorOn;
  const refactorPattern = useMemo(() => ({ ...pattern, controls: [] }), [pattern]);
  const snippets = useSnippets(pattern);

  // The "focused" run drives the inspector, keyboard, audio and URL. In split view the
  // anti toggle picks which half that is.
  const steps = refactorOn ? refactorSteps : anti ? antiSteps : mainSteps;
  const playback = refactorOn ? refactorPlayback : anti ? antiPlayback : mainPlayback;
  const step = steps[playback.index];
  const accent = anti && !refactorOn ? ANTI_COLOR : CATEGORY_META[pattern.category].color;
  const patternAccent = CATEGORY_META[pattern.category].color;
  const track = CATEGORY_META[pattern.category].track;

  useEffect(() => {
    document.title = `${pattern.name} · ${SITE_NAME}`;
  }, [pattern.name]);

  const { reset: resetMain, pause: pauseMain } = mainPlayback;
  const { reset: resetAnti, pause: pauseAnti } = antiPlayback;
  const { reset: resetRefactor } = refactorPlayback;
  const resetAll = useCallback(() => {
    resetMain();
    resetAnti();
    resetRefactor();
    setQuizState(QUIZ_START);
  }, [resetMain, resetAnti, resetRefactor]);

  /* ── audio pulse on every step transition ─────────────────────────── */
  const { play, ensure } = useAudioPulse(audio);
  const lastStep = useRef<string | null>(null);
  const stepSignature = `${patternId}:${anti}:${refactorOn}:${playback.index}:${step.title}`;
  useEffect(() => {
    if (lastStep.current !== null && lastStep.current !== stepSignature) {
      play(step.packet?.tone ?? "neutral");
    }
    lastStep.current = stepSignature;
  }, [stepSignature, step.packet, play]);

  const toggleAudio = (next: boolean) => {
    setAudio(next);
    if (next) {
      ensure();
      play("success", true);
    }
  };

  /* ── navigation ───────────────────────────────────────────────────── */
  const selectPattern = useCallback(
    (id: PatternId) => {
      setPatternId(id);
      resetAll();
    },
    [resetAll],
  );

  const shiftPattern = (delta: number) => {
    const i = PATTERNS.findIndex((p) => p.id === patternId);
    selectPattern(PATTERNS[(i + delta + PATTERNS.length) % PATTERNS.length].id);
  };

  const setAntiMode = (next: boolean) => {
    setAnti(next);
    setRefactor(false);
    // Side by side, the toggle only moves focus; both runs keep their position.
    if (!splitView) {
      mainPlayback.reset();
      antiPlayback.reset();
    }
    setQuizState(QUIZ_START);
  };

  const updateConfig = (next: PatternConfig) => {
    mainPlayback.pause();
    antiPlayback.pause();
    setConfigs((prev) => ({ ...prev, [patternId]: next }));
  };

  /* ── click a code line → jump to the step that executes it ────────── */
  const seekTag = (tag: string) => {
    const n = steps.length;
    for (let k = 1; k <= n; k++) {
      const i = (playback.index + k) % n;
      if (steps[i].codeTag === tag) {
        playback.pause();
        playback.seek(i);
        return;
      }
    }
  };

  /* ── quiz: predict which node receives the next call ──────────────── */
  const nextStep: SimStep | undefined = steps[playback.index + 1];
  const expected = quiz && nextStep ? packetReceiver(nextStep) : null;
  const titleOf = (s: SimStep, id: string) => s.nodes.find((n) => n.id === id)?.data.title ?? id;

  const answer = (nodeId: string) => {
    if (!expected || !nextStep || quizState.feedback) return;
    const ok = nodeId === expected;
    setQuizState((q) => ({ correct: q.correct + (ok ? 1 : 0), asked: q.asked + 1, feedback: { ok, answer: titleOf(nextStep, expected) } }));
  };

  // Show the result for a moment, then move on. Leaving the lesson or the quiz clears the feedback, which stops the timer.
  const { feedback } = quizState;
  const { next: goNext } = playback;
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => {
      setQuizState((q) => ({ ...q, feedback: null }));
      goNext();
    }, feedback.ok ? 700 : 1600);
    return () => window.clearTimeout(timer);
  }, [feedback, goNext]);

  // In quiz mode "next" on a step with a packet waits for the user's guess instead of auto-advancing.
  const gate = (pb: Playback, isFocused: boolean): Playback => {
    if (!quiz || !isFocused) return pb;
    const guarded = () => {
      if (!expected) pb.next();
    };
    return { ...pb, playing: false, next: guarded, toggle: guarded };
  };

  useEffect(() => {
    if (quiz) {
      pauseMain();
      pauseAnti();
    }
  }, [quiz, pauseMain, pauseAnti]);

  const toggleRefactor = (next = !refactorOn) => {
    setRefactor(next);
    if (next) setAnti(false);
    refactorPlayback.reset();
    setQuizState(QUIZ_START);
  };

  const toggleQuiz = () => {
    setQuiz((q) => !q);
    setQuizState(QUIZ_START);
  };

  const focused = gate(playback, true);

  useKeyboardShortcuts({
    onPrevPattern: () => shiftPattern(-1),
    onNextPattern: () => shiftPattern(1),
    onTogglePlay: focused.toggle,
    onStepBack: focused.prev,
    onStepForward: focused.next,
    onReset: resetAll,
    onToggleAnti: () => setAntiMode(!anti),
    onToggleTheme: () => setTheme(theme === "dark" ? "light" : "dark"),
    onToggleSplit: () => !compact && setSplit((s) => !s),
    onToggleQuiz: toggleQuiz,
    onToggleRefactor: () => canRefactor && toggleRefactor(),
  });

  /* ── shareable state ──────────────────────────────────────────────── */
  const urlState = { pattern: patternId, step: playback.index, anti, refactor: refactorOn, speed: playback.speed, lang, config };
  useSyncUrl(urlState);

  const share = async (): Promise<boolean> => {
    const url = buildShareUrl(urlState);
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      window.prompt("Copy this link to share the exact simulation state:", url);
      return false;
    }
  };

  /* ── record the run as a video ────────────────────────────────────── */
  const recorder = useRecorder(() => `${patternId}${refactorOn ? "-refactor" : anti ? "-anti" : ""}-${lang}`);
  const recordingRun = useRef(false);
  const onRecord = async () => {
    if (recorder.state === "recording") {
      recorder.stop();
      return;
    }
    if (!(await recorder.start())) return;
    recordingRun.current = true;
    setQuiz(false);
    playback.reset();
    // Give the share prompt time to disappear before the first frame of the run.
    window.setTimeout(() => playback.toggle(), 900);
  };
  useEffect(() => {
    if (!recordingRun.current || recorder.state !== "recording") return;
    if (playback.atEnd && !playback.playing) {
      recordingRun.current = false;
      const t = window.setTimeout(recorder.stop, 1500);
      return () => window.clearTimeout(t);
    }
  }, [playback.atEnd, playback.playing, recorder]);

  /* ── coupling score for the split view ───────────────────────────── */
  const mainStats = useMemo(() => couplingStats(mainSteps), [mainSteps]);
  const antiStats = useMemo(() => couplingStats(antiSteps), [antiSteps]);

  const quizOverlay = quiz ? (
    <output className="glass pointer-events-auto block w-72 rounded-xl px-3 py-2.5 text-[13.5px]" aria-live="polite">
      <div className="mb-1 flex items-center justify-between">
        <span className="flex items-center gap-1.5 font-semibold text-zinc-100">
          <GraduationCap size={14} color={ink(accent)} /> Quiz
        </span>
        <span className="font-mono tabular-nums text-zinc-400">
          {quizState.correct}/{quizState.asked}
        </span>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {quizState.feedback ? (
          <motion.p
            key="fb"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-1.5"
            style={{ color: ink(quizState.feedback.ok ? "#10b981" : ANTI_COLOR) }}
          >
            {quizState.feedback.ok ? <Check size={14} /> : <X size={14} />}
            {quizState.feedback.ok ? "Correct!" : `It was ${quizState.feedback.answer}`}
          </motion.p>
        ) : expected ? (
          <motion.p key="q" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-zinc-400">
            Which box gets the <span className="text-zinc-100">next call</span>? Click it, or press Tab and then Enter.
          </motion.p>
        ) : (
          <motion.p key="n" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-zinc-500">
            {nextStep ? "Nothing is sent on this step. Go to the next one." : "That was the last step. Start again to retry."}
          </motion.p>
        )}
      </AnimatePresence>
    </output>
  ) : undefined;

  const stageFor = (isAnti: boolean) => {
    const isFocused = isAnti === anti;
    const pb = isAnti ? antiPlayback : mainPlayback;
    return (
      <FlowStage
        key={`${patternId}:${isAnti}:${splitView}`}
        pattern={pattern}
        steps={isAnti ? antiSteps : mainSteps}
        playback={gate(pb, isFocused)}
        accent={isAnti ? ANTI_COLOR : patternAccent}
        anti={isAnti}
        config={config}
        onConfigChange={updateConfig}
        theme={theme}
        compact={compact || splitView}
        onNodeClick={quiz && isFocused && expected ? answer : undefined}
        overlay={isFocused ? quizOverlay : undefined}
        follow={follow && !quiz}
        onFollowChange={quiz ? undefined : setFollow}
        caption={
          !splitView ? undefined : track === "lld" ? (
            <CouplingBadge stats={isAnti ? antiStats : mainStats} accent={isAnti ? ANTI_COLOR : patternAccent} label={isAnti ? "Without pattern" : "With pattern"} />
          ) : (
            // Coupling scores describe class graphs; for system design just name the two setups.
            <div className="glass pointer-events-auto rounded-xl px-3 py-1.5 text-[12.5px] font-semibold text-zinc-100">
              {isAnti ? `Without it · ${pattern.anti.title}` : pattern.category === "caseStudies" ? "The full design" : `With ${pattern.name}`}
            </div>
          )
        }
      />
    );
  };

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[var(--canvas)] text-zinc-200">
      <TopBar
        pattern={pattern}
        anti={anti}
        onAntiChange={setAntiMode}
        audio={audio}
        onAudioChange={toggleAudio}
        onShare={share}
        theme={theme}
        onThemeChange={setTheme}
        split={splitView}
        onSplitChange={setSplit}
        quiz={quiz}
        onQuizChange={toggleQuiz}
        recorder={recorder.state}
        onRecord={onRecord}
        compact={compact}
        onMenu={() => setSheetOpen(true)}
        refactor={refactorOn}
        onRefactorChange={toggleRefactor}
        canRefactor={canRefactor}
      />
      {/* Screen readers hear each step as it happens. */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {`Step ${playback.index + 1} of ${steps.length}${anti ? `, ${TRACK_META[track].compareHint}` : ""}: ${step.title}. ${step.narrative.replace(/[`*]/g, "")}`}
      </div>
      <main className={`flex min-h-0 flex-1 ${compact ? "flex-col" : ""}`}>
        <PatternDrawer
          open={compact ? sheetOpen : drawerOpen}
          onToggle={() => (compact ? setSheetOpen((o) => !o) : setDrawerOpen((o) => !o))}
          current={patternId}
          onSelect={selectPattern}
          overlay={compact}
        />
        <div className="relative flex min-h-0 min-w-0 flex-1">
          {splitView ? (
            <>
              {([false, true] as const).map((isAnti) => (
                <div
                  key={String(isAnti)}
                  className="relative min-w-0 flex-1 border-zinc-800/80 first:border-r"
                  onPointerDown={() => isAnti !== anti && setAntiMode(isAnti)}
                  style={{ boxShadow: isAnti === anti ? `inset 0 0 0 1px ${withAlpha(isAnti ? ANTI_COLOR : patternAccent, 0.45)}` : undefined }}
                >
                  {stageFor(isAnti)}
                </div>
              ))}
            </>
          ) : refactorOn ? (
            <div className="relative min-w-0 flex-1">
              <FlowStage
                key={`${patternId}:refactor`}
                pattern={refactorPattern}
                steps={refactorSteps}
                playback={gate(refactorPlayback, true)}
                accent={patternAccent}
                anti={false}
                config={config}
                onConfigChange={updateConfig}
                theme={theme}
                compact={compact}
                onNodeClick={quiz && expected ? answer : undefined}
                overlay={quizOverlay}
                follow={follow && !quiz}
                onFollowChange={quiz ? undefined : setFollow}
                caption={
                  <div className="glass pointer-events-auto flex items-center gap-2 rounded-xl px-3 py-1.5 text-[12.5px] font-medium text-zinc-200">
                    <Hammer size={13} color={patternAccent} />
                    {track === "lld" ? "Fixing it step by step" : "Building it up"} · {pattern.anti.title} → {pattern.name}
                  </div>
                }
              />
            </div>
          ) : (
            <div className="relative min-w-0 flex-1">{stageFor(anti)}</div>
          )}
        </div>
        <Inspector
          source={snippets ? (anti && !refactorOn ? snippets.anti : snippets.code) : null}
          step={step}
          index={playback.index}
          total={steps.length}
          lang={lang}
          onLangChange={setLang}
          accent={accent}
          fileName={anti && !refactorOn ? `${pattern.id}.without` : pattern.id}
          anti={anti && !refactorOn}
          insightLabel={refactorOn ? (track === "lld" ? "Why this helps" : "Why this piece") : undefined}
          guide={pattern.guide}
          interview={pattern.interview}
          track={track}
          onSelectPattern={selectPattern}
          onSeekTag={seekTag}
          compact={compact}
        />
      </main>
    </div>
  );
}
