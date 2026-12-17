import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const URL = Deno.env.get("SUPABASE_URL") ?? "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const fail = (error, status = 400) => json({ ok: false, error }, status);
const trim = (v) => typeof v === "string" ? v.trim() : "";
const norm = (v) => trim(v).toLowerCase();
const uuid = (v) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const selectCols = "id,pantalla_id,tipo,vnnox_player_id,vnnox_sn";
const options = { auth: { autoRefreshToken: false, persistSession: false } };

function remoteDevice(p) {
  const status = p.onlineStatus === null || p.onlineStatus === undefined || p.onlineStatus === "" ? null : Number(p.onlineStatus);
  return {
    playerId: trim(p.playerId), name: trim(p.name), sn: trim(p.sn),
    playerType: p.playerType ?? null, version: trim(p.version), ip: trim(p.ip),
    onlineStatus: Number.isInteger(status) ? status : null,
  };
}
function assignedElsewhere(device, links, screenId) {
  return links.some(p => p.pantalla_id !== screenId &&
    (norm(p.vnnox_player_id) === norm(device.playerId) ||
      (norm(device.sn) && norm(p.vnnox_sn) === norm(device.sn))));
}
function availableDevices(rows, links, screenId, current) {
  const normalized = rows.map(remoteDevice);
  return normalized.filter(p =>
    p.playerId && p.sn &&
    normalized.filter(other => norm(other.playerId) === norm(p.playerId)).length === 1 &&
    normalized.filter(other => norm(other.sn) === norm(p.sn)).length === 1 &&
    !assignedElsewhere(p, links, screenId) &&
    !(current?.vnnox_player_id && norm(current.vnnox_player_id) === norm(p.playerId))
  );
}
async function getRemote(token) {
  // Reuses the existing authenticated VNNOX endpoint. No VNNOX credentials are copied.
  const response = await fetch(URL + "/functions/v1/vnnox-api?action=players", {
    headers: { Authorization: "Bearer " + token, apikey: ANON },
    cache: "no-store",
  });
  const payload = await response.json();
  if (!response.ok || payload?.ok !== true || !Array.isArray(payload.players)) {
    throw new Error("No se pudo consultar el catálogo de VNNOX.");
  }
  return payload.players;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (!["GET", "POST"].includes(req.method)) return fail("Método no permitido.", 405);
  if (!URL || !ANON || !SERVICE) return fail("Configuración del servidor no disponible.", 503);
  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return fail("Iniciá sesión nuevamente.", 401);
    const client = createClient(URL, ANON, {
      ...options, global: { headers: { Authorization: "Bearer " + token } },
    });
    const { data: userData, error: userError } = await client.auth.getUser(token);
    if (userError || !userData?.user) return fail("Sesión inválida o vencida.", 401);
    const service = createClient(URL, SERVICE, options);
    const { data: profile, error: profileError } = await service.from("usuarios")
      .select("activo,rol,es_superadmin").eq("id", userData.user.id).maybeSingle();
    if (profileError || !profile?.activo || profile.es_superadmin !== true || profile.rol !== "administrador") {
      return fail("Solo un superadministrador puede vincular o reemplazar un Taurus.", 403);
    }
    const screenId = new globalThis.URL(req.url).searchParams.get("screenId");
    if (!uuid(screenId)) return fail("Pantalla inválida.");
    const { data: screen, error: screenError } = await client.from("pantallas")
      .select("id,nombre,activo").eq("id", screenId).maybeSingle();
    if (screenError || !screen?.activo) return fail("Pantalla inexistente, inactiva o sin acceso.", 403);
    const { data: current, error: currentError } = await service.from("players")
      .select(selectCols).eq("pantalla_id", screenId).maybeSingle();
    if (currentError) return fail("No se pudo verificar la vinculación actual.", 503);
    if (current && current.tipo !== "novastar_taurus") {
      return fail("La pantalla utiliza Windows o Raspberry Pi. No se modificó ese reproductor.", 409);
    }
    // A pending six-digit code could otherwise be redeemed after binding a Taurus.
    const { count: pending, error: pendingError } = await service.from("player_vinculaciones")
      .select("id", { count: "exact", head: true })
      .eq("pantalla_id", screenId).eq("usado", false).gt("expira_en", new Date().toISOString());
    if (pendingError) return fail("No se pudo verificar si hay códigos pendientes.", 503);
    if (pending) return fail("Hay un código de vinculación de seis dígitos activo. Esperá a que venza y volvé a intentar.", 409);

    let body = null;
    if (req.method === "POST") {
      try { body = await req.json(); } catch { return fail("Solicitud inválida."); }
      if (!body || !trim(body.playerId) || !trim(body.sn) ||
        !Object.hasOwn(body, "expectedLocalId") || !Object.hasOwn(body, "expectedRemoteId")) {
        return fail("Faltan datos de vinculación.");
      }
      if ((current?.id ?? null) !== body.expectedLocalId ||
          (current?.vnnox_player_id ?? null) !== body.expectedRemoteId) {
        return fail("La vinculación cambió mientras estaba abierta. Volvé a cargar la pantalla.", 409);
      }
    }
    let remote;
    try { remote = await getRemote(token); }
    catch { return fail("No se pudo consultar VNNOX. Intentá nuevamente sin modificar la pantalla.", 502); }
    const { data: links, error: linksError } = await service.from("players")
      .select("pantalla_id,vnnox_player_id,vnnox_sn");
    if (linksError) return fail("No se pudo verificar la disponibilidad de los reproductores.", 503);
    const candidates = availableDevices(remote, links ?? [], screenId, current);
    if (req.method === "GET") {
      return json({
        ok: true,
        screen: { id: screen.id, name: screen.nombre },
        current: current ? { id: current.id, playerId: current.vnnox_player_id, sn: current.vnnox_sn } : null,
        candidates: candidates.map(({ ip, ...safe }) => safe),
      });
    }
    const selected = candidates.find(p => p.playerId === body.playerId && p.sn === body.sn);
    if (!selected) return fail("El equipo no está disponible, ya está asignado o sus datos cambiaron en VNNOX.", 409);
    const now = new Date().toISOString();
    const payload = {
      tipo: "novastar_taurus",
      proveedor: "vnnox",
      vnnox_player_id: selected.playerId,
      vnnox_sn: selected.sn,
      vnnox_version: selected.version || null,
      vnnox_ip: selected.ip || null,
      vnnox_online_status: selected.onlineStatus,
      version_player: selected.version || null,
      estado: selected.onlineStatus === 1 ? "online" : "offline",
      ultima_conexion: null,
      ultima_sincronizacion: null,
      actualizado_en: now,
    };
    let result;
    if (current) {
      let update = service.from("players").update(payload).eq("id", current.id)
        .eq("pantalla_id", screenId).eq("tipo", "novastar_taurus");
      update = current.vnnox_player_id === null
        ? update.is("vnnox_player_id", null)
        : update.eq("vnnox_player_id", current.vnnox_player_id);
      result = await update.select(selectCols).maybeSingle();
    } else {
      result = await service.from("players").insert({ pantalla_id: screenId, ...payload })
        .select(selectCols).single();
    }
    if (result.error?.code === "23505" || (!result.error && !result.data)) {
      return fail("Otra vinculación cambió o el equipo ya está asignado. Actualizá el listado.", 409);
    }
    if (result.error || !result.data) {
      console.error("taurus-binding write error:", result.error?.code ?? "empty");
      return fail("No se confirmó la vinculación en la base de datos.", 503);
    }
    return json({
      ok: true, replaced: Boolean(current?.vnnox_player_id),
      player: { playerId: result.data.vnnox_player_id, sn: result.data.vnnox_sn, name: selected.name },
    });
  } catch (error) {
    console.error("taurus-binding:", error instanceof Error ? error.name : "unknown");
    return fail("No se pudo completar la operación.", 500);
  }
});
