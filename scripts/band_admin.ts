// Operator utility: inspect Band agent API (uses PLANNER credentials from env).
import { BandClient } from "@band-ai/rest-client";

const client = new BandClient({
  apiKey: process.env.BAND_API_KEY!,
  baseUrl: process.env.BAND_REST_URL || "https://api.band.ai",
});

function show(label: string, data: unknown) {
  console.log(`\n=== ${label} ===`);
  console.log(JSON.stringify(data, null, 2).slice(0, 4000));
}

const me = await client.agentApiIdentity.getAgentMe();
show("me", me);
const peers = await client.agentApiPeers.listAgentPeers({ page: 1, page_size: 50 });
show("peers", peers);
const chats = await client.agentApiChats.listAgentChats({ page: 1, page_size: 20 });
show("chats", chats);
