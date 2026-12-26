import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { primaryButtonClass } from "@/src/components/button/button";
import { getCurrentUser } from "@/src/lib/auth";
import { site } from "@/src/lib/site";
import {
  HeaderCta,
  HeaderCtaFallback,
  HeaderMenu,
  HeaderMenuFallback,
} from "@/src/components/navigation/header-nav";
import {
  Offcanvas,
  OffcanvasNav,
  OffcanvasNavFallback,
} from "@/src/components/navigation/offcanvas";
import styles from "./header.module.css";
import offcanvasStyles from "./offcanvas.module.css";

const buttonClass = `${primaryButtonClass} ${styles.cta}`;

async function HeaderAccount({
  className,
  emailClassName,
}: {
  className: string;
  emailClassName: string;
}) {
  let user = null;

  try {
    user = await getCurrentUser();
  } catch {
    user = null;
  }

  if (!user) {
    return <HeaderCta className={className} />;
  }

  return (
    <>
      <span className={emailClassName} title={user.email}>
        {user.email}
      </span>
      <form action="/api/auth/logout" method="post">
        <button className={className} type="submit">
          Log out
        </button>
      </form>
    </>
  );
}

function AccountSlot({
  className,
  emailClassName = styles.email,
  slotClassName,
  fallback,
}: {
  className: string;
  emailClassName?: string;
  slotClassName: string;
  fallback: ReactNode;
}) {
  return (
    <div className={slotClassName}>
      <Suspense fallback={fallback}>
        <HeaderAccount className={className} emailClassName={emailClassName} />
      </Suspense>
    </div>
  );
}

function HeaderOffcanvas() {
  return (
    <Offcanvas>
      <Suspense fallback={<OffcanvasNavFallback />}>
        <OffcanvasNav />
      </Suspense>
      <AccountSlot
        className={buttonClass}
        emailClassName={offcanvasStyles.accountEmail}
        slotClassName={offcanvasStyles.account}
        fallback={<HeaderCtaFallback className={buttonClass} />}
      />
    </Offcanvas>
  );
}

export function Header() {
  const { title, slogan } = site.header;

  return (
    <div className={styles.header}>
      <header className={styles.bar}>
        <div className={styles.barLead}>
          <Suspense fallback={<span className={styles.menuFallback} />}>
            <HeaderOffcanvas />
          </Suspense>
          <div className={styles.brand}>
            <Link className={styles.title} href="/">
              {title}
            </Link>
            {slogan ? <p className={styles.slogan}>{slogan}</p> : null}
          </div>
        </div>
        <AccountSlot
          className={buttonClass}
          slotClassName={`${styles.account} ${styles.accountBar}`}
          fallback={null}
        />
      </header>
      <nav className={styles.nav} aria-label="Primary">
        <div className={styles.navInner}>
          <Suspense fallback={<HeaderMenuFallback />}>
            <HeaderMenu />
          </Suspense>
          <AccountSlot
            className={buttonClass}
            slotClassName={styles.account}
            fallback={<HeaderCtaFallback className={buttonClass} />}
          />
        </div>
      </nav>
    </div>
  );
}
