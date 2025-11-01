import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { callOpenRouter } from "@/lib/openrouter";
import {
  DEFAULT_MISSION,
  SEQUENTIAL_INSTRUCTIONS,
  aboutUsObjective,
  marketResearchObjective,
  marketingStrategyObjective,
} from "@/lib/prompt";
import { SimulationResponse, TimelineEvent } from "@/lib/types";
import { validateMissionInput } from "@/lib/safety";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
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

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  return "Unknown error";
}

function initialFailureResponse(error: string): SimulationResponse {
  return {
    mode: "sequential",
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
        "Worker",
        "worker",
        "Starting Sequential Thinking run...",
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

    const steps: Array<{ label: string; prompt: string }> = [
      { label: "Step 1: Market Research", prompt: marketResearchObjective(mission) },
      { label: "Step 2: Marketing Strategy", prompt: marketingStrategyObjective(mission) },
      { label: "Step 3: About Us", prompt: aboutUsObjective(mission) },
    ];

    for (const step of steps) {
      const before = Date.now() - start;
      timeline.push(
        createEvent(
          "Worker",
          "worker",
          `[Thinking...] ${step.label}`,
          "progress",
          before
        )
      );

      let content: string;
      try {
        content = await callOpenRouter(
          [
            {
              role: "system",
              content: `You are a single diligent business analyst responding sequentially. ${SEQUENTIAL_INSTRUCTIONS}`,
            },
            { role: "user", content: step.prompt },
          ],
          { maxTokens: 600, temperature: 0.6 }
        );
      } catch (error) {
        const message = toErrorMessage(error);
        timeline.push(
          createEvent(
            "Worker",
            "worker",
            `Error during ${step.label}: ${message}`,
            "complete",
            Date.now() - start
          )
        );
        throw new Error(`${step.label} failed: ${message}`);
      }

      const after = Date.now() - start;

      if (step.label.includes("Market")) {
        sections.marketResearch = content;
      } else if (step.label.includes("Marketing")) {
        sections.marketingStrategy = content;
      } else {
        sections.aboutUs = content;
      }

      timeline.push(
        createEvent(
          "Worker",
          "worker",
          `Completed ${step.label}`,
          "complete",
          after
        )
      );
    }

    const finalReport = `# AI Team-Lead Race — Sequential Output\n\n${sections.marketResearch}\n\n${sections.marketingStrategy}\n\n${sections.aboutUs}`;

    const totalDurationMs = Date.now() - start;

    timeline.push(
      createEvent(
        "System",
        "system",
        "Sequential Thinking finished.",
        "complete",
        totalDurationMs
      )
    );

    const payload: SimulationResponse = {
      mode: "sequential",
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
        "System",
        "system",
        `Sequential Thinking failed: ${errorMessage}`,
        "complete",
        totalDurationMs
      )
    );

    const failurePayload: SimulationResponse = {
      mode: "sequential",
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
