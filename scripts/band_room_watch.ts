// Operator utility: print messages/participants for ROOM_ID using agent API.
import { BandClient } from "@band-ai/rest-client";

const roomId = process.env.ROOM_ID || "50d973ac-c4f7-4f04-87bc-c992b0fb28a1";
const client = new BandClient({
  apiKey: process.env.BAND_API_KEY!,
  baseUrl: process.env.BAND_REST_URL || "https://api.band.ai",
});

const parts = await client.agentApiParticipants.listAgentChatParticipants(roomId);
console.log("PARTICIPANTS", JSON.stringify(parts).slice(0, 1500));
try {
  const msgs = await client.agentApiMessages.listAgentMessages(roomId, {
    limit: 100,
    sort_order: "asc",
    status: "all",
  } as any);
  const data = (msgs as any)?.data ?? msgs;
  console.log("MESSAGES", JSON.stringify(data, null, 2).slice(0, 8000));
} catch (e: any) {
  console.log("list error", e?.statusCode, String(e?.message || e).slice(0, 600));
  try {
    const next = await client.agentApiMessages.getAgentNextMessage(roomId);
    console.log("NEXT", JSON.stringify(next).slice(0, 1000));
  } catch (e2: any) {
    console.log("next error", e2?.statusCode, String(e2?.message || e2).slice(0, 400));
  }
}
