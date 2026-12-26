"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isCurrentPath, isMainNavActive } from "@/src/lib/path";
import { mainNav, site } from "@/src/lib/site";
import styles from "./offcanvas.module.css";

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
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenPath(null);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function closeMenu() {
    setOpenPath(null);
  }

  function toggleMenu() {
    setOpenPath((current) => (current === pathname ? null : pathname));
  }

  function onPanelClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;

    if (target.closest("a")) {
      closeMenu();
    }
  }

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
      <div
        className={
          open ? `${styles.backdrop} ${styles.backdropOpen}` : styles.backdrop
        }
        onClick={closeMenu}
      />
      <div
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
}
