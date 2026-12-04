/** One colour per stream (fabric), shared by the dashboard wheel and the Common Calendar. */
export const STREAM_COLOURS = [
  { dot: "#6d4aff", bg: "#efeafd", border: "#d9d2f6", text: "#3b2ab0" },
  { dot: "#0ea5e9", bg: "#e0f2fe", border: "#bae6fd", text: "#075985" },
  { dot: "#10b981", bg: "#d1fae5", border: "#a7f3d0", text: "#065f46" },
  { dot: "#f59e0b", bg: "#fef3c7", border: "#fde68a", text: "#92400e" },
  { dot: "#ec3c8f", bg: "#fce7f3", border: "#fbcfe8", text: "#9d174d" },
  { dot: "#ef4444", bg: "#fee2e2", border: "#fecaca", text: "#991b1b" },
  { dot: "#14b8a6", bg: "#ccfbf1", border: "#99f6e4", text: "#115e59" },
  { dot: "#84cc16", bg: "#ecfccb", border: "#d9f99d", text: "#3f6212" },
];
 
const ADMIN = { dot: "#1e3a8a", bg: "#dbeafe", border: "#bfdbfe", text: "#1e3a8a" };
 
export function streamColour(stream: string) {
  if (stream === "All Streams") return ADMIN;
  let hash = 0;
  for (const ch of stream) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return STREAM_COLOURS[hash % STREAM_COLOURS.length];
}
 