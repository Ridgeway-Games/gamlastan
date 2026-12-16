/** Supplied scene art lives in content, registered by the pointer filename. */
const stills = import.meta.glob<{ url: string }>("../content/stills/*.asset.json", {
  eager: true,
  import: "default",
});

export function getStill(id: string | undefined): string | null {
  return id ? stills[`../content/stills/${id}.asset.json`]?.url ?? null : null;
}