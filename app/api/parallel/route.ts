import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { callOpenRouter } from "@/lib/openrouter";
import { DEFAULT_MISSION, PARALLEL_INSTRUCTIONS } from "@/lib/prompt";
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

interface WorkerResult {
  workerId: string;
  content: string;
}

function initialFailureResponse(error: string): SimulationResponse {
  return {
    mode: "parallel",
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
        "System",
        "system",
        "Launching three independent workers...",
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

    const workerPromises: Array<Promise<WorkerResult>> = [];

    for (let index = 0; index < 3; index += 1) {
      const workerId = `Worker ${index + 1}`;
      timeline.push(
        createEvent(
          workerId,
          "worker",
          "[Thinking...] Writing full business plan.",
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
                content: `You are ${workerId}, tasked with writing the full business plan alone. ${PARALLEL_INSTRUCTIONS}`,
              },
              { role: "user", content: `Mission Brief:\n${mission}` },
            ],
            { temperature: 0.75, maxTokens: 900 }
          );

          timeline.push(
            createEvent(
              workerId,
              "worker",
              "Completed solo business plan.",
              "complete",
              Date.now() - start
            )
          );

          return { workerId, content };
        } catch (error) {
          const message = toErrorMessage(error);
          timeline.push(
            createEvent(
              workerId,
              "worker",
              `Error encountered: ${message}`,
              "complete",
              Date.now() - start
            )
          );
          throw new Error(`${workerId} failed: ${message}`);
        }
      })();

      workerPromises.push(workerPromise);
    }

    const settled = await Promise.allSettled(workerPromises);
    const failures = settled.filter((result) => result.status === "rejected");
    const successes = settled.filter(
      (result): result is PromiseFulfilledResult<WorkerResult> => result.status === "fulfilled"
    );

    const workers = successes.map((result) => result.value);

    sections.marketResearch = workers[0]?.content ?? "";
    sections.marketingStrategy = workers[1]?.content ?? "";
    sections.aboutUs = workers[2]?.content ?? "";

    if (failures.length > 0) {
      const failureMessage = failures
        .map((result) =>
          result.status === "rejected" ? toErrorMessage(result.reason) : undefined
        )
        .filter((message): message is string => Boolean(message))
        .join("; ") || "Parallel workers failed";

      throw new Error(failureMessage);
    }

    const finalReport = `# AI Team-Lead Race — Parallel Output\n\n` +
      workers
        .map((worker) => `## ${worker.workerId}\n\n${worker.content}`)
        .join("\n\n");

    const totalDurationMs = Date.now() - start;

    timeline.push(
      createEvent(
        "System",
        "system",
        "Parallel Thinking finished (aggregated slowest worker).",
        "complete",
        totalDurationMs
      )
    );

    const payload: SimulationResponse = {
      mode: "parallel",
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
        `Parallel Thinking failed: ${errorMessage}`,
        "complete",
        totalDurationMs
      )
    );

    const failurePayload: SimulationResponse = {
      mode: "parallel",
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
