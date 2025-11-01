import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { callOpenRouter } from "@/lib/openrouter";
import {
  DEFAULT_MISSION,
  aboutUsObjective,
  marketResearchObjective,
  marketingStrategyObjective,
  organizerBrief,
  organizerSynthesisPrompt,
} from "@/lib/prompt";
import { SimulationResponse, TimelineEvent } from "@/lib/types";
import { validateMissionInput } from "@/lib/safety";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

interface OrganizerTask {
  id: string;
  objective: string;
}

interface OrganizerPlan {
  tasks: OrganizerTask[];
  organizer_summary_focus: string;
}

type WorkerResult = {
  workerLabel: string;
  task: OrganizerTask;
  content: string;
};

function createEvent(
  actor: string,
  role: TimelineEvent["role"],
  message: string,
  status: TimelineEvent["status"] = "progress",
  elapsedMs?: number
): TimelineEvent {
  return {
    id: randomUUID(),
    actor,
    role,
    message,
    status,
    elapsedMs,
  };
}

function initialFailureResponse(error: string): SimulationResponse {
  return {
    mode: "async",
    mission: DEFAULT_MISSION,
    totalDurationMs: 0,
    timeline: [],
    sections: {
      marketResearch: "",
      marketingStrategy: "",
      aboutUs: "",
    },
    finalReport: "",
    error,
  };
}

function fallbackPlan(mission: string): OrganizerPlan {
  return {
    tasks: [
      { id: "worker-1", objective: marketResearchObjective(mission) },
      { id: "worker-2", objective: marketingStrategyObjective(mission) },
      { id: "worker-3", objective: aboutUsObjective(mission) },
    ],
    organizer_summary_focus:
      "Draft a unifying executive summary that weaves together market insight, go-to-market plays, and narrative.",
  };
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  return "Unknown error";
}

export async function POST(request: Request) {
  const timeline: TimelineEvent[] = [];
  const start = Date.now();
  const sections: SimulationResponse["sections"] = {
    marketResearch: "",
    marketingStrategy: "",
    aboutUs: "",
  };

  let mission = DEFAULT_MISSION;

  try {
    if (request.headers.get("content-type")?.includes("application/json")) {
      let payload: unknown;
      try {
        payload = await request.json();
      } catch (error) {
        return NextResponse.json(initialFailureResponse("Invalid JSON body"), {
          status: 400,
          headers: NO_STORE_HEADERS,
        });
      }

      const missionAttempt = (payload as { mission?: unknown })?.mission;
      const validation = validateMissionInput(missionAttempt, DEFAULT_MISSION);
      if (!validation.ok) {
        return NextResponse.json(initialFailureResponse(validation.error), {
          status: 400,
          headers: NO_STORE_HEADERS,
        });
      }
      mission = validation.mission;
    }
  } catch (error) {
    const message = toErrorMessage(error);
    return NextResponse.json(initialFailureResponse(message), {
      status: 400,
      headers: NO_STORE_HEADERS,
    });
  }

  try {
    timeline.push(
      createEvent(
        "Organizer",
        "organizer",
        "Analyzing query... I see multiple sub-tasks.",
        "start",
        0
      )
    );

    const missionSnippet = mission.length > 220 ? `${mission.slice(0, 217)}...` : mission;
    timeline.push(
      createEvent(
        "System",
        "system",
        `Mission locked: ${missionSnippet}`,
        "progress",
        0
      )
    );

    let plan: OrganizerPlan = fallbackPlan(mission);

    try {
      const planText = await callOpenRouter(
        [
          { role: "system", content: "You are a meticulous orchestrator." },
          { role: "user", content: organizerBrief(mission) },
        ],
        { temperature: 0.4, maxTokens: 350 }
      );

      const parsed = JSON.parse(planText) as OrganizerPlan;
      if (Array.isArray(parsed.tasks) && parsed.tasks.length === 3) {
        plan = parsed;
      }
    } catch (error) {
      timeline.push(
        createEvent(
          "Organizer",
          "organizer",
          "Falling back to default AsyncThink playbook (invalid plan from model).",
          "progress",
          Date.now() - start
        )
      );
    }

    plan.tasks.forEach((task, index) => {
      timeline.push(
        createEvent(
          "Organizer",
          "organizer",
          "[FORK " +
            (index + 1).toString() +
            "] Delegating: " +
            task.objective.slice(0, 80) +
            "...",
          "progress",
          Date.now() - start
        )
      );
    });

    const workerPromises: Array<Promise<WorkerResult>> = [];

    for (let index = 0; index < plan.tasks.length; index += 1) {
      const task = plan.tasks[index];
      const workerLabel = "Worker " + (index + 1).toString();

      timeline.push(
        createEvent(
          workerLabel,
          "worker",
          "[Thinking...] Executing delegated task...",
          "start",
          Date.now() - start
        )
      );

      const workerPromise = (async (): Promise<WorkerResult> => {
        try {
          const content = await callOpenRouter(
            [
              {
                role: "system",
                content:
                  "You are " +
                  workerLabel +
                  ", a specialist executing an assigned sub-task for a business plan. Focus only on your assignment and keep structure tight.",
              },
              { role: "user", content: task.objective },
            ],
            { temperature: 0.65, maxTokens: 500 }
          );

          timeline.push(
            createEvent(
              workerLabel,
              "worker",
              "Delivered delegated output.",
              "complete",
              Date.now() - start
            )
          );

          return { workerLabel, task, content };
        } catch (error) {
          const message = toErrorMessage(error);
          timeline.push(
            createEvent(
              workerLabel,
              "worker",
              `Error encountered: ${message}`,
              "complete",
              Date.now() - start
            )
          );
          throw new Error(`${workerLabel} failed: ${message}`);
        }
      })();

      workerPromises.push(workerPromise);
    }

    timeline.push(
      createEvent(
        "Organizer",
        "organizer",
        "[Thinking...] Now I'll draft the executive summary: " +
          plan.organizer_summary_focus,
        "progress",
        Date.now() - start
      )
    );

    const organizerSummaryPromise = callOpenRouter(
      [
        {
          role: "system",
          content: "You are the Organizer drafting an executive summary while workers execute sub-tasks.",
        },
        {
          role: "user",
          content: `Mission Brief:\n${mission}\n\nFocus specifically on the executive summary angle: ${plan.organizer_summary_focus}. Limit to 90 words.`,
        },
      ],
      { temperature: 0.55, maxTokens: 220 }
    );

    const workerSettled = await Promise.allSettled(workerPromises);
    const workerFailures = workerSettled.filter((result) => result.status === "rejected");

    if (workerFailures.length > 0) {
      const failureMessage = workerFailures
        .map((result) =>
          result.status === "rejected" ? toErrorMessage(result.reason) : undefined
        )
        .filter((message): message is string => Boolean(message))
        .join("; ") || "One or more workers failed";

      throw new Error(failureMessage);
    }

    const workers = workerSettled.map(
      (result) => (result as PromiseFulfilledResult<WorkerResult>).value
    );

    let organizerSummary: string;
    try {
      organizerSummary = await organizerSummaryPromise;
    } catch (error) {
      const message = toErrorMessage(error);
      timeline.push(
        createEvent(
          "Organizer",
          "organizer",
          `Error while drafting executive summary: ${message}`,
          "complete",
          Date.now() - start
        )
      );
      throw new Error(`Organizer summary failed: ${message}`);
    }

    workers.forEach((worker, index) => {
      timeline.push(
        createEvent(
          "Organizer",
          "organizer",
          "[JOIN " +
            (index + 1).toString() +
            "] Received deliverable from " +
            worker.workerLabel +
            ".",
          "progress",
          Date.now() - start
        )
      );
    });

    workers.forEach((worker) => {
      const objective = worker.task.objective.toLowerCase();
      if (objective.includes("market")) {
        sections.marketResearch = worker.content;
      } else if (objective.includes("marketing")) {
        sections.marketingStrategy = worker.content;
      } else if (objective.includes("about")) {
        sections.aboutUs = worker.content;
      }
    });

    const workerBundle = workers
      .map((worker) => {
        return (
          worker.workerLabel +
          " (" +
          worker.task.id +
          "):\n" +
          worker.content +
          "\n\n"
        );
      })
      .join("");

    const synthesisPrompt = organizerSynthesisPrompt(mission, workerBundle, organizerSummary);

    let finalReport: string;
    try {
      finalReport = await callOpenRouter(
        [
          {
            role: "system",
            content:
              "You are the Organizer finalizing the combined report. Produce cohesive markdown output.",
          },
          { role: "user", content: synthesisPrompt },
        ],
        { temperature: 0.5, maxTokens: 1200 }
      );
    } catch (error) {
      const message = toErrorMessage(error);
      timeline.push(
        createEvent(
          "Organizer",
          "organizer",
          `Error while synthesizing final report: ${message}`,
          "complete",
          Date.now() - start
        )
      );
      throw new Error(`Final synthesis failed: ${message}`);
    }

    const totalDurationMs = Date.now() - start;

    timeline.push(
      createEvent(
        "Organizer",
        "organizer",
        "Synthesizing final report and wrapping AsyncThink run.",
        "complete",
        totalDurationMs
      )
    );

    const payload: SimulationResponse = {
      mode: "async",
      mission,
      totalDurationMs,
      timeline,
      sections,
      finalReport,
    };

    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  } catch (error) {
    const errorMessage = toErrorMessage(error);
    const totalDurationMs = Date.now() - start;

    timeline.push(
      createEvent(
        "Organizer",
        "organizer",
        `AsyncThink run failed: ${errorMessage}`,
        "complete",
        totalDurationMs
      )
    );

    const failurePayload: SimulationResponse = {
      mode: "async",
      mission,
      totalDurationMs,
      timeline,
      sections,
      finalReport: "",
      error: errorMessage,
    };

    return NextResponse.json(failurePayload, {
      status: 500,
      headers: NO_STORE_HEADERS,
    });
  }
}