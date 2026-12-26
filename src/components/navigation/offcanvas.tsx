"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isCurrentPath, isMainNavActive } from "@/src/lib/path";
import { mainNav, site } from "@/src/lib/site";
import styles from "./offcanvas.module.css";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function emptySubscribe() {
  return () => {};
}

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function getFocusable(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => {
      if (element.getClientRects().length === 0) {
        return false;
      }

      const style = getComputedStyle(element);
      return style.visibility !== "hidden" && style.display !== "none";
    },
  );
}

function focusFirstAvailable(elements: HTMLElement[]) {
  for (const element of elements) {
    element.focus();

    if (document.activeElement === element) {
      return;
    }
  }
}

function focusLastAvailable(elements: HTMLElement[]) {
  for (let index = elements.length - 1; index >= 0; index -= 1) {
    const element = elements[index];
    element.focus();

    if (document.activeElement === element) {
      return;
    }
  }
}

function setBackgroundInert(overlay: HTMLElement[], enabled: boolean) {
  const overlayNodes = new Set(overlay);

  for (const child of Array.from(document.body.children)) {
    if (!(child instanceof HTMLElement) || overlayNodes.has(child)) {
      continue;
    }

    if (enabled) {
      child.setAttribute("inert", "");
    } else {
      child.removeAttribute("inert");
    }
  }
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4 7h16M4 12h16M4 17h16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M6 6l12 12M18 6L6 18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function NavLinks({ pathname }: { pathname?: string }) {
  const about = site.footer.about.link;

  return (
    <div className={styles.links}>
      {mainNav.map((link) => {
        const current = pathname ? isMainNavActive(pathname, link.href) : false;

        return (
          <Link
            key={link.href}
            className={
              current ? `${styles.link} ${styles.linkActive}` : styles.link
            }
            href={link.href}
            aria-current={current ? "page" : undefined}
          >
            {link.title}
          </Link>
        );
      })}
      <Link
        className={
          pathname && isCurrentPath(pathname, about.href)
            ? `${styles.link} ${styles.linkActive}`
            : styles.link
        }
        href={about.href}
        aria-current={
          pathname && isCurrentPath(pathname, about.href) ? "page" : undefined
        }
      >
        {about.title}
      </Link>
    </div>
  );
}

export function OffcanvasNavFallback() {
  return <NavLinks />;
}

export function OffcanvasNav() {
  const pathname = usePathname();

  return <NavLinks pathname={pathname} />;
}

export function Offcanvas({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  const panelId = useId();
  const isClient = useIsClient();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef(false);

  useEffect(() => {
    if (!open) {
      if (restoreFocusRef.current) {
        restoreFocusRef.current = false;
        menuButtonRef.current?.focus();
      }

      return;
    }

    const previousOverflow = document.body.style.overflow;
    const overlayNodes = [backdropRef.current, panelRef.current].filter(
      (node): node is HTMLDivElement => node !== null,
    );
    const portaled = overlayNodes.every(
      (node) => node.parentElement === document.body,
    );

    document.body.style.overflow = "hidden";

    if (portaled) {
      setBackgroundInert(overlayNodes, true);
    }

    closeButtonRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        restoreFocusRef.current = true;
        setOpenPath(null);
        return;
      }

      if (event.key !== "Tab" || !panelRef.current) {
        return;
      }

      const focusable = getFocusable(panelRef.current);

      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = panelRef.current.contains(active);

      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          focusLastAvailable(focusable);
        }

        return;
      }

      if (!inside || active === last) {
        event.preventDefault();
        focusFirstAvailable(focusable);
      }
    }

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);

      if (portaled) {
        setBackgroundInert(overlayNodes, false);
      }
    };
  }, [open]);

  function closeMenu() {
    restoreFocusRef.current = true;
    setOpenPath(null);
  }

  function toggleMenu() {
    setOpenPath((current) => {
      if (current === pathname) {
        restoreFocusRef.current = true;
        return null;
      }

      return pathname;
    });
  }

  function onPanelClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;

    if (target.closest("a")) {
      closeMenu();
    }
  }

  const overlay = (
    <>
      <div
        ref={backdropRef}
        className={
          open ? `${styles.backdrop} ${styles.backdropOpen}` : styles.backdrop
        }
        onClick={closeMenu}
      />
      <div
        ref={panelRef}
        className={open ? `${styles.panel} ${styles.panelOpen}` : styles.panel}
        id={panelId}
        role="dialog"
        aria-modal={open}
        aria-label="Menu"
        aria-hidden={!open}
        inert={!open}
        onClick={onPanelClick}
      >
        <div className={styles.panelHeader}>
          <p className={styles.panelTitle}>{site.header.title}</p>
          <button
            ref={closeButtonRef}
            className={styles.closeButton}
            type="button"
            aria-label="Close menu"
            onClick={closeMenu}
          >
            <span className={styles.menuIcon}>
              <CloseIcon />
            </span>
          </button>
        </div>
        <nav className={styles.nav} aria-label="Menu">
          {children}
        </nav>
      </div>
    </>
  );

  return (
    <>
      <button
        ref={menuButtonRef}
        className={styles.menuButton}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Open menu"
        onClick={toggleMenu}
      >
        <span className={styles.menuIcon}>
          <MenuIcon />
        </span>
      </button>
      {isClient ? createPortal(overlay, document.body) : overlay}
    </>
  );
}
