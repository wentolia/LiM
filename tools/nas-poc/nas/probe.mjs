// 試作用の口：合言葉が合えば NAS の時刻とホスト名を返すだけ
import { createServer } from "node:http";
import { hostname } from "node:os";
import { timingSafeEqual } from "node:crypto";

const want = Buffer.from(`Bearer ${process.env.NAS_TOKEN ?? ""}`);
createServer((req, res) => {
  const got = Buffer.from(req.headers.authorization ?? "");
  const ok = process.env.NAS_TOKEN && got.length === want.length && timingSafeEqual(got, want);
  if (!ok) {
    res.writeHead(401).end("unauthorized");
    return;
  }
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: true, host: hostname(), time: new Date().toISOString(), path: req.url }));
}).listen(8080, () => console.log("probe listening on 8080"));
