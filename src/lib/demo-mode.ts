import { signInternalGatePayload, verifyInternalGatePayload } from "./edge-crypto";

export const DEMO_SIM_COOKIE_NAME = "educrm_demo_sim";
export const DEMO_DEVICE_TOKEN_PREFIX = "demo-sim-device:";

export type DemoSimState =
  | "office_registered"
  | "office_unregistered"
  | "outside_office";

export const DEMO_SIM_STATES: Record<
  DemoSimState,
  { label: string; ip: string; hasRegisteredDevice: boolean; description: string }
> = {
  office_registered: {
    label: "Inside Office · Registered Device",
    ip: "127.0.0.1",
    hasRegisteredDevice: true,
    description: "Simulated office LAN IP (127.0.0.1) with an admin-approved httpOnly device token.",
  },
  office_unregistered: {
    label: "Inside Office · Unregistered Device",
    ip: "127.0.0.1",
    hasRegisteredDevice: false,
    description: "Simulated office LAN IP (127.0.0.1) with NO approved device token cookie.",
  },
  outside_office: {
    label: "Outside Office Network",
    ip: "203.0.113.99",
    hasRegisteredDevice: false,
    description: "Simulated external home/mobile IP (203.0.113.99) outside the office allowlist.",
  },
};

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

export function isValidDemoState(value: unknown): value is DemoSimState {
  return (
    value === "office_registered" ||
    value === "office_unregistered" ||
    value === "outside_office"
  );
}

export async function createSignedDemoCookie(state: DemoSimState): Promise<string> {
  const sig = await signInternalGatePayload(`demo_sim|${state}`);
  return `${state}.${sig}`;
}

export async function readSignedDemoCookie(raw: string | undefined | null): Promise<DemoSimState> {
  // Default simulated state for a new visitor in DEMO_MODE is inside office + registered device
  if (!raw) return "office_registered";
  const dot = raw.indexOf(".");
  if (dot <= 0) return "office_registered";
  const state = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!isValidDemoState(state)) return "office_registered";
  const ok = await verifyInternalGatePayload(`demo_sim|${state}`, sig);
  return ok ? state : "office_registered";
}

export async function createDemoDeviceToken(): Promise<string> {
  const sig = await signInternalGatePayload("demo_device_approved");
  return `${DEMO_DEVICE_TOKEN_PREFIX}${sig}`;
}

export async function verifyDemoDeviceToken(token: string | null | undefined): Promise<boolean> {
  if (!isDemoMode() || !token || !token.startsWith(DEMO_DEVICE_TOKEN_PREFIX)) return false;
  const sig = token.slice(DEMO_DEVICE_TOKEN_PREFIX.length);
  return verifyInternalGatePayload("demo_device_approved", sig);
}

export async function resolveDemoGateInputs(cookieValue: string | undefined | null): Promise<{
  state: DemoSimState;
  ipAddress: string;
  deviceToken: string;
}> {
  const state = await readSignedDemoCookie(cookieValue);
  const meta = DEMO_SIM_STATES[state];
  const deviceToken = meta.hasRegisteredDevice ? await createDemoDeviceToken() : "";
  return { state, ipAddress: meta.ip, deviceToken };
}
