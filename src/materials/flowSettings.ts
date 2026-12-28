export type FlowMode = "flow" | "heat" | "advection" | "viscosity";
export type FlowInput = "edges" | "luminance";
export type FlowSettings = {
  flowTest: boolean;
  flowView: number;
  diagnostics?: boolean;
  flowInput: FlowInput;
  edgeGain: number;
  sensitivity: number;
  noiseFloor: number;
  heating: number;
  cooling: number;
  diffusion: number;
  advectionStrength: number;
  meltRange: [number, number];
  coldMobility: number;
  hotMobility: number;
  mobilityExponent: number;
  resetRevision: number;
};
export function isFlowMode(value: unknown): value is FlowMode {
  return value === "flow" || value === "heat" || value === "advection" || value === "viscosity";
}
