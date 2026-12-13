"use client";

import { PRODUCT_COLORS, colorSwatch } from "@bismillah/shared";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { postAdminImage } from "@/lib/admin-image";

type GalleryImage = { id: string; src: string; color: string | null };

const ALL = "__all__";
const PALETTE = PRODUCT_COLORS.map((color) => color.name);

export function ProductGalleryEditor({
  productId,
  productName,
  colors,
  initial,
}: {
  productId: string;
  productName: string;
  colors: string[];
  initial: GalleryImage[];
}) {
  const router = useRouter();
  const [images, setImages] = useState(initial);
  const [filter, setFilter] = useState(ALL);
  const assignable = useMemo(() => {
    const extra = colors.filter((name) => !PALETTE.includes(name as (typeof PALETTE)[number]));
    return extra.length ? [...PALETTE, ...extra] : PALETTE;
  }, [colors]);

  useEffect(() => {
    setImages(initial);
  }, [initial]);

  useEffect(() => {
    if (filter !== ALL && filter !== "" && !assignable.includes(filter)) {
      setFilter(ALL);
    }
  }, [assignable, filter]);
  const [pending, setPending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const visible = useMemo(() => {
    if (filter === ALL) return images;
    if (filter === "") return images.filter((item) => !item.color);
    return images.filter((item) => item.color === filter);
  }, [filter, images]);

  async function onAdd(file: File | undefined) {
    if (!file) return;
    setPending(true);
    setError(null);
    setOk(null);
    try {
      const color = filter !== ALL && filter ? filter : undefined;
      const data = await postAdminImage(`/admin/api/products/${productId}/image`, file, {
        color,
      });
      setImages((current) => [
        ...current,
        { id: data.mediaId || data.url, src: data.src, color: color ?? null },
      ]);
      setOk(color ? `${color} photo added.` : "Cover photo added. Tap a colour under it to assign.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo upload failed.");
    } finally {
      setPending(false);
    }
  }

  async function onRemove(mediaId: string) {
    if (!window.confirm(`Remove this photo from “${productName}”? Others stay.`)) return;
    setPending(true);
    setError(null);
    setOk(null);
    try {
      const res = await fetch(
        `/admin/api/products/${productId}/image?mediaId=${encodeURIComponent(mediaId)}`,
        { method: "DELETE" },
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not delete photo.");
        return;
      }
      setImages((current) => current.filter((item) => item.id !== mediaId));
      setOk("Photo removed.");
      router.refresh();
    } catch {
      setError("Network error.");
    } finally {
      setPending(false);
    }
  }

  async function onAssign(mediaId: string, color: string) {
    setBusyId(mediaId);
    setError(null);
    setOk(null);
    try {
      const res = await fetch(`/admin/api/products/${productId}/image`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaId, color: color || null }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not assign photo.");
        return;
      }
      setImages((current) =>
        current.map((item) => (item.id === mediaId ? { ...item, color: color || null } : item)),
      );
      setOk(color ? `This photo is now ${color}.` : "This photo is shared for every colour.");
      router.refresh();
    } catch {
      setError("Network error.");
    } finally {
      setBusyId(null);
    }
  }

  const tabs = [
    { id: ALL, label: "All" },
    { id: "", label: "Unassigned" },
    ...assignable.map((name) => ({ id: name, label: name })),
  ];

  return (
    <section className="admin-panel mt-8 p-5 sm:p-6">
      <div className="border-b border-border pb-4">
        <p className="text-[11px] tracking-[0.2em] text-primary uppercase">Gallery</p>
        <h2 className="font-display mt-1 text-2xl tracking-tight">Photos by colour</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Tap Black, Chocolate, Blue, Olive, or Mustard under a photo to mark which colour it is.
          Unassigned photos stay as shared covers.
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {tabs.map((tab) => {
          const active = filter === tab.id;
          const count =
            tab.id === ALL
              ? images.length
              : tab.id === ""
                ? images.filter((item) => !item.color).length
                : images.filter((item) => item.color === tab.id).length;
          return (
            <button
              key={tab.id || "shared"}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs tracking-wide uppercase ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "border border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.id && tab.id !== ALL ? (
                <span
                  aria-hidden
                  className="size-2.5 rounded-full ring-1 ring-black/20"
                  style={{ background: colorSwatch(tab.id) }}
                />
              ) : null}
              {tab.label}
              <span className={active ? "opacity-80" : ""}>{count}</span>
            </button>
          );
        })}
      </div>

      {visible.length ? (
        <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {visible.map((image, index) => {
            const working = pending || busyId === image.id;
            return (
              <li key={image.id} className="grid gap-2">
                <div className="aspect-[4/5] overflow-hidden rounded-md bg-[#1c1814]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image.src} alt="" className="size-full object-cover" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] tracking-wide text-muted-foreground uppercase">
                    {image.color ?? (index === 0 && filter === ALL ? "Cover · pick a colour" : "Not assigned")}
                  </span>
                  <button
                    type="button"
                    disabled={working}
                    onClick={() => void onRemove(image.id)}
                    className="text-[11px] tracking-wide text-destructive uppercase hover:underline disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={working}
                    onClick={() => void onAssign(image.id, "")}
                    className={`h-8 rounded-md px-2 text-[10px] tracking-wide uppercase ${
                      !image.color
                        ? "bg-primary text-primary-foreground"
                        : "border border-border text-muted-foreground hover:text-foreground"
                    } disabled:opacity-50`}
                  >
                    Shared
                  </button>
                  {assignable.map((name) => {
                    const active = image.color === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        disabled={working}
                        onClick={() => void onAssign(image.id, name)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[10px] tracking-wide uppercase ${
                          active
                            ? "bg-primary text-primary-foreground"
                            : "border border-border text-muted-foreground hover:text-foreground"
                        } disabled:opacity-50`}
                      >
                        <span
                          aria-hidden
                          className="size-2.5 rounded-full ring-1 ring-black/20"
                          style={{ background: colorSwatch(name) }}
                        />
                        {name}
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-5 text-sm text-muted-foreground">
          {filter && filter !== ALL
            ? `No ${filter} photos yet. Add one below, or tap ${filter} on a photo above.`
            : "No photos yet."}
        </p>
      )}

      <label className="mt-5 grid gap-2 text-sm">
        <span className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
          {filter && filter !== ALL ? `Add ${filter} photo` : "Add photo"}
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
          disabled={pending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            void onAdd(file);
          }}
          className="admin-field h-auto py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:text-primary-foreground"
        />
      </label>
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      {ok ? <p className="mt-3 text-sm text-muted-foreground">{ok}</p> : null}
    </section>
  );
}
