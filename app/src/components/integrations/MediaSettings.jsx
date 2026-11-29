import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { callFn, generatePostMedia } from "@/lib/studio";

export default function MediaSettings({ status, onChanged }) {
  const [provider, setProvider] = useState(status?.provider || "local");
  const [quality, setQuality] = useState(status?.quality || "fast");
  const [account, setAccount] = useState(status?.account_id || "");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");

  async function save() {
    setBusy("save"); setError(""); setMessage("");
    try {
      await callFn("nbIntegrations", { action: "save_media", provider, quality, account_id: account.trim(), api_key: key.trim() || undefined });
      setKey(""); setMessage("Artwork provider saved."); onChanged();
    } catch (err) { setError(err.message); } finally { setBusy(""); }
  }

  async function testImage() {
    setBusy("test"); setError(""); setPreview("");
    try {
      const media = await generatePostMedia({ platform: "facebook", artwork_concept: "A neat work desk in natural daylight, one plant and a laptop, no text" });
      setPreview(media.url);
    } catch (err) { setError(err.message); } finally { setBusy(""); }
  }

  async function disconnect(action) {
    setBusy("disconnect"); setError("");
    try { await callFn("nbIntegrations", { action }); onChanged(); }
    catch (err) { setError(err.message); } finally { setBusy(""); }
  }

  return <section className="space-y-3 rounded-lg border border-border p-4">
    <h2 className="font-heading text-sm font-semibold">Artwork integrations</h2>
    <p className="text-sm text-muted-foreground">Select the service used when you explicitly generate artwork. Uploaded photos and videos can be used in Approval Queue.</p>
    <label className="block text-sm">Photo provider
      <select className="mt-1 block w-full rounded-md border border-border bg-background p-2" value={provider} onChange={(event) => setProvider(event.target.value)} disabled={Boolean(busy)}>
        <option value="local">Local ComfyUI - no API charges</option>
        <option value="cloudflare">Cloudflare FLUX Schnell - free daily allocation</option>
        <option value="fal">fal FLUX Schnell - paid API credits</option>
      </select>
    </label>
    {provider === "local" && <label className="block text-sm">Local quality
      <select className="mt-1 block w-full rounded-md border border-border bg-background p-2" value={quality} onChange={(event) => setQuality(event.target.value)} disabled={Boolean(busy)}>
        <option value="fast">Fast draft - 384px, 8 steps</option>
        <option value="standard">Standard - 512px, 20 steps</option>
      </select>
      <span className="text-xs text-muted-foreground">Fast draft reduces detail to finish sooner on this PC. CPU generation can still take time.</span>
    </label>}
    {provider === "cloudflare" && <>
      <p className="text-xs text-muted-foreground">Uses the 4-step FLUX Schnell model. Enter an Account ID and a token with Workers AI permission. The Workers Free plan has a daily quota; paid accounts may bill beyond their allocation.</p>
      <Input aria-label="Cloudflare artwork Account ID" placeholder="Cloudflare Account ID" value={account} onChange={(event) => setAccount(event.target.value)} />
    </>}
    {provider !== "local" && <label className="block text-sm">{provider === "fal" ? "fal API key" : "Cloudflare artwork API token"}
      <Input type="password" autoComplete="off" placeholder={(provider === "fal" ? status?.has_fal_key : status?.has_cloudflare_key) ? "Leave blank to keep saved key" : "Enter your own API key"} value={key} onChange={(event) => setKey(event.target.value)} />
    </label>}
    <p className="text-xs text-muted-foreground">Cloudflare generates photos. Local ComfyUI or fal handles video depending on the selected service. Free API availability and speed depend on the provider.</p>
    <div className="flex flex-wrap gap-2">
      <Button onClick={save} disabled={Boolean(busy) || !status}>{busy === "save" ? "Saving..." : "Save artwork provider"}</Button>
      <Button variant="outline" onClick={testImage} disabled={Boolean(busy) || !status || provider !== status.provider}>{busy === "test" ? "Generating test picture..." : "Generate test picture"}</Button>
      {status?.has_cloudflare_key && <Button variant="ghost" disabled={Boolean(busy)} onClick={() => disconnect("remove_cloudflare_media")}>Disconnect Cloudflare artwork</Button>}
      {status?.has_fal_key && <Button variant="ghost" disabled={Boolean(busy)} onClick={() => disconnect("remove_fal_media")}>Disconnect fal artwork</Button>}
    </div>
    <p className="text-xs text-muted-foreground">A test picture uses one generation from the selected provider. Saving a key alone does not generate an image.</p>
    {message && <p className="text-sm text-emerald-300">{message}</p>}
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    {preview && <img src={preview} alt="Artwork integration test" className="max-h-64 rounded-lg object-contain" />}
  </section>;
}
