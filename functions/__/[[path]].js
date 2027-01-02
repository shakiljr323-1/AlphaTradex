export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  if (!path.startsWith("/__/auth") && !path.startsWith("/__/firebase")) {
    return context.next();
  }

  const projectId =
    (env && typeof env.FIREBASE_PROJECT_ID === "string" && env.FIREBASE_PROJECT_ID.trim()) ||
    "shining-matrix-wbvhw";
  const targetUrl = new URL(path + url.search, `https://${projectId}.firebaseapp.com`);

  const proxyHeaders = new Headers(request.headers);
  proxyHeaders.set("X-Forwarded-Host", url.hostname);
  proxyHeaders.delete("host");
  proxyHeaders.delete("cf-connecting-ip");
  proxyHeaders.delete("cf-ipcountry");
  proxyHeaders.delete("cf-ray");
  proxyHeaders.delete("cf-visitor");

  const init = {
    method: request.method,
    headers: proxyHeaders,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
  }

  try {
    const upstream = await fetch(targetUrl.toString(), init);
    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete("content-encoding");
    responseHeaders.delete("content-length");
    responseHeaders.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    if (path === "/__/auth/handler" || path === "/__/auth/iframe") {
      responseHeaders.set("Cache-Control", "no-store");
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (proxyErr) {
    console.error("Pages auth proxy error:", proxyErr);
    return new Response("Authentication proxy could not reach upstream handler.", {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
