
const maxBodyBytes = 28 * 1024 * 1024;
const geminiUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent";
const encoder = new TextEncoder();

function authorized(received: string | null, expected: string | undefined) {
  if (!received || !expected || received.length !== expected.length) return false;
  const provided = encoder.encode(received);
  const secret = encoder.encode(expected);
  if (provided.length !== secret.length) return false;
  let difference = 0;
  for (let index = 0; index < secret.length; index++) {
    difference |= provided[index] ^ secret[index];
  }
  return difference === 0;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!authorized(request.headers.get("x-motionx-vision-token"), Deno.env.get("MOTIONX_VISION_RELAY_TOKEN"))) {
    return new Response(null, { status: 401 });
  }
  const apiKey = Deno.env.get("MOTIONX_VISION_KEY");
  if (!apiKey) return new Response(null, { status: 503 });
  if (!request.body || request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return new Response(null, { status: 415 });
  }
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > maxBodyBytes) {
    return new Response(null, { status: 413 });
  }

  let receivedBytes = 0;
  const limitedBody = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(bytes, controller) {
      receivedBytes += bytes.length;
      if (receivedBytes > maxBodyBytes) {
        controller.error(new RangeError("Vision request is too large"));
        return;
      }
      controller.enqueue(bytes);
    },
  }));
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-goog-api-key": apiKey,
  };
  if (contentLength) headers["content-length"] = contentLength;
  try {
    const upstream = await fetch(geminiUrl, {
      method: "POST",
      headers,
      body: limitedBody,
      redirect: "error",
      signal: AbortSignal.timeout(28_000),
    });
    if (!upstream.ok) {
      const error = (await upstream.json().catch(() => null))?.error;
      const providerStatus = typeof error?.status === "string" && /^[A-Z_]+$/.test(error.status) ? error.status : "UNKNOWN";
      const locationUnsupported = typeof error?.message === "string" && /user location is not supported/i.test(error.message);
      console.warn("Gemini vision request failed", upstream.status, providerStatus, locationUnsupported);
      return Response.json({ providerStatus, locationUnsupported }, { status: upstream.status });
    }
    return new Response(upstream.body, {
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  } catch {
    if (receivedBytes > maxBodyBytes) return new Response(null, { status: 413 });
    console.warn("Gemini vision connection failed");
    return new Response(null, { status: 502 });
  }
});
