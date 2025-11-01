export const DEFAULT_MISSION = `I'm a new startup. Write me a short business plan that includes:
1. Market Research
2. A 3-point Marketing Strategy
3. A sample "About Us" page text`;

export const SEQUENTIAL_INSTRUCTIONS = `Produce the full business plan in three labeled sections executed strictly one after another. After finishing a section, briefly confirm completion before moving on to the next. Sections:
1. Market Research
2. Marketing Strategy
3. About Us
Return the final business plan with clear headings.`;

export const PARALLEL_INSTRUCTIONS = `You are one of three independent strategists tasked with writing the entire business plan alone. Produce every section end-to-end in a single response. Focus on speed, not coordination, but keep the mission context front and center.`;

export function marketResearchObjective(mission: string): string {
  return `Mission Brief:\n${mission}\n\nYou are the market research specialist. Produce:\n- Target customer segments with brief rationale\n- Signals or trends illustrating market momentum\n- Two competitor or adjacent product insights\nKeep it under 180 words and anchor every insight to the mission.`;
}

export function marketingStrategyObjective(mission: string): string {
  return `Mission Brief:\n${mission}\n\nYou are the go-to-market strategist. Deliver:\n- Three distinct marketing plays pairing channel + core message\n- One activation or launch idea that fits the audience\nWrite with energy, under 180 words, and stay tightly aligned to the mission.`;
}

export function aboutUsObjective(mission: string): string {
  return `Mission Brief:\n${mission}\n\nYou are drafting the "About Us" section. Provide a warm ~120 word blurb that covers:\n- Who we are\n- What we build\n- Why it matters now\nMake it inspiring for prospective customers and partners.`;
}

export function organizerBrief(mission: string): string {
  return `You are the Organizer. Mission:\n${mission}\n\nBreak the request into JSON with three specialist-ready objectives:\n{
  "tasks": [
    {"id": "worker-1", "objective": ""},
    {"id": "worker-2", "objective": ""},
    {"id": "worker-3", "objective": ""}
  ],
  "organizer_summary_focus": "What you will synthesize while they work"
}
Ensure each task maps to a unique requirement from the mission.`;
}

export function organizerSynthesisPrompt(
  mission: string,
  workerBundle: string,
  organizerSummary: string
): string {
  return `Mission Brief:\n${mission}\n\nYou already commissioned three Worker agents. You now have all worker responses:\n${workerBundle}\nOrganizer Executive Summary Draft:\n${organizerSummary}\n\nSynthesize a single business plan with clean markdown headings:\n- Executive Summary (70 words)\n- Market Research (integrate Worker 1)\n- Marketing Strategy (integrate Worker 2)\n- About Us (integrate Worker 3)\nMake the narrative cohesive and highlight how AsyncThink-style delegation improved the outcome.`;
}
