import dns from "node:dns";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
const configured = process.env.MONGODB_DNS_SERVERS ?? "1.1.1.1,8.8.8.8";
if (configured.trim()) {
  const servers = configured.split(",").map((server) => server.trim());
  if (servers.some((server) => !server)) throw new Error("MONGODB_DNS_SERVERS must contain comma-separated DNS server addresses.");
  if (servers.join(",") !== dns.getServers().join(",")) dns.setServers(servers);
}
