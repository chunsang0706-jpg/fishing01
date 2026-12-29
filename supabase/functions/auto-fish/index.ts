// 자동낚시 서버: 화면이 닫혀 있는 동안의 자동낚시를 정산합니다.
// - resume: 로그인한 사용자의 저장본을 지금까지 정산해서 돌려줍니다.
// - buy:    같은 낚싯대 추가 구매를 저장본으로 다시 확인하고 결제합니다.
// - sweep:  pg_cron이 5분마다 부릅니다. 화면 신호가 2분 넘게 끊긴 계정만 다루므로 누가 불러도 결과가 달라지지 않습니다.
// JWT 확인 없이 배포합니다(--no-verify-jwt). resume과 buy는 아래에서 토큰의 사용자를 직접 확인합니다.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
// @ts-ignore: 화면과 함께 쓰는 자바스크립트
import { buy, settle, sweep } from "./handler.js";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });
const ok = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };

const store = {
  load: async (user: string) => ok(await db.from("game_saves").select("data").eq("user_id", user).maybeSingle()),
  weather: async (points: string[], from: number, to: number) => {
    const time = (ms: number) => new Date(ms).toISOString();
    return ok(await db.from("point_weather_log").select("point_id,observed_at,sky,sst").in("point_id", points).gte("observed_at", time(from)).lte("observed_at", time(to)).order("observed_at", { ascending: false }).limit(1000)) ?? [];
  },
  commit: async (user: string, rev: number, data: unknown, events: unknown[], next: string) => ok(await db.rpc("auto_commit", { p_user: user, p_rev: rev, p_data: data, p_events: events, p_next: next })),
  claim: async (n: number) => ((ok(await db.rpc("auto_claim", { p_limit: n })) ?? []) as { user_id: string }[]).map((x) => x.user_id),
  later: async (user: string, ms: number) => { ok(await db.from("auto_sessions").update({ next_at: new Date(ms).toISOString(), error: null }).eq("user_id", user)); },
  fail: async (user: string, why: string) => { await db.from("auto_sessions").update({ error: why, next_at: new Date(Date.now() + 30 * 60e3).toISOString() }).eq("user_id", user); },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply({ error: "POST" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === "sweep") return reply(await sweep(store, Date.now()));
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return reply({ error: "login" }, 401);
    if (body.action === "resume") return reply(await settle(store, user.id, Date.now()));
    if (body.action === "buy") return reply(await buy(store, user.id, body));
    return reply({ error: "action" }, 400);
  } catch (e) {
    console.error("auto-fish", e);
    return reply({ error: "server" }, 500);
  }
});
