/**
 * API client for demo mode endpoints
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface DemoStatus {
  running: boolean;
  mode: "off" | "light" | "normal" | "peak";
  stats: {
    requests_generated: number;
    uptime_seconds: number;
    current_rps: number;
  };
}

/**
 * Start demo mode with specified preset
 */
export async function startDemo(
  mode: "light" | "normal" | "peak"
): Promise<{ status: string; mode: string }> {
  const res = await fetch(`${API_BASE}/api/demo/start?mode=${mode}`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to start demo");
  return res.json();
}

/**
 * Stop demo mode
 */
export async function stopDemo(): Promise<{ status: string }> {
  const res = await fetch(`${API_BASE}/api/demo/stop`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to stop demo");
  return res.json();
}

/**
 * Get current demo status
 */
export async function getDemoStatus(): Promise<DemoStatus> {
  const res = await fetch(`${API_BASE}/api/demo/status`);
  if (!res.ok) throw new Error("Failed to get demo status");
  return res.json();
}
