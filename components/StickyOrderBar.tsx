"use client";
import { useEffect, useState } from "react";
import { useCart } from "@/lib/cart";
import { inStock, money, displayName, familyOf, type Product } from "@/lib/products";
import { wa } from "@/data/config";
import { IconCheck, IconWhatsApp } from "./Icons";
import { flyToBag, flySourceFrom } from "@/lib/fly";
import { useAddedTick } from "@/lib/hooks";

/** Mobile order bar pinned to the bottom of product pages.
 *  Slides in once the main Add-to-bag block has scrolled out of view. */
export default function StickyOrderBar({ p }: { p: Product }) {
  const { add } = useCart();
  const [on, setOn] = useState(false);
  const { added, markAdded } = useAddedTick();
  const out = !inStock(p);

  useEffect(() => {
    const atb = document.querySelector(".pp-info .atb");
    if (!atb || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([e]) => setOn(!e.isIntersecting && e.boundingClientRect.top < 0),
      { threshold: 0 }
    );
    io.observe(atb);
    return () => io.disconnect();
  }, []);

  const onAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!add(p.id, 1)) return;
    flyToBag(flySourceFrom(e.currentTarget), familyOf(p).tint);
    markAdded();
  };

  return (
    <div className={"orderbar" + (on ? " on" : "")} aria-hidden={!on}>
      <div className="orderbar-in">
        <p className="orderbar-p">
          <strong>{money(p.price)}</strong>
          <span>{displayName(p)}</span>
        </p>
        <button
          type="button"
          className={"btn btn-primary orderbar-add" + (added ? " added" : "")}
          disabled={out}
          onClick={onAdd}
          tabIndex={on ? 0 : -1}
          aria-label={out ? `${displayName(p)} is out of stock` : `Add ${displayName(p)} to bag`}
        >
          {out ? "Out of stock" : added ? <><span className="tick-pop"><IconCheck /></span> Added</> : "Add to bag"}
        </button>
        <a
          className="orderbar-wa"
          href={wa(`Hi LOVE CANDLE! I'd like to order the ${displayName(p)} (${money(p.price)}).`)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Order ${displayName(p)} on WhatsApp`}
          tabIndex={on ? 0 : -1}
        >
          <IconWhatsApp />
        </a>
      </div>
    </div>
  );
}
