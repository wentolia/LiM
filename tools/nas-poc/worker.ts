/* 試作：Worker と Durable Object の両方から、Workers VPC 経由で NAS の口に届くかを確かめる */

interface Fetcher { fetch(input: string, init?: RequestInit): Promise<Response> }
interface Env {
  NAS: Fetcher;
  PROBE: { idFromName(n: string): unknown; get(id: unknown): Fetcher };
  NAS_TOKEN: string;
  POC_KEY: string;
}

/** NAS の口を 1 回呼び、かかった時間と結果を返す */
async function probe(env: Env, where: string): Promise<Record<string, unknown>> {
  const t0 = Date.now();
  try {
    const res = await env.NAS.fetch("http://probe:8080/ping", { headers: { Authorization: `Bearer ${env.NAS_TOKEN}` } });
    return { where, ok: res.ok, status: res.status, ms: Date.now() - t0, body: (await res.text()).slice(0, 300) };
  } catch (e) {
    return { where, ok: false, ms: Date.now() - t0, error: String(e) };
  }
}

export class Probe {
  constructor(_state: unknown, private env: Env) {}
  async fetch(): Promise<Response> {
    return Response.json(await probe(this.env, "durable-object"));
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!env.POC_KEY || url.searchParams.get("key") !== env.POC_KEY) return new Response("not found", { status: 404 });
    const worker = await probe(env, "worker");
    const stub = env.PROBE.get(env.PROBE.idFromName("probe"));
    const room = await (await stub.fetch("http://do/")).json();
    return Response.json([worker, room], { headers: { "Cache-Control": "no-store" } });
  },
};
