"use client";

import { useRef, useState } from "react";
import { ShoppingBagIcon, StarIcon } from "@/components/icons";
import { formatProductPrice, getDiscountPercent } from "@/features/products/pricing";
import { TrackedLink } from "./TrackedLink";
import type { Product } from "@/types";

export function ProductCard({
  product,
  profileId,
  brandColor,
  buttonRadiusClass,
}: {
  product: Pick<
    Product,
    | "id"
    | "name"
    | "description"
    | "image_url"
    | "image_urls"
    | "product_url"
    | "cta_label"
    | "price"
    | "compare_at_price"
    | "currency"
    | "is_featured"
    | "is_sold_out"
  >;
  profileId: string;
  brandColor: string;
  buttonRadiusClass: string;
}) {
  const images =
    product.image_urls && product.image_urls.length > 0
      ? product.image_urls
      : product.image_url
        ? [product.image_url]
        : [];
  const [activeSlide, setActiveSlide] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  function goToSlide(index: number) {
    const el = trackRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(index, images.length - 1));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: "smooth" });
    setActiveSlide(clamped);
  }

  function handleGalleryScroll() {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    const next = Math.round(el.scrollLeft / el.clientWidth);
    if (next !== activeSlide) setActiveSlide(next);
  }
  const priceLabel = formatProductPrice(product.price, product.currency);
  const discountPercent = getDiscountPercent(product.price, product.compare_at_price);
  const compareAtLabel =
    discountPercent !== null ? formatProductPrice(product.compare_at_price, product.currency) : null;

  return (
    <article
      className={`flex flex-col overflow-hidden border border-black/5 bg-white shadow-[0_18px_36px_-28px_rgba(21,19,28,0.5)] transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_30px_50px_-30px_var(--brand-color)] ${buttonRadiusClass}`}
      style={
        product.is_featured
          ? {
              borderLeft: `4px solid ${brandColor}`,
              backgroundImage: `linear-gradient(90deg, ${brandColor}0f, transparent 55%)`,
            }
          : undefined
      }
    >
      <div className="group relative h-52 w-full overflow-hidden">
        {images.length > 1 ? (
          <>
            <div
              ref={trackRef}
              onScroll={handleGalleryScroll}
              className="flex h-full w-full snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {images.map((url, idx) => (
                // eslint-disable-next-line @next/next/no-img-element -- arbitrary user-uploaded URL
                <img
                  key={`${url}-${idx}`}
                  src={url}
                  alt={`${product.name} ${idx + 1}`}
                  loading="lazy"
                  decoding="async"
                  className={`h-full w-full shrink-0 snap-center object-cover ${
                    product.is_sold_out ? "opacity-60 grayscale-[30%]" : ""
                  }`}
                />
              ))}
            </div>
            {activeSlide > 0 && (
              <button
                type="button"
                aria-label="Previous photo"
                onClick={() => goToSlide(activeSlide - 1)}
                className="absolute top-1/2 left-2.5 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-sm font-bold text-white opacity-90 transition-opacity hover:bg-black/75 sm:opacity-0 sm:group-hover:opacity-100"
              >
                ‹
              </button>
            )}
            {activeSlide < images.length - 1 && (
              <button
                type="button"
                aria-label="Next photo"
                onClick={() => goToSlide(activeSlide + 1)}
                className="absolute top-1/2 right-2.5 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-sm font-bold text-white opacity-90 transition-opacity hover:bg-black/75 sm:opacity-0 sm:group-hover:opacity-100"
              >
                ›
              </button>
            )}
            <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1">
              {images.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`View photo ${idx + 1}`}
                  onClick={() => goToSlide(idx)}
                  className={`h-1.5 cursor-pointer rounded-full transition-all ${
                    idx === activeSlide ? "w-4 bg-white" : "w-1.5 bg-white/55"
                  }`}
                />
              ))}
            </div>
          </>
        ) : images.length === 1 ? (
          // eslint-disable-next-line @next/next/no-img-element -- arbitrary user-uploaded URL
          <img
            src={images[0]}
            alt={product.name}
            loading="lazy"
            decoding="async"
            className={`h-full w-full object-cover ${product.is_sold_out ? "opacity-60 grayscale-[30%]" : ""}`}
          />
        ) : (
          <div
            className={`flex h-full w-full items-center justify-center ${product.is_sold_out ? "opacity-60" : ""}`}
            style={{ backgroundColor: `${brandColor}14`, color: brandColor }}
          >
            <ShoppingBagIcon className="h-12 w-12" />
          </div>
        )}
        {product.is_sold_out && (
          <span className="absolute top-3.5 left-3.5 rounded-full bg-neutral-900/90 px-3 py-1 text-xs font-bold tracking-wide text-white uppercase">
            Sold Out
          </span>
        )}
        {product.is_featured && (
          <span
            className="absolute top-3.5 right-3.5 flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white"
            style={{ backgroundColor: brandColor }}
          >
            <StarIcon className="h-3 w-3" />
            Featured
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-5 text-left">
        <p className="font-display text-lg font-extrabold tracking-tight text-[var(--ink)]">
          {product.name}
        </p>

        {product.description && (
          <p className="line-clamp-3 text-sm leading-relaxed text-[var(--muted)]">
            {product.description}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-1.5">
          {priceLabel && (
            <span className="font-display text-xl font-extrabold tracking-tight text-[var(--ink)]">
              {priceLabel}
            </span>
          )}
          {compareAtLabel && (
            <span className="text-sm font-semibold text-[var(--muted)] line-through">
              {compareAtLabel}
            </span>
          )}
          {discountPercent !== null && (
            <span
              className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
              style={{ backgroundColor: `${brandColor}18`, color: brandColor }}
            >
              {discountPercent}% OFF
            </span>
          )}
        </div>

        {product.is_sold_out ? (
          <button
            type="button"
            disabled
            aria-disabled="true"
            className={`inline-flex min-h-12 cursor-not-allowed items-center justify-center bg-neutral-200 px-5 text-sm font-bold text-neutral-500 ${buttonRadiusClass}`}
          >
            Sold Out
          </button>
        ) : (
          product.product_url && (
            <TrackedLink
              profileId={profileId}
              targetType="product"
              targetId={product.id}
              href={product.product_url}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-12 items-center justify-center px-5 text-sm font-bold text-white transition-transform hover:scale-[1.02] active:scale-[0.99] ${buttonRadiusClass}`}
              style={{ backgroundColor: brandColor }}
            >
              {product.cta_label?.trim() || "View product"}
            </TrackedLink>
          )
        )}
      </div>
    </article>
  );
}
