import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import cover from "@/content/covers/gamla-stan-cover.png.asset.json";
import copy from "@/content/ui.json";

function Home() {
  return (
    <main className="cover-home">
      <Link to="/play" className="cover-entry" aria-label={copy.openGame}>
        <img className="cover-art" src={cover.url} alt={copy.coverAlt} width={1254} height={1254} fetchPriority="high" draggable={false} />
        <p className="cover-tagline">{copy.tagline}</p>
      </Link>
    </main>
  );
}

export const Route = createFileRoute("/")({
  // Preserve existing debug bookmarks while the home page becomes the cover.
  validateSearch: (search: Record<string, unknown>): { debug?: 1 } =>
    search["debug"] === 1 || search["debug"] === "1" ? { debug: 1 } : {},
  beforeLoad: ({ search }) => {
    if (search.debug === 1) throw redirect({ to: "/play", search: { debug: 1 } });
  },
  head: () => ({
    meta: [
      { title: copy.title },
      { name: "description", content: copy.tagline },
      { property: "og:title", content: copy.title },
      { property: "og:description", content: copy.tagline },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});
