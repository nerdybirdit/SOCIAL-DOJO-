const COMFY_URL = "http://127.0.0.1:8188";
const CHECKPOINT = "v1-5-pruned-emaonly.safetensors";
const MEDIA_DIR = Deno.env.get("SOCIAL_DOJO_MEDIA_DIR") || "public/nb-media";
const MEDIA_PATH = /^\/nb-media\/([0-9a-f-]{36}\.(?:png|jpg|webp|gif|mp4|mov|webm))$/i;

async function comfy(path, payload?) {
  let response;
  try {
    response = await fetch(COMFY_URL + path, {
      method: payload ? "POST" : "GET",
      headers: payload ? { "Content-Type": "application/json" } : {},
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error("Start ComfyUI at http://127.0.0.1:8188 and try again.");
  }
  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw new Error(details.error?.message || `ComfyUI returned HTTP ${response.status}. Check that ${CHECKPOINT} is installed.`);
  }
  return response;
}

export async function queueLocalMedia(prompt, video, quality = "fast") {
  const fast = !video && quality !== "standard";
  const workflow = {
    "1": { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: CHECKPOINT } },
    "2": { class_type: "CLIPTextEncode", inputs: { clip: ["1", 1], text: prompt } },
    "3": { class_type: "CLIPTextEncode", inputs: { clip: ["1", 1], text: "text, watermark, logo, blurry, low quality, malformed hands" } },
    "4": { class_type: "EmptyLatentImage", inputs: { width: video ? 384 : fast ? 384 : 512, height: video ? 640 : fast ? 384 : 512, batch_size: 1 } },
    "5": { class_type: "KSampler", inputs: { seed: crypto.getRandomValues(new Uint32Array(1))[0], steps: fast ? 8 : 20, cfg: 7, sampler_name: "euler", scheduler: "normal", denoise: 1, model: ["1", 0], positive: ["2", 0], negative: ["3", 0], latent_image: ["4", 0] } },
    "6": { class_type: "VAEDecode", inputs: { samples: ["5", 0], vae: ["1", 2] } },
    "7": { class_type: "SaveImage", inputs: { filename_prefix: "nerdy_bird", images: ["6", 0] } },
  };
  const job = await (await comfy("/prompt", { prompt: workflow })).json();
  if (!job.prompt_id) throw new Error("ComfyUI did not accept the image request.");
  return { request_id: job.prompt_id, local: true };
}

export async function getLocalMedia(id, video) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error("Invalid ComfyUI request ID.");
  }
  const filename = `${id}.${video ? "mp4" : "png"}`;
  const path = `${MEDIA_DIR}/${filename}`;
  try {
    await Deno.stat(path);
    return { url: `/nb-media/${filename}` };
  } catch (error) {
    if (!(error instanceof Deno.errors.NotFound)) throw error;
  }
  const history = (await (await comfy(`/history/${id}`)).json())[id];
  const image = history?.outputs?.["7"]?.images?.[0];
  if (!image) {
    if (history?.status?.status_str === "error") throw new Error("ComfyUI failed. Check its console for model or memory errors.");
    return { status: "processing" };
  }
  const query = new URLSearchParams({ filename: image.filename, subfolder: image.subfolder || "", type: "output" });
  const bytes = new Uint8Array(await (await comfy(`/view?${query}`)).arrayBuffer());
  await Deno.mkdir(MEDIA_DIR, { recursive: true });
  if (!video) {
    await Deno.writeFile(path, bytes);
  } else {
    const input = await Deno.makeTempFile({ suffix: ".png" });
    const output = await Deno.makeTempFile({ suffix: ".mp4" });
    try {
      await Deno.writeFile(input, bytes);
      const result = await new Deno.Command("ffmpeg", {
        args: ["-y", "-loglevel", "error", "-i", input, "-vf",
          "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='min(zoom+0.0007,1.16)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=180:s=720x1280:fps=30,drawbox=y=0:w=iw:h=8:color=0xFFC61A:t=fill,drawbox=y=ih-8:w=iw:h=8:color=0xA855F7:t=fill",
          "-frames:v", "180", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output],
        stderr: "piped",
      }).output();
      if (!result.success) throw new Error("FFmpeg could not render the TikTok video.");
      await Deno.copyFile(output, path);
    } finally {
      await Promise.allSettled([Deno.remove(input), Deno.remove(output)]);
    }
  }
  return { url: `/nb-media/${filename}` };
}


async function gifToVideo(encoded) {
  if (typeof encoded !== "string" || encoded.length > 4 * Math.ceil((4 * 1024 * 1024) / 3)) {
    throw new Error("Choose a GIF smaller than 4 MB.");
  }
  const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  const signature = new TextDecoder().decode(bytes.subarray(0, 6));
  if (!["GIF87a", "GIF89a"].includes(signature)) throw new Error("The uploaded file is not a GIF.");
  const input = await Deno.makeTempFile({ suffix: ".gif" });
  const output = await Deno.makeTempFile({ suffix: ".mp4" });
  const filename = `${crypto.randomUUID()}.mp4`;
  try {
    await Deno.writeFile(input, bytes);
    const result = await new Deno.Command("ffmpeg", {
      args: ["-y", "-loglevel", "error", "-threads", "2", "-ignore_loop", "1", "-stream_loop", "-1", "-i", input,
        "-t", "6", "-an", "-vf",
        "scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:1280:(ow-iw)/2:(oh-ih)/2:0x09090B,setsar=1,fps=30",
        "-c:v", "libx264", "-threads", "2", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output],
      stderr: "piped",
      signal: AbortSignal.timeout(45000),
    }).output();
    if (!result.success) throw new Error("FFmpeg could not convert the GIF. Try a smaller animation.");
    await Deno.mkdir(MEDIA_DIR, { recursive: true });
    await Deno.copyFile(output, `${MEDIA_DIR}/${filename}`);
    return { url: `/nb-media/${filename}` };
  } finally {
    await Promise.allSettled([Deno.remove(input), Deno.remove(output)]);
  }
}

Deno.serve({ hostname: "127.0.0.1", port: Number(Deno.env.get("NB_MEDIA_PORT")) || 8191 }, async (req) => {
  if (req.headers.has("Origin")) return new Response(null, { status: 403 });
  const url = new URL(req.url);
  try {
    if (req.method === "GET" && url.pathname === "/health") return Response.json({ ok: true });
    if (req.method === "POST" && url.pathname === "/convert-gif") {
      if (Number(req.headers.get("Content-Length")) > 6_000_000) return new Response(null, { status: 413 });
      const body = await req.json();
      return Response.json(await gifToVideo(body.gif));
    }
    if (req.method === "POST" && url.pathname === "/store-image") {
      const body = await req.json();
      if (typeof body.image !== "string" || body.image.length > 12_000_000) throw new Error("Generated image is too large.");
      const bytes = Uint8Array.from(atob(body.image), (char) => char.charCodeAt(0));
      const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
      if (!jpg && !png) throw new Error("The provider returned an unsupported image.");
      const name = crypto.randomUUID() + (jpg ? ".jpg" : ".png");
      await Deno.mkdir(MEDIA_DIR, { recursive: true });
      await Deno.writeFile(MEDIA_DIR + "/" + name, bytes, { createNew: true });
      return Response.json({ url: "/nb-media/" + name });
    }
    if (req.method === "POST" && url.pathname === "/generate") {
      const body = await req.json();
      const prompt = String(body.prompt || "").trim().slice(0, 4000);
      if (!prompt) return Response.json({ error: "Missing media prompt." }, { status: 400 });
      return Response.json(await queueLocalMedia(prompt, body.video === true, body.quality));
    }
    if (req.method === "GET" && url.pathname.startsWith("/job/")) {
      return Response.json(await getLocalMedia(url.pathname.slice(5), url.searchParams.get("video") === "1"));
    }
    const file = MEDIA_PATH.exec(url.pathname)?.[1];
    if (req.method === "GET" && file) {
      const bytes = await Deno.readFile(`${MEDIA_DIR}/${file}`);
      return new Response(bytes, { headers: { "Content-Type": { png: "image/png", jpg: "image/jpeg", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm" }[file.split(".").pop()] } });
    }
    return new Response(null, { status: 404 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 502 });
  }
});
