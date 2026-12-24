// Hourly weather for the fishing points, from the Korea Meteorological Administration (data.go.kr).
// - wind (WSD, m/s): 초단기실황 at the point's forecast grid
// - wave (WAV, m):   단기예보 at the point's forecast grid (sea grids only)
// - sky:            clear / cloud / rain / snow, from the observed precipitation type (PTY) and the forecast sky (SKY)
// - sst (°C):        해수욕장 수온 (getTwBuoyBeach) at the nearest beach with a buoy
// The data.go.kr key is read from the KMA_SERVICE_KEY secret (decoding key). Runs from pg_cron every hour.
import { createClient } from "npm:@supabase/supabase-js@2";

const KEY = (Deno.env.get("KMA_SERVICE_KEY") ?? "").trim();
const VF = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0";
const BEACH = "https://apis.data.go.kr/1360000/BeachInfoservice";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const kst = (ms = Date.now()) => new Date(ms + 9 * 3600e3);
const ymd = (d: Date) => d.toISOString().slice(0, 10).replaceAll("-", "");
const hh = (d: Date) => String(d.getUTCHours()).padStart(2, "0");

async function call(base: string, op: string, params: Record<string, string | number>) {
  const q = new URLSearchParams({ serviceKey: KEY, dataType: "JSON", pageNo: "1", numOfRows: "100" });
  for (const [k, v] of Object.entries(params)) q.set(k, String(v));
  try {
    const r = await fetch(`${base}/${op}?${q}`, { signal: AbortSignal.timeout(12000) });
    const j = await r.json();
    if (j?.response?.header?.resultCode !== "00") return [];
    const it = j.response.body?.items?.item;
    return Array.isArray(it) ? it : it ? [it] : [];
  } catch {
    return [];
  }
}

async function pool<T, R>(list: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < list.length) { const k = i++; out[k] = await fn(list[k]); }
  }));
  return out;
}

// Latest 단기예보 issue (02,05,...,23 h, ready about 10 minutes later).
function vilageBase() {
  const d = kst(Date.now() - 15 * 60e3);
  let h = d.getUTCHours();
  let b = [23, 20, 17, 14, 11, 8, 5, 2].find((x) => x <= h);
  if (b === undefined) { d.setUTCDate(d.getUTCDate() - 1); b = 23; }
  return { base_date: ymd(d), base_time: String(b).padStart(2, "0") + "00" };
}

// PTY: 0 none, 1 rain, 2 rain+snow, 3 snow, 4 shower, 5 drizzle, 6 drizzle+flurries, 7 flurries. SKY: 1 clear, 3 mostly cloudy, 4 overcast.
type Sky = "clear" | "cloud" | "rain" | "snow";
function skyState(pty: number, sky: number, temp: number): Sky | null {
  if (pty === 3 || pty === 7) return "snow";
  if (pty === 2 || pty === 6) return temp <= 1 ? "snow" : "rain";
  if (pty === 1 || pty === 4 || pty === 5) return "rain";
  if (sky === 1) return "clear";
  if (sky === 3 || sky === 4) return "cloud";
  return null;
}

Deno.serve(async (req) => {
  if (!KEY) return Response.json({ skipped: "KMA_SERVICE_KEY is not set" });
  const force = new URL(req.url).searchParams.has("force");
  if (new URL(req.url).searchParams.has("debug")) {
    // One raw sample call, without the key, to see why the API answers nothing.
    const d = kst(Date.now() - 45 * 60e3);
    const q = new URLSearchParams({ serviceKey: KEY, dataType: "JSON", pageNo: "1", numOfRows: "5", base_date: ymd(d), base_time: hh(d) + "00", nx: "60", ny: "127" });
    try {
      const r = await fetch(`${VF}/getUltraSrtNcst?${q}`, { signal: AbortSignal.timeout(12000) });
      return Response.json({ status: r.status, keyLength: KEY.length, body: (await r.text()).slice(0, 600) });
    } catch (e) { return Response.json({ error: String(e), keyLength: KEY.length }); }
  }
  const { data: pts } = await db.from("point_weather").select("point_id,lat,lon,sea,nx,ny,beach_num,observed_at,updated_at");
  if (!pts?.length) return Response.json({ skipped: "no points" });
  const last = Math.max(...pts.map((p) => Date.parse(String(p.observed_at ?? p.updated_at)) || 0));
  if (!force && Date.now() - last < 40 * 60e3 && pts.some((p) => p.beach_num)) return Response.json({ skipped: "fresh" });

  // 1. Learn each beach's grid once (a few batches), then give every point its nearest beach.
  const { data: known } = await db.from("kma_beaches").select("beach_num,nx,ny");
  const seen = new Set((known ?? []).map((b) => b.beach_num));
  const todo = Array.from({ length: 430 }, (_, i) => i + 1).filter((n) => !seen.has(n)).slice(0, 150);
  if (todo.length) {
    const vb = vilageBase();
    const found = await pool(todo, 10, async (n) => {
      const it = await call(BEACH, "getVilageFcstBeach", { ...vb, beach_num: n, numOfRows: 1 });
      const nx = Number(it[0]?.nx), ny = Number(it[0]?.ny);
      return { beach_num: n, nx: Number.isFinite(nx) && it.length ? nx : -1, ny: Number.isFinite(ny) && it.length ? ny : -1 };
    });
    // Keep the batch only when the key works (otherwise every beach would look empty).
    if (found.some((b) => b.nx > 0)) await db.from("kma_beaches").upsert(found);
  }
  const { data: beaches } = await db.from("kma_beaches").select("beach_num,nx,ny").gt("nx", 0);
  const near = (p: { nx: number; ny: number }) =>
    (beaches ?? []).map((b) => ({ n: b.beach_num, d: (b.nx - p.nx) ** 2 + (b.ny - p.ny) ** 2 })).filter((b) => b.d <= 13 * 13).sort((a, b) => a.d - b.d);

  // 2. Wind and waves per forecast grid.
  const now = kst(Date.now() - 45 * 60e3); // 초단기실황 is ready about 40 minutes after the hour
  const ncst = { base_date: ymd(now), base_time: hh(now) + "00" };
  const vb = vilageBase();
  const target = kst(Date.now() + 30 * 60e3);
  const want = ymd(target) + hh(target) + "00";
  const grids = [...new Set(pts.map((p) => p.nx + "," + p.ny))];
  const gridWx = new Map<string, { wind: number | null; wave: number | null; sky: Sky | null }>();
  await pool(grids, 8, async (g) => {
    const [nx, ny] = g.split(",");
    const [obs, fc] = await Promise.all([
      call(VF, "getUltraSrtNcst", { ...ncst, nx, ny, numOfRows: 20 }),
      call(VF, "getVilageFcst", { ...vb, nx, ny, numOfRows: 300 }),
    ]);
    const wsd = obs.find((x) => x.category === "WSD");
    const wavs = fc.filter((x) => x.category === "WAV");
    const wav = wavs.find((x) => x.fcstDate + x.fcstTime >= want) ?? wavs[0];
    // Offshore grids often have no observation: use the forecast wind for this hour instead.
    const wsdF = fc.filter((x) => x.category === "WSD").find((x) => x.fcstDate + x.fcstTime >= want);
    const obsWind = wsd ? Number(wsd.obsrValue) : NaN;
    const wind = Number.isFinite(obsWind) && obsWind >= 0 && obsWind < 80 ? obsWind : wsdF ? Number(wsdF.fcstValue) : null;
    // Rain and snow: what is observed now, or the forecast for this hour where nothing is observed.
    const seen = (c: string) => Number(obs.find((x) => x.category === c)?.obsrValue ?? NaN);
    const ahead = (c: string) => Number(fc.find((x) => x.category === c && x.fcstDate + x.fcstTime >= want)?.fcstValue ?? NaN);
    const valid = (v: number) => Number.isFinite(v) && v > -90 && v < 90;
    const pty = valid(seen("PTY")) && seen("PTY") >= 0 ? seen("PTY") : ahead("PTY");
    const temp = valid(seen("T1H")) ? seen("T1H") : ahead("TMP");
    gridWx.set(g, { wind, wave: wav ? Number(wav.fcstValue) : null, sky: skyState(pty, ahead("SKY"), temp) });
  });

  // 3. Sea temperature: buoys at beaches near any point; each point uses the nearest beach that reported one.
  const close = new Map(pts.map((p) => [p.point_id, p.sea === "I" ? [] : near(p)]));
  const nums = [...new Set([...close.values()].flatMap((l) => l.map((b) => b.n)))];
  const st = kst(Date.now() - 60 * 60e3);
  const searchTime = ymd(st) + hh(st) + "00";
  const sst = new Map<number, number>();
  await pool(nums, 8, async (n) => {
    const it = await call(BEACH, "getTwBuoyBeach", { beach_num: n, searchTime, numOfRows: 5 });
    const v = Number(it[0]?.tw);
    if (it.length && Number.isFinite(v) && v > -3 && v < 40) sst.set(n, v);
  });
  const withBeach = pts.map((p) => ({ ...p, beach_num: close.get(p.point_id)!.find((b) => sst.has(b.n))?.n ?? null }));

  const at = new Date().toISOString();
  const rows = withBeach.map((p) => {
    const w = gridWx.get(p.nx + "," + p.ny);
    const wave = w?.wave != null && w.wave >= 0 && w.wave < 20 ? w.wave : null;
    const wind = w?.wind != null && w.wind >= 0 && w.wind < 80 ? w.wind : null;
    return { point_id: p.point_id, lat: p.lat, lon: p.lon, sea: p.sea, nx: p.nx, ny: p.ny, beach_num: p.beach_num, wind, wave, sky: w?.sky ?? null, sst: p.beach_num ? sst.get(p.beach_num) ?? null : null, observed_at: at, updated_at: at };
  });
  const { error } = await db.from("point_weather").upsert(rows, { onConflict: "point_id", ignoreDuplicates: false });
  return Response.json({ ok: !error, error: error?.message, points: rows.length, grids: grids.length, beaches: nums.length, sst: sst.size, learned: todo.length });
});
