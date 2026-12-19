/** Fly a small product visual from `from` into the header bag icon, then pop the badge.
 *  No-op when the bag is missing or the visitor prefers reduced motion. */
export function flyToBag(from: HTMLElement | null, tint?: string) {
  if (typeof window === "undefined" || !from) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const bag = document.querySelector<HTMLElement>(".hdr-bag");
  if (!bag) return;
  const fr = from.getBoundingClientRect();
  const br = bag.getBoundingClientRect();
  if (!fr.width || !br.width) return;

  const size = Math.round(Math.min(76, Math.max(46, fr.width * 0.4)));
  const sx = fr.left + fr.width / 2 - size / 2;
  const sy = fr.top + fr.height / 2 - size / 2;
  const dx = br.left + br.width / 2 - size / 2 - sx;
  const dy = br.top + br.height / 2 - size / 2 - sy;

  const el = document.createElement("div");
  el.className = "fly-dot";
  el.setAttribute("aria-hidden", "true");
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  el.style.left = `${sx}px`;
  el.style.top = `${sy}px`;

  const img = from.querySelector("img");
  if (img && img.currentSrc) {
    const c = document.createElement("img");
    c.src = img.currentSrc;
    c.alt = "";
    el.appendChild(c);
  } else {
    const t = tint || "#EADFCB";
    el.style.background = `linear-gradient(180deg, color-mix(in srgb, ${t} 40%, #fff), ${t})`;
    const flame = document.createElement("span");
    flame.className = "fly-flame";
    el.appendChild(flame);
  }

  document.body.appendChild(el);
  const anim = el.animate(
    [
      { transform: "translate(0px, 0px) scale(1)", borderRadius: "18px", opacity: 1 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 56}px) scale(.55)`, borderRadius: "50%", opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(.1)`, borderRadius: "50%", opacity: 0.85 },
    ],
    { duration: 400, easing: "cubic-bezier(.22,.8,.2,1)" }
  );
  anim.onfinish = () => {
    el.remove();
    const cnt = bag.querySelector<HTMLElement>(".cnt");
    if (cnt) {
      cnt.classList.remove("bump");
      void cnt.offsetWidth;
      cnt.classList.add("bump");
    }
  };
  anim.oncancel = () => el.remove();
}

/** Find the product visual nearest to an Add button (card, gallery, detail sheet). */
export function flySourceFrom(btn: HTMLElement): HTMLElement {
  const scope = btn.closest<HTMLElement>(".pp-grid, .sheet, .pc, .orderbar");
  return (
    scope?.querySelector<HTMLElement>(".pg-main, .sheet-art, .pc-media") ??
    document.querySelector<HTMLElement>(".pg-main") ??
    btn
  );
}
