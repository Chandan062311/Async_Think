export type SimulationMode = "sequential" | "parallel" | "async";

export interface TimelineEvent {
  id: string;
  actor: string;
  role: "organizer" | "worker" | "system";
  message: string;
  status?: "start" | "progress" | "complete";
  elapsedMs?: number;
}

export interface SimulationResponse {
  mode: SimulationMode;
  totalDurationMs: number;
  timeline: TimelineEvent[];
  sections: {
    marketResearch: string;
    marketingStrategy: string;
    aboutUs: string;
  };
  finalReport: string;
  mission: string;
  error?: string;
}
