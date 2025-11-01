"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SimulationMode, SimulationResponse, TimelineEvent } from "@/lib/types";
import { DEFAULT_MISSION } from "@/lib/prompt";
import { MAX_MISSION_LENGTH, validateMissionInput } from "@/lib/safety";

interface SimulationState {
  isRunning: boolean;
  isComplete: boolean;
  error?: string;
  totalDurationMs: number;
  finalReport: string;
  timeline: TimelineEvent[];
  displayedTimeline: TimelineEvent[];
  mission: string;
}

type ModeMeta = {
  key: SimulationMode;
  label: string;
  description: string;
  accent: string;
  glow: string;
  lesson: string;
};

const MODES: ModeMeta[] = [
  {
    key: "sequential",
    label: "Sequential",
    description: "One worker tackles every step in order.",
    accent: "#f97316",
    glow: "rgba(249, 115, 22, 0.25)",
    lesson: "Best for linear checklists and careful QA.",
  },
  {
    key: "parallel",
    label: "Parallel",
    description: "Three workers race the full job with no coordination.",
    accent: "#0ea5e9",
    glow: "rgba(14, 165, 233, 0.25)",
    lesson: "Great for exploring breadth quickly.",
  },
  {
    key: "async",
    label: "AsyncThink",
    description: "Organizer orchestrates specialists and synthesizes.",
    accent: "#a855f7",
    glow: "rgba(168, 85, 247, 0.25)",
    lesson: "Paired leadership + specialists for the win.",
  },
];

const FLASHCARDS: Array<{ title: string; front: string; back: string }> = [
  {
    title: "AsyncThink Loop",
    front: "Organizer decomposes → Specialists focus → Organizer synthesizes.",
    back: "Split work by intent, let specialists run in parallel, then merge with a single narrative owner.",
  },
  {
    title: "Sequential Pitfall",
    front: "One thinker means clarity, but bottlenecks multiply.",
    back: "Great for carefully staged tasks, yet latency compounds and context fatigue sets in fast.",
  },
  {
    title: "Parallel Trade-off",
    front: "Speedy drafts, messy alignment.",
    back: "Use when you need divergent takes. Expect extra synthesis time to reconcile competing answers.",
  },
  {
    title: "Safety First",
    front: "We only explore positive, constructive missions.",
    back: "The lab filters out harmful requests (malware, weapons, hate, etc.). Keep missions professional and learner-friendly.",
  },
];

const ROLE_BADGE: Record<TimelineEvent["role"], { label: string; color: string }> = {
  organizer: { label: "Organizer", color: "#f87171" },
  worker: { label: "Worker", color: "#fbbf24" },
  system: { label: "System", color: "#9ca3af" },
};

const INITIAL_STATE: SimulationState = {
  isRunning: false,
  isComplete: false,
  totalDurationMs: 0,
  finalReport: "",
  timeline: [],
  displayedTimeline: [],
  mission: DEFAULT_MISSION,
};

function formatDuration(ms: number): string {
  if (!ms) return "0.0s";
  return (ms / 1000).toFixed(1) + "s";
}

function truncate(text: string, max = 180): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 3)}...`;
}

export default function HomePage() {
  const [activeMode, setActiveMode] = useState<SimulationMode>("async");
  const [stateByMode, setStateByMode] = useState<Record<SimulationMode, SimulationState>>({
    sequential: { ...INITIAL_STATE },
    parallel: { ...INITIAL_STATE },
    async: { ...INITIAL_STATE },
  });
  const [missionDraft, setMissionDraft] = useState<string>(DEFAULT_MISSION);
  const [missionError, setMissionError] = useState<string | null>(null);
  const [activeCard, setActiveCard] = useState<number | null>(null);
  const [activeTopTab, setActiveTopTab] = useState<"lab" | "about">("lab");

  const timersRef = useRef<Record<SimulationMode, Array<ReturnType<typeof setTimeout>>>>({
    sequential: [],
    parallel: [],
    async: [],
  });

  const clearTimers = useCallback((mode: SimulationMode) => {
    const timers = timersRef.current[mode];
    for (const timer of timers) {
      clearTimeout(timer);
    }
    timersRef.current[mode] = [];
  }, []);

  const animateTimeline = useCallback(
    (mode: SimulationMode, events: TimelineEvent[]) => {
      clearTimers(mode);

      setStateByMode((prev) => ({
        ...prev,
        [mode]: {
          ...prev[mode],
          displayedTimeline: [],
        },
      }));

      events.forEach((event, index) => {
        const elapsed = typeof event.elapsedMs === "number" ? event.elapsedMs : index * 600;
        const delay = Math.min(elapsed / 4, index * 400 + 200);
        const timer = setTimeout(() => {
          setStateByMode((prev) => {
            const nextTimeline = [...prev[mode].displayedTimeline, event];
            return {
              ...prev,
              [mode]: {
                ...prev[mode],
                displayedTimeline: nextTimeline,
              },
            };
          });
        }, delay);

        timersRef.current[mode].push(timer);
      });
    },
    [clearTimers]
  );

  const handleStart = useCallback(
    async (mode: SimulationMode) => {
      clearTimers(mode);

      const validation = validateMissionInput(missionDraft, DEFAULT_MISSION);
      if (!validation.ok) {
        setMissionError(validation.error);
        return;
      }

      setMissionError(null);
      const mission = validation.mission;

      setStateByMode((prev) => ({
        ...prev,
        [mode]: {
          ...INITIAL_STATE,
          isRunning: true,
          mission,
        },
      }));

      try {
        const response = await fetch(`/api/${mode}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mission }),
        });

        let data: SimulationResponse | null = null;
        try {
          data = (await response.json()) as SimulationResponse;
        } catch {
          data = null;
        }

        if (!response.ok) {
          const errorMessage =
            data?.error ?? `Request failed (${response.status}${response.statusText ? ` ${response.statusText}` : ""})`;

          setStateByMode((prev) => ({
            ...prev,
            [mode]: {
              ...prev[mode],
              isRunning: false,
              isComplete: false,
              error: errorMessage,
              mission: data?.mission ?? mission,
              totalDurationMs: data?.totalDurationMs ?? 0,
              finalReport: data?.finalReport ?? "",
              timeline: data?.timeline ?? [],
              displayedTimeline: [],
            },
          }));

          if (data?.timeline?.length) {
            animateTimeline(mode, data.timeline);
          }

          return;
        }

        if (!data) {
          throw new Error("API returned an unexpected empty response");
        }

        const simulation: SimulationResponse = data;

        setStateByMode((prev) => ({
          ...prev,
          [mode]: {
            ...prev[mode],
            isRunning: false,
            isComplete: true,
            error: undefined,
            mission: simulation.mission,
            totalDurationMs: simulation.totalDurationMs,
            finalReport: simulation.finalReport,
            timeline: simulation.timeline,
            displayedTimeline: [],
          },
        }));

        animateTimeline(mode, simulation.timeline);
      } catch (error) {
        setStateByMode((prev) => ({
          ...prev,
          [mode]: {
            ...INITIAL_STATE,
            isRunning: false,
            mission,
            error: error instanceof Error ? error.message : "Unknown error",
          },
        }));
      }
    },
    [animateTimeline, clearTimers, missionDraft]
  );

  useEffect(() => {
    const timersSnapshot = timersRef.current;
    return () => {
      (Object.keys(timersSnapshot) as SimulationMode[]).forEach((mode) => {
        for (const timer of timersSnapshot[mode]) {
          clearTimeout(timer);
        }
      });
    };
  }, []);

  const activeState = stateByMode[activeMode];

  type ScoreboardEntry = ModeMeta & { duration: number; isComplete: boolean };

  const scoreboard: ScoreboardEntry[] = useMemo(() => {
    return MODES.map((mode) => ({
      ...mode,
      duration: stateByMode[mode.key].totalDurationMs,
      isComplete: stateByMode[mode.key].isComplete,
    }));
  }, [stateByMode]);

  const trimmedMissionLength = Math.min(missionDraft.trim().length, MAX_MISSION_LENGTH);
  const displayReport = activeState.finalReport;

  return (
    <main className="lab">
      <header className="topbar">
        <div className="topbar__brand">
          <span className="topbar__dot" />
          <span>chandan_ai_labs</span>
        </div>
        <nav className="topbar__tabs">
          <button
            className={activeTopTab === "lab" ? "is-active" : ""}
            type="button"
            onClick={() => setActiveTopTab("lab")}
          >
            Simulation Lab
          </button>
          <button
            className={activeTopTab === "about" ? "is-active" : ""}
            type="button"
            onClick={() => setActiveTopTab("about")}
          >
            What is AsyncThink?
          </button>
        </nav>
      </header>

      {activeTopTab === "about" && (
        <section className="about">
          <div className="about__intro">
            <h2>AsyncThink in plain language</h2>
            <p>
              AsyncThink is a coordination pattern where one orchestrator plans, specialists execute in parallel, and
              the orchestrator fuses everything into a single narrative. The lab lets you watch that dance in real time.
            </p>
          </div>
          <div className="about__grid">
            <article>
              <h3>Why it matters</h3>
              <p>
                Break large missions into focused streams, keep quality high, and avoid the chaos you get from unmanaged
                parallel work.
              </p>
            </article>
            <article>
              <h3>How to use the lab</h3>
              <p>
                Write a constructive mission, launch each mode, then compare the timeline and final synthesis to see how
                collaboration style shifts the result.
              </p>
            </article>
            <article>
              <h3>Safety promise</h3>
              <p>
                chandan_ai_labs filters out harmful requests. Keep experiments professional and impact-driven for the best
                learning experience.
              </p>
            </article>
          </div>
        </section>
      )}

      <section className="hero">
        <div className="hero__content">
          <h1>AsyncThink Learning Lab</h1>
          <p>
            Experiment with three collaboration styles and watch how orchestration, specialist focus, and synthesis shape
            the final plan. Craft your own mission, launch each mode, and study the timeline like interactive flash cards.
          </p>
          <ul className="hero__bullets">
            <li>Live agent timeline playback</li>
            <li>Mission builder with safety guardrails</li>
            <li>Mentor notes + flashcards for rapid learning</li>
          </ul>
        </div>
        <div className="hero__visual">
          <div className="hero__orb" />
          <div className="hero__pulse" />
          <div className="hero__ring hero__ring--one" />
          <div className="hero__ring hero__ring--two" />
        </div>
      </section>

      <section className="mission">
        <div className="mission__card">
          <header className="mission__header">
            <h2>Design your mission</h2>
            <span>Share a constructive business challenge for the agents.</span>
          </header>
          <textarea
            value={missionDraft}
            onChange={(event) => setMissionDraft(event.target.value)}
            className="mission__textarea"
            placeholder="Describe the product, audience, and goals you want the agents to explore..."
          />
          <footer className="mission__footer">
            <span>
              {trimmedMissionLength}/{MAX_MISSION_LENGTH} characters
            </span>
            <span>Keep it upbeat and professional — no harmful requests.</span>
          </footer>
          {missionError && <p className="mission__error">{missionError}</p>}
        </div>
        <aside className="mission__tips">
          <h3>Mentor checklist</h3>
          <ul>
            <li>Frame the user, audience, or problem in one sentence.</li>
            <li>Add success criteria (outcomes, format, tone).</li>
            <li>Optional: highlight constraints or must-haves.</li>
            <li>We block unsafe topics automatically — focus on positive impact.</li>
          </ul>
        </aside>
      </section>

      <section className="modes">
        <header className="modes__header">
          <h2>Pick a simulation style</h2>
          <p>Launch a run to compare speed, structure, and final polish.</p>
        </header>
        <div className="modes__grid">
          {scoreboard.map((entry) => (
            <article
              key={entry.key}
              className={`mode-card${activeMode === entry.key ? " is-active" : ""}`}
              style={{ boxShadow: `0 25px 60px ${entry.glow}` }}
            >
              <header>
                <span className="mode-card__pill" style={{ background: entry.accent }}>
                  {entry.label}
                </span>
                <p>{entry.description}</p>
              </header>
              <dl>
                <div>
                  <dt>Status</dt>
                  <dd>{stateByMode[entry.key].isRunning ? "Running…" : entry.isComplete ? "Completed" : "Idle"}</dd>
                </div>
                <div>
                  <dt>Total time</dt>
                  <dd>{entry.isComplete ? formatDuration(entry.duration) : "—"}</dd>
                </div>
                <div>
                  <dt>Lesson</dt>
                  <dd>{entry.lesson}</dd>
                </div>
              </dl>
              <button
                className="mode-card__button"
                style={{ background: entry.accent }}
                disabled={stateByMode[entry.key].isRunning}
                onClick={() => {
                  setActiveMode(entry.key);
                  handleStart(entry.key);
                }}
              >
                {stateByMode[entry.key].isRunning ? "Streaming…" : "Launch run"}
              </button>
            </article>
          ))}
        </div>
        <div className="modes__tabs">
          {MODES.map((mode) => (
            <button
              key={mode.key}
              onClick={() => setActiveMode(mode.key)}
              className={activeMode === mode.key ? "is-active" : ""}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </section>

      <section className="experience">
        <div className="experience__timeline">
          <header>
            <div>
              <h3>Live timeline</h3>
              <p>Follow the {activeMode.toUpperCase()} agents as they coordinate.</p>
            </div>
            <div className="experience__mission">
              <span>Mission in play</span>
              <p>{truncate(activeState.mission)}</p>
            </div>
          </header>

          <div className="timeline">
            {activeState.displayedTimeline.length === 0 && !activeState.isRunning && !activeState.error && (
              <p className="timeline__placeholder">Hit “Launch run” to watch the agents think.</p>
            )}

            {activeState.displayedTimeline.map((event) => {
              const badge = ROLE_BADGE[event.role];
              return (
                <article key={event.id} className="timeline__event">
                  <header>
                    <span>{event.actor}</span>
                    <span className="timeline__badge" style={{ background: badge.color }}>
                      {badge.label}
                    </span>
                  </header>
                  <p>{event.message}</p>
                  {typeof event.elapsedMs === "number" && (
                    <time>T+{(event.elapsedMs / 1000).toFixed(1)}s</time>
                  )}
                </article>
              );
            })}

            {activeState.isRunning && <p className="timeline__status">Agents are thinking…</p>}

            {activeState.error && <p className="timeline__error">{activeState.error}</p>}
          </div>
        </div>

        <div className="experience__report">
          <header>
            <h3>Final output</h3>
            <p>Once complete, review the stitched business plan.</p>
          </header>

          {activeState.isComplete ? (
            <div className="report__viewer">
              <pre>{displayReport}</pre>
            </div>
          ) : (
            <p className="report__placeholder">
              The final AsyncThink synthesis will appear here as soon as the agents finish.
            </p>
          )}
        </div>
      </section>

      <section className="flashcards">
        <header>
          <h2>Flashcards for rapid mastery</h2>
          <p>Tap a card to flip it and reveal the mentor insight.</p>
        </header>
        <div className="flashcards__grid">
          {FLASHCARDS.map((card, index) => {
            const isActive = activeCard === index;
            return (
              <button
                type="button"
                key={card.title}
                className={`flashcard${isActive ? " is-flipped" : ""}`}
                onClick={() => setActiveCard((prev) => (prev === index ? null : index))}
              >
                <span className="flashcard__face flashcard__face--front">{card.front}</span>
                <span className="flashcard__face flashcard__face--back">{card.back}</span>
                <strong className="flashcard__title">{card.title}</strong>
              </button>
            );
          })}
        </div>
      </section>

      <footer className="footer">
        <p>Developed by chandan_ai_labs • Always use AI responsibly.</p>
      </footer>
    </main>
  );
}
