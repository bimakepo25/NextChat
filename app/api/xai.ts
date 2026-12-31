import { getServerSideConfig } from "@/app/config/server";
import {
  XAI_BASE_URL,
  ApiPath,
  ModelProvider,
  ServiceProvider,
} from "@/app/constant";
import { prettyObject } from "@/app/utils/format";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/app/api/auth";
import { isModelNotavailableInServer } from "@/app/utils/model";

const serverConfig = getServerSideConfig();

export async function handle(
  req: NextRequest,
  { params }: { params: { path: string[] } },
) {
  console.log("[XAI Route] params ", params);

  if (req.method === "OPTIONS") {
    return NextResponse.json({ body: "OK" }, { status: 200 });
  }

  const authResult = auth(req, ModelProvider.XAI);
  if (authResult.error) {
    return NextResponse.json(authResult, {
      status: 401,
    });
  }

  try {
    const response = await request(req);
    return response;
  } catch (e) {
    console.error("[XAI] ", e);
    return NextResponse.json(prettyObject(e));
  }
}

async function request(req: NextRequest) {
  const controller = new AbortController();

  // alibaba use base url or just remove the path
  let path = `${req.nextUrl.pathname}`.replaceAll(ApiPath.XAI, "");

  let baseUrl = serverConfig.xaiUrl || XAI_BASE_URL;

  if (!baseUrl.startsWith("http")) {
    baseUrl = `https://${baseUrl}`;
  }

  if (baseUrl.endsWith("/")) {
    baseUrl = baseUrl.slice(0, -1);
  }

  console.log("[Proxy] ", path);
  console.log("[Base Url]", baseUrl);

  const timeoutId = setTimeout(
    () => {
      controller.abort();
    },
    10 * 60 * 1000,
  );

  const fetchUrl = `${baseUrl}${path}`;
  const fetchOptions: RequestInit = {
    headers: {
      "Content-Type": "application/json",
      Authorization: req.headers.get("Authorization") ?? "",
    },
    method: req.method,
    body: req.body,
    redirect: "manual",
    // @ts-ignore
    duplex: "half",
    signal: controller.signal,
  };

  // #1815 try to refuse some request to some models
  if (serverConfig.customModels && req.body) {
    try {
      const clonedBody = await req.text();
      fetchOptions.body = clonedBody;

      const jsonBody = JSON.parse(clonedBody) as { model?: string };

      // not undefined and is false
      if (
        isModelNotavailableInServer(
          serverConfig.customModels,
          jsonBody?.model as string,
          ServiceProvider.XAI as string,
        )
      ) {
        return NextResponse.json(
          {
            error: true,
            message: `you are not allowed to use ${jsonBody?.model} model`,
          },
          {
            status: 403,
          },
        );
      }
    } catch (e) {
      console.error(`[XAI] filter`, e);
    }
  }
  // Generate gambar: model FLUX di Cloudflare Workers AI (slot XAI di fork ini).
  // Panggil endpoint /ai/run/<model>, kembalikan gambar sebagai markdown di chat.
  try {
    const bodyText =
      typeof fetchOptions.body === "string" ? fetchOptions.body : "";
    const jsonBody = bodyText ? JSON.parse(bodyText) : {};
    const model: string = jsonBody?.model ?? "";
    if (model.includes("flux") || model === "flow-bridge") {
      const messages = jsonBody?.messages ?? [];
      const lastUser = [...messages].reverse().find((m: any) => m.role === "user");
      const prompt =
        typeof lastUser?.content === "string"
          ? lastUser.content
          : (lastUser?.content ?? [])
              .filter((c: any) => c.type === "text")
              .map((c: any) => c.text)
              .join(" ");
      const isFlow = model === "flow-bridge";
      const bridgeUrl = process.env.FLOW_BRIDGE_URL;
      if (isFlow && !bridgeUrl) {
        return NextResponse.json(
          { error: true, message: "Jembatan Flow belum terhubung. Jalankan flow-bridge di PC lalu set FLOW_BRIDGE_URL dan FLOW_BRIDGE_TOKEN di Vercel." },
          { status: 503 },
        );
      }
      const runBase = baseUrl.replace(/\/v1$/, "");
      const cfRes = isFlow
        ? await fetch(`${bridgeUrl!.replace(/\/$/, "")}/generate`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${process.env.FLOW_BRIDGE_TOKEN ?? ""}`,
            },
            body: JSON.stringify({ prompt }),
            signal: controller.signal,
          })
        : await fetch(`${runBase}/run/${model}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${serverConfig.xaiApiKey}`,
            },
            body: JSON.stringify({ prompt, steps: 4 }),
            signal: controller.signal,
          });
      if (!cfRes.ok) {
        const errText = await cfRes.text();
        return NextResponse.json(
          { error: true, message: `${isFlow ? "Flow bridge" : "Cloudflare"} image error ${cfRes.status}: ${errText.slice(0, 300)}` },
          { status: cfRes.status },
        );
      }
      const ct = cfRes.headers.get("content-type") ?? "";
      let b64 = "";
      if (ct.includes("application/json")) {
        const data: any = await cfRes.json();
        b64 = data?.result?.image ?? data?.image ?? "";
      } else {
        const buf = Buffer.from(await cfRes.arrayBuffer());
        b64 = buf.toString("base64");
      }
      if (!b64) {
        return NextResponse.json(
          { error: true, message: "Cloudflare tidak mengembalikan gambar" },
          { status: 502 },
        );
      }
      const content = `![Hasil gambar](data:image/png;base64,${b64})\n\nPrompt: ${prompt}`;
      const sse =
        `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n` +
        `data: [DONE]\n\n`;
      return new Response(sse, {
        headers: { "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" },
      });
    }
  } catch (e) {
    console.error("[XAI image]", e);
    return NextResponse.json(prettyObject(e), { status: 500 });
  }
  try {
    const res = await fetch(fetchUrl, fetchOptions);

    // to prevent browser prompt for credentials
    const newHeaders = new Headers(res.headers);
    newHeaders.delete("www-authenticate");
    // to disable nginx buffering
    newHeaders.set("X-Accel-Buffering", "no");

    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: newHeaders,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
