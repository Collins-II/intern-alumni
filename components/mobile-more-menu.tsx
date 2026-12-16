"use client";

import { useRef } from "react";
import { Menu, X } from "lucide-react";

type MenuItem = { view: string; label: string };

export function MobileMoreMenu({ items, activeView }: { items: MenuItem[]; activeView: string }) {
  const dialog = useRef<HTMLDialogElement>(null);

  return <>
    <button
      type="button"
      className={`mobile-more-toggle${items.some((item) => item.view === activeView) ? " active" : ""}`}
      aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()}
    >
      <Menu size={20} aria-hidden="true" />
      <span>More</span>
    </button>
    <dialog
      ref={dialog}
      className="mobile-more-dialog"
      aria-labelledby="mobile-more-title"
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="mobile-more-content">
        <div className="mobile-more-heading">
          <h2 id="mobile-more-title">Explore InternAlumni</h2>
          <button type="button" className="icon-button" aria-label="Close menu" onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="More navigation">
          {items.map(({ view, label }) => (
            <a
              key={view}
              href={`/?view=${view}`}
              aria-current={activeView === view ? "page" : undefined}
              className={activeView === view ? "active" : ""}
              onClick={() => dialog.current?.close()}
            >
              {label}
            </a>
          ))}
        </nav>
      </div>
    </dialog>
  </>;
}
