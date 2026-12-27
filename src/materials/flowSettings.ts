export type FlowMode = "flow" | "heat" | "advection";
export type FlowInput = "edges" | "luminance";
export type FlowSettings = {
  flowInput: FlowInput;
  edgeGain: number;
  sensitivity: number;
  noiseFloor: number;
  heating: number;
  cooling: number;
  diffusion: number;
  advectionStrength: number;
  resetRevision: number;
};
export function isFlowMode(value: unknown): value is FlowMode {
  return value === "flow" || value === "heat" || value === "advection";
}
