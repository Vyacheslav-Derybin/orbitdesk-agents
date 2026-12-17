// Operator utility: create the demo room with Planner + Executor + Reviewer + human.
import { BandClient } from "@band-ai/rest-client";

const client = new BandClient({
  apiKey: process.env.BAND_API_KEY!,
  baseUrl: process.env.BAND_REST_URL || "https://api.band.ai",
});

const title = process.env.ROOM_TITLE || "OrbitDesk Agents — Stellar invoice workflow";
const created = await client.agentApiChats.createAgentChat({ chat: { title } });
console.log("created", JSON.stringify(created).slice(0, 1200));
const roomId = (created as any)?.data?.id || (created as any)?.id;
if (!roomId) {
  console.error("no room id");
  process.exit(1);
}

const people = [
  ["8d7321ab-e57b-4823-8c84-c9e2bddbe98d", "Orbit Executor"],
  ["11c11d5d-6398-41d3-9760-2796b0955964", "Orbit Reviewer"],
  ["1371fbb3-6d65-4b04-91d3-fabc2711a79a", "Vyacheslav Deryabin"],
];
for (const [participant_id, name] of people) {
  try {
    const res = await client.agentApiParticipants.addAgentChatParticipant(roomId, {
      participant: { participant_id, role: "member" },
    });
    console.log("added", name, JSON.stringify(res).slice(0, 240));
  } catch (e: any) {
    console.log("add failed", name, e?.statusCode || "", String(e?.message || e).slice(0, 300));
  }
}

const parts = await client.agentApiParticipants.listAgentChatParticipants(roomId);
console.log("participants", JSON.stringify(parts).slice(0, 1500));
console.log("ROOM_ID=" + roomId);
