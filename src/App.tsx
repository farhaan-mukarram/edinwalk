import { useEffect } from "react";
import { About } from "./components/About";
import { Footer } from "./components/Footer";
import { Header, NavLinks } from "./components/Header";
import { PickScreen } from "./components/PickScreen";
import { WalkScreen } from "./components/WalkScreen";
import { addressQuery, type Place } from "./utils/share";
import { usePlace } from "./utils/usePlace";
import { useWalk } from "./utils/useWalk";

function App() {
  const { view, about, options, chosen, badLink, title, ...place } = usePlace();
  const walk = useWalk(options, chosen, view === "walk");
  const { plan, checking } = walk;
  const empty = plan?.tour.itinerary.length === 0;
  // A shared walk with nothing left to show opens on the form instead, which then stays put
  if (view === "walk" && empty && !checking) place.showForm();

  // A started walk lives in the address, so it can be shared, bookmarked and refreshed.
  // So do choices that give no walk, so a refresh doesn't lose them.
  useEffect(() => {
    const saved: Place = { view, about, options, chosen };
    // Not planned yet, or a broken link: a refresh should still say so
    const keep = checking || (view === "pick" && badLink);
    const address =
      plan && (view === "walk" || empty)
        ? addressQuery(plan.preferences, plan.tour)
        : window.location.pathname;
    window.history.replaceState(saved, "", keep ? undefined : address);
  }, [view, about, options, chosen, plan, checking, empty, badLink]);

  const retry = () => {
    place.focusTitle(); // the button goes, so move the focus to the walk
    walk.retry();
  };
  const nav = { about, onSwitch: () => place.goTo({ about: !about }) };

  return (
    <div className="flex min-h-svh flex-col">
      <Header title={title} {...nav} />
      {about ? (
        <main>
          <About title={title} />
        </main>
      ) : view === "walk" ? (
        <WalkScreen
          walk={walk}
          ourPick={chosen === null}
          title={title}
          onChange={() => place.goTo({ view: "pick" })}
          onRetry={retry}
        />
      ) : (
        <PickScreen
          walk={walk}
          options={options}
          chosen={chosen}
          badLink={badLink}
          title={title}
          onOptionsChange={place.choose}
          onThemeChange={(theme) => place.choose(options, theme)}
          onStart={() => place.goTo({ view: "walk" })}
          onRetry={retry}
        />
      )}
      <Footer>
        <NavLinks {...nav} className="min-h-11 underline underline-offset-4" />
      </Footer>
    </div>
  );
}

export default App;
