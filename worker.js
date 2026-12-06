const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  }
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") {
        return json({ ok: false, error: "Method not allowed" }, 405);
      }

      try {
        const row = await env.DB.prepare("SELECT 1 AS connected").first();
        const database = row?.connected === 1;

        return json({
          ok: database,
          service: "Fileit",
          database: database ? "connected" : "unavailable",
          checkedAt: new Date().toISOString()
        }, database ? 200 : 503);
      } catch (error) {
        console.error(JSON.stringify({
          event: "fileit_database_health_check_failed",
          message: error instanceof Error ? error.message : "Unknown database error"
        }));
        return json({
          ok: false,
          service: "Fileit",
          database: "unavailable",
          error: "Database health check failed"
        }, 503);
      }
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ ok: false, error: "API route not found" }, 404);
    }

    return env.ASSETS.fetch(request);
  }
};
