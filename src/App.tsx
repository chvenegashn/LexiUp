import { useStore } from "./lib/useStore";
import { onboardedStore } from "./lib/settings";
import { soundOnStore, stopAudio } from "./lib/tts";
import { srsStats } from "./lib/srs";
import { srsStore } from "./lib/srs";
import { go, screenStore } from "./state/nav";
import type { Tab } from "./state/nav";
import Home from "./screens/Home";
import Study from "./screens/Study";
import Section from "./screens/Section";
import Player from "./screens/Player";
import Chat from "./screens/Chat";
import Grammar from "./screens/Grammar";
import Reader from "./screens/Reader";
import Settings from "./screens/Settings";
import Onboarding from "./components/Onboarding";

const TABS: { id: Tab; ico: string; name: string }[] = [
  { id: "home", ico: "🏠", name: "Inicio" },
  { id: "study", ico: "📚", name: "Estudiar" },
  { id: "chat", ico: "💬", name: "Alex" },
  { id: "settings", ico: "⚙️", name: "Ajustes" },
];

export default function App() {
  const screen = useStore(screenStore);
  const onboarded = useStore(onboardedStore);
  const soundOn = useStore(soundOnStore);
  useStore(srsStore); // re-render del streak al practicar
  const { streak } = srsStats();

  const activeTab: Tab | null = screen.name === "tab" ? screen.tab : null;
  const inPlayer = screen.name === "play";

  return (
    <div className="app">
      {!inPlayer && (
        <header className="topbar">
          <span className="logo">
            Lexi<b>Up</b>
          </span>
          <span className="spacer" />
          {streak > 0 && (
            <span className="streak-pill" title={`Racha de ${streak} días`}>
              🔥 {streak}
            </span>
          )}
          <button
            className="icon-btn"
            aria-label={soundOn ? "Silenciar" : "Activar sonido"}
            onClick={() => {
              const next = !soundOn;
              soundOnStore.set(next);
              if (!next) stopAudio();
            }}
          >
            {soundOn ? "🔊" : "🔇"}
          </button>
        </header>
      )}

      <main>
        {screen.name === "tab" && screen.tab === "home" && <Home />}
        {screen.name === "tab" && screen.tab === "study" && <Study />}
        {screen.name === "tab" && screen.tab === "chat" && <Chat />}
        {screen.name === "tab" && screen.tab === "settings" && <Settings />}
        {screen.name === "section" && <Section section={screen.section} />}
        {screen.name === "play" && <Player session={screen.session} />}
        {screen.name === "read" && <Reader />}
        {screen.name === "gram" && <Grammar />}
      </main>

      {!inPlayer && (
        <nav className="tabbar" aria-label="Navegación principal">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={activeTab === t.id ? "active" : ""}
              onClick={() => {
                stopAudio();
                go({ name: "tab", tab: t.id });
              }}
            >
              <span className="t-ico">{t.ico}</span>
              {t.name}
            </button>
          ))}
        </nav>
      )}

      {!onboarded && <Onboarding />}
    </div>
  );
}
