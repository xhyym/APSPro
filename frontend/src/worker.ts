const PROXY_PREFIXES = ["/api/", "/media/"];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const upstream = (env.API_UPSTREAM || "").replace(/\/$/, "");
    if (upstream && PROXY_PREFIXES.some((p) => url.pathname.startsWith(p))) {
      return proxyToUpstream(request, url, upstream);
    }
    return env.ASSETS.fetch(request);
  },
};

/**
 * 将 /api/* 与 /media/* 原样转发到后端，让浏览器只与 Worker 同源通信，
 * 避免 https 页面直接请求 http 后端被当作 mixed content 拦截。
 */
async function proxyToUpstream(request: Request, url: URL, upstreamBase: string): Promise<Response> {
  const upstream = new URL(url.pathname + url.search, upstreamBase);

  const headers = new Headers(request.headers);
  // 这些头由运行时按目标重新生成，沿用浏览器的值会导致上游校验失败
  headers.delete("host");
  headers.delete("cookie");
  headers.delete("content-length");
  headers.set("X-Forwarded-Host", url.host);
  headers.set("X-Forwarded-Proto", "https");
  headers.set("X-Forwarded-For", request.headers.get("cf-connecting-ip") || "");

  const init: RequestInit = {
    method: request.method,
    headers,
    // GET/HEAD 不能带 body
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
    redirect: "manual",
  };

  try {
    const upstreamRes = await fetch(upstream.toString(), init);

    const resHeaders = new Headers(upstreamRes.headers);
    // 同源响应不再需要 CORS 头，保留反而会在预检时与浏览器规则冲突
    resHeaders.delete("access-control-allow-origin");
    resHeaders.delete("access-control-allow-credentials");
    resHeaders.delete("access-control-allow-methods");
    resHeaders.delete("access-control-allow-headers");
    resHeaders.delete("access-control-expose-headers");
    resHeaders.delete("access-control-max-age");

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: resHeaders,
    });
  } catch (err) {
    return Response.json(
      { detail: `后端不可达: ${err instanceof Error ? err.message : String(err)}` },
      { status: 502 }
    );
  }
}
