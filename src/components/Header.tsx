import type { FC, RefObject } from "react";
import { ThemeSwitch } from "./ThemeSwitch";

const LINKS = [
  ["pick", "Your walk"],
  ["about", "About"],
] as const;

interface NavLinksProps {
  about: boolean;
  /** Goes to whichever of the two pages isn't showing */
  onSwitch: () => void;
  className: string;
}

/** The header and footer have the same links */
export const NavLinks: FC<NavLinksProps> = ({ about, onSwitch, className }) =>
  LINKS.map(([id, label]) => {
    const current = about === (id === "about");
    return (
      <button
        key={id}
        onClick={() => (current ? window.scrollTo(0, 0) : onSwitch())}
        aria-current={current ? "page" : undefined}
        className={className}
      >
        {label}
      </button>
    );
  });

interface HeaderProps extends Omit<NavLinksProps, "className"> {
  title: RefObject<HTMLHeadingElement | null>;
}

export const Header: FC<HeaderProps> = ({ title, about, onSwitch }) => (
  <header className="z-10 flex h-16 items-center justify-between bg-ink px-5 text-white [--ring:#fff] sm:px-10 lg:sticky lg:top-0">
    {!about && (
      <a
        href="#walk"
        onClick={(e) => {
          e.preventDefault(); // the address holds the walk
          title.current?.focus();
        }}
        className="sr-only bg-primary font-semibold text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:px-4 focus:py-3"
      >
        Skip to walk
      </a>
    )}
    <span className="flex items-center gap-2.5 text-xl font-extrabold">
      <img
        src={`${import.meta.env.BASE_URL}favicon.svg`}
        alt=""
        className="size-9 max-[374px]:hidden"
      />
      EdinWalk
    </span>
    <nav className="flex gap-0.5 sm:gap-1">
      <NavLinks
        about={about}
        onSwitch={onSwitch}
        className="rounded-lg px-1.5 py-2.5 font-semibold hover:bg-white/15 aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground min-[375px]:px-2 sm:px-3"
      />
      <ThemeSwitch />
    </nav>
  </header>
);
