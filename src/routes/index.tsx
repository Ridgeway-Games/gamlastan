import { createFileRoute } from "@tanstack/react-router";
import { GameScreen } from "@/components/game/GameScreen";

function Game() {
  const { debug } = Route.useSearch();
  return <GameScreen debug={debug === 1} />;
}

export const Route = createFileRoute("/")({
  // ?debug=1 shows the debug panel.
  validateSearch: (search: Record<string, unknown>): { debug?: 1 } =>
    search["debug"] === 1 || search["debug"] === "1" ? { debug: 1 } : {},
  head: () => ({
    meta: [
      { title: "Gamla Stan — Chapter 1" },
      { name: "description", content: "A retro pixel-art noir detective game set in Stockholm's old town." },
      { property: "og:title", content: "Gamla Stan — Chapter 1" },
      { property: "og:description", content: "A retro pixel-art noir detective game set in Stockholm's old town." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Game,
});
