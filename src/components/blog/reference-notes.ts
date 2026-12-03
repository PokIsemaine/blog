import { arrangeReferenceNotes } from "@/lib/reference-layout";

export function restoreCitationOccurrence(
  state: unknown,
  pathname: string,
  hash: string,
  hashes: string[],
) {
  const saved =
    state && typeof state === "object" && "articleCitation" in state
      ? state.articleCitation
      : undefined;
  if (
    saved &&
    typeof saved === "object" &&
    "pathname" in saved &&
    saved.pathname === pathname &&
    "hash" in saved &&
    saved.hash === hash &&
    "index" in saved &&
    typeof saved.index === "number" &&
    Number.isInteger(saved.index) &&
    saved.index >= 0 &&
    hashes[saved.index] === hash
  )
    return saved.index;
  return hashes.indexOf(hash);
}

/** Progressively enhance the one server-rendered bibliography into margin notes. */
export function enhanceReferenceNotes(reading: HTMLElement) {
  const bibliography = reading.querySelector<HTMLElement>(
    ".article-references",
  );
  const list = bibliography?.querySelector<HTMLOListElement>("ol");
  const body = reading.querySelector<HTMLElement>(".article-body");
  if (!bibliography || !list || !body) return;
  const cards = [...list.querySelectorAll<HTMLElement>(":scope > li")];
  const markers = [
    ...body.querySelectorAll<HTMLAnchorElement>(".article-citation a"),
  ];
  const wide = window.matchMedia("screen and (min-width: 1280px)");
  let selected: HTMLAnchorElement | undefined;
  let frame = 0;
  let disposed = false;

  function clear() {
    delete reading.dataset.marginNotes;
    list!.style.removeProperty("height");
    for (const card of cards) {
      card.style.removeProperty("top");
      delete card.dataset.active;
    }
  }

  function layout() {
    if (!wide.matches) {
      clear();
      for (const card of cards)
        card.dataset.active = String(`#${card.id}` === window.location.hash);
      return;
    }
    reading.dataset.marginNotes = "true";
    const origin = list!.getBoundingClientRect().top;
    let uncitedTop = body!.getBoundingClientRect().bottom - origin + 16;
    const activeId = selected?.hash.slice(1);
    const highlightedId = activeId ?? window.location.hash.slice(1);
    const measurements = cards.map((card) => {
      const marker =
        card.id === activeId
          ? selected
          : markers.find((link) => link.hash === `#${card.id}`);
      const height = card.getBoundingClientRect().height;
      const anchor = marker
        ? marker.getBoundingClientRect().top - origin
        : uncitedTop;
      if (!marker) uncitedTop += height + 16;
      return { id: card.id, anchor, height };
    });
    const positions = arrangeReferenceNotes(measurements, activeId);
    let bottom = 0;
    for (const position of positions) {
      const card = cards.find((item) => item.id === position.id)!;
      card.style.top = `${position.top}px`;
      card.dataset.active = String(card.id === highlightedId);
      bottom = Math.max(
        bottom,
        position.top + card.getBoundingClientRect().height,
      );
    }
    // Reserve room in the grid even when a dense cluster extends past the body.
    list!.style.height = `${Math.ceil(bottom)}px`;
  }

  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(layout);
  }

  function activate(event: MouseEvent) {
    if (
      !wide.matches ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = (event.target as Element).closest<HTMLAnchorElement>(
      ".article-citation a",
    );
    if (!link || !markers.includes(link)) return;
    const card = cards.find((item) => `#${item.id}` === link.hash);
    if (!card) return;
    event.preventDefault();
    selected = link;
    layout();
    const index = markers.indexOf(link);
    const savedIndex = restoreCitationOccurrence(
      window.history.state,
      window.location.pathname,
      window.location.hash,
      markers.map((marker) => marker.hash),
    );
    if (window.location.hash !== link.hash || savedIndex !== index) {
      // Let Next's public History API wrapper copy its current router fields;
      // passing __NA ourselves would bypass its URL synchronization entirely.
      const state = { ...window.history.state };
      delete state.__NA;
      delete state.__PRIVATE_NEXTJS_INTERNALS_TREE;
      window.history.pushState(
        {
          ...state,
          articleCitation: {
            pathname: window.location.pathname,
            hash: link.hash,
            index,
          },
        },
        "",
        link.hash,
      );
    }
    card.focus({ preventScroll: true });
  }

  function followHash() {
    selected =
      markers[
        restoreCitationOccurrence(
          window.history.state,
          window.location.pathname,
          window.location.hash,
          markers.map((marker) => marker.hash),
        )
      ];
    layout();
    if (wide.matches && selected) {
      const card = cards.find((item) => `#${item.id}` === selected!.hash);
      card?.scrollIntoView({ block: "nearest" });
    }
  }

  // Measurement is viewport-independent: no scroll handler or polling required.
  const observer = new ResizeObserver(schedule);
  observer.observe(body);
  for (const card of cards) observer.observe(card);
  wide.addEventListener("change", schedule);
  window.addEventListener("resize", schedule);
  window.addEventListener("hashchange", followHash);
  window.addEventListener("popstate", followHash);
  reading.addEventListener("click", activate);
  document.fonts.ready.then(() => {
    if (!disposed) schedule();
  });
  followHash();
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    wide.removeEventListener("change", schedule);
    window.removeEventListener("resize", schedule);
    window.removeEventListener("hashchange", followHash);
    window.removeEventListener("popstate", followHash);
    reading.removeEventListener("click", activate);
    clear();
  };
}
