import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { loadSettings } from "./lib/settings";
import { loadSRS } from "./lib/srs";
import { loadProgress } from "./lib/progress";
import { loadVoiceCfg } from "./lib/tts";
import "./styles/global.css";

// Carga del estado persistido antes del primer render (rápido: localStorage).
void Promise.all([loadSettings(), loadSRS(), loadProgress(), loadVoiceCfg()]).then(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
