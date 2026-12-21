import { useEffect } from "react";
import { api, mediaUrl, toMaxQualityAvatarUrl } from "@/shared/api";
import {
  freshFor,
  revalidateResource,
  useCachedResource,
} from "@/shared/cache/useCachedResource";
import { useSessionOwner } from "@/features/home/hooks/sessionAwareLoad";
import type { LibraryItemViewModel } from "../types";

export type EntityType = "album" | "artist" | "playlist";

const EMPTY_ITEMS: LibraryItemViewModel[] = [];
const SAVED_ITEMS_POLICY = { isFresh: freshFor(5 * 60_000) };

async function loadSavedItems(
  type: EntityType,
): Promise<LibraryItemViewModel[]> {
  const collectionType =
    type === "album" ? "albums" : type === "artist" ? "artists" : "playlists";
  const response = await api.listSavedCollections(collectionType);
  return response.items.flatMap((entry: any) => {
    // Current saved-collection entries are { id, snapshot, savedAt }; the
    // v0.2.11 server returned { [type]: {...}, savedAt }. Support both,
    // and skip entries with no usable snapshot instead of failing the list.
    const value = entry.snapshot
      ? { ...entry.snapshot, id: entry.id }
      : entry[type];
    if (!value?.id) return [];
    const rawCover = value.cover ? mediaUrl(value.cover.url) : "";
    const cover =
      type === "artist" ? toMaxQualityAvatarUrl(rawCover) : rawCover;
    return [
      {
        id: value.id,
        title: type === "artist" ? value.name : value.title,
        subtitle:
          type === "artist"
            ? "Artist"
            : type === "playlist"
              ? value.author ||
                (value.trackCount ? `${value.trackCount} tracks` : "Playlist")
              : [
                  value.year,
                  Array.isArray(value.artists)
                    ? value.artists.map((a: any) => a?.name).filter(Boolean).join(", ")
                    : undefined,
                  value.trackCount ? `${value.trackCount} tracks` : undefined,
                ]
                  .filter(Boolean)
                  .join(" • "),
        imageUrl: cover,
        kind: type,
        href:
          type === "artist"
            ? `/artist?id=${encodeURIComponent(value.id)}`
            : type === "playlist"
              ? `/collection?type=playlist&id=${encodeURIComponent(value.id)}`
              : `/collection?type=album&id=${encodeURIComponent(value.id)}`,
        addedAt: entry.savedAt,
        trackCount: value.trackCount,
        isOwned: false,
      },
    ];
  });
}

export function useExternalItems(type: EntityType) {
  const owner = useSessionOwner();
  const key = `library:saved:${type}:${owner}`;
  const { data, isLoading } = useCachedResource(
    key,
    () => loadSavedItems(type),
    SAVED_ITEMS_POLICY,
  );

  useEffect(() => {
    const refresh = () =>
      void revalidateResource(key, () => loadSavedItems(type), { force: true });
    window.addEventListener("library:changed", refresh);
    return () => window.removeEventListener("library:changed", refresh);
  }, [key, type]);

  return { data: data ?? EMPTY_ITEMS, isLoading };
}
