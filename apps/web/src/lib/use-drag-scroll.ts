import { useEffect, useRef } from "react";

const DRAG_THRESHOLD = 6;
const FRICTION = 0.94;
const MIN_VELOCITY = 0.02;

/**
 * Mouse drag-to-scroll for horizontal card strips.
 *
 * Touch input keeps the browser's native scrolling, which already has momentum
 * and platform-correct feel; only mouse pointers are driven manually. A drag
 * below {@link DRAG_THRESHOLD}px is treated as a click, so cards and their
 * buttons keep working. Released drags coast to a stop and settle on the
 * nearest card when `snap` is on.
 */
export function useDragScroll<T extends HTMLElement>({
  enabled = true,
  snap = true,
}: { enabled?: boolean; snap?: boolean } = {}) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;

    let down = false;
    let moved = false;
    let suppressClick = false;
    let startX = 0;
    let startScroll = 0;
    let lastX = 0;
    let lastTime = 0;
    let velocity = 0;
    let frame = 0;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    const snapToNearest = () => {
      if (!snap) return;
      const children = Array.from(el.children) as HTMLElement[];
      if (children.length === 0) return;
      /* Match the browser's own snap inset so a card never lands flush with
       * the container edge after a mouse drag (CSS scroll-padding wins for
       * touch; this keeps the two paths identical). */
      const styles = getComputedStyle(el);
      const inset =
        parseFloat(styles.scrollPaddingLeft) || parseFloat(styles.paddingLeft) || 0;
      const base = el.getBoundingClientRect().left - el.scrollLeft;
      let best = el.scrollLeft;
      let bestDistance = Infinity;
      for (const child of children) {
        const target = child.getBoundingClientRect().left - base - inset;
        const distance = Math.abs(target - el.scrollLeft);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = target;
        }
      }
      const max = el.scrollWidth - el.clientWidth;
      el.scrollTo({
        left: Math.max(0, Math.min(best, max)),
        behavior: reduced.matches ? "auto" : "smooth",
      });
    };

    const coast = () => {
      cancelAnimationFrame(frame);
      if (reduced.matches) {
        snapToNearest();
        return;
      }
      let position = el.scrollLeft;
      const step = () => {
        velocity *= FRICTION;
        if (Math.abs(velocity) < MIN_VELOCITY) {
          snapToNearest();
          return;
        }
        position -= velocity * 16;
        el.scrollLeft = position;
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };

    const isScroller = () => el.scrollWidth > el.clientWidth + 1;

    const onPointerDown = (event: PointerEvent) => {
      suppressClick = false;
      if (event.pointerType !== "mouse" || event.button !== 0 || !isScroller()) {
        return;
      }
      cancelAnimationFrame(frame);
      down = true;
      moved = false;
      startX = event.clientX;
      startScroll = el.scrollLeft;
      lastX = event.clientX;
      lastTime = performance.now();
      velocity = 0;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!down) return;
      const dx = event.clientX - startX;
      if (!moved && Math.abs(dx) < DRAG_THRESHOLD) return;
      if (!moved) {
        moved = true;
        el.classList.add("is-dragging");
        document.documentElement.classList.add("bb-dragging");
        try {
          el.setPointerCapture(event.pointerId);
        } catch {
          /* Pointer capture is best-effort. */
        }
      }
      event.preventDefault();
      const now = performance.now();
      const elapsed = now - lastTime;
      if (elapsed > 0) velocity = (event.clientX - lastX) / elapsed;
      lastX = event.clientX;
      lastTime = now;
      el.scrollLeft = startScroll - dx;
    };

    const endDrag = (event: PointerEvent) => {
      if (!down) return;
      down = false;
      el.classList.remove("is-dragging");
      document.documentElement.classList.remove("bb-dragging");
      if (moved) {
        suppressClick = true;
        /* If the gesture ended before our last frame, keep the flick speed. */
        if (performance.now() - lastTime > 80) velocity = 0;
        coast();
      }
      try {
        el.releasePointerCapture(event.pointerId);
      } catch {
        /* The capture may already be gone. */
      }
    };

    const onClickCapture = (event: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    };

    /* Links and images are natively draggable; that would hijack the gesture
     * and stop pointermove events mid-drag. */
    const onDragStart = (event: DragEvent) => {
      if (down || el.scrollWidth > el.clientWidth) event.preventDefault();
    };

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", endDrag);
    el.addEventListener("pointercancel", endDrag);
    el.addEventListener("click", onClickCapture, true);
    el.addEventListener("dragstart", onDragStart);

    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", endDrag);
      el.removeEventListener("pointercancel", endDrag);
      el.removeEventListener("click", onClickCapture, true);
      el.removeEventListener("dragstart", onDragStart);
      el.classList.remove("is-dragging");
      document.documentElement.classList.remove("bb-dragging");
    };
  }, [enabled, snap]);

  return ref;
}
