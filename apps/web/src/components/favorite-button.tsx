import { cn } from "../lib/cn";
import { useFavoriteShops, type FavoriteShop } from "../lib/favorites";
import { HeartIcon } from "./icons";

export function FavoriteButton({
  shop,
  className,
  size = 16,
}: {
  shop: FavoriteShop;
  className?: string;
  size?: number;
}) {
  const { isFavorite, toggle } = useFavoriteShops();
  const saved = isFavorite(shop.slug);

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={
        saved
          ? `Remove ${shop.name} from favourites`
          : `Save ${shop.name} to favourites`
      }
      title={saved ? "Remove from favourites" : "Save to favourites"}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggle({ id: shop.id, slug: shop.slug, name: shop.name });
      }}
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border backdrop-blur transition",
        saved
          ? "border-danger-500/30 bg-danger-50 text-danger-600"
          : "border-ink-200 bg-paper/85 text-ink-400 hover:border-ink-300 hover:text-ink-700",
        className,
      )}
    >
      <HeartIcon size={size} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
