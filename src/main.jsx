import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Hub from "./Hub.jsx";
import DraftOverlay from "./DraftOverlay.jsx";
import GameOverlay from "./GameOverlay.jsx";
import BracketOverlay from "./BracketOverlay.jsx";
import PostGameOverlay from "./PostGameOverlay.jsx";
import ScheduleOverlay from "./ScheduleOverlay.jsx";
import CastersOverlay from "./CastersOverlay.jsx";
import "./styles.css";
import "./draft-overlay.css";
import "./bracket-overlay.css";
import "./classic-draft-overlay.css";
import "./casters-overlay.css";

const path = window.location.pathname.replace(/\/+$/, "");

let view = <Hub />;
if (path === "/overlay/draft") view = <DraftOverlay />;
else if (path === "/overlay/game" || path === "/overlay/ingame") view = <GameOverlay />;
else if (path === "/overlay/bracket") view = <BracketOverlay />;
else if (path === "/overlay/postgame") view = <PostGameOverlay />;
else if (path === "/overlay/schedule") view = <ScheduleOverlay />;
else if (path === "/overlay/casters") view = <CastersOverlay />;

if (path.startsWith("/overlay/")) {
  document.body.classList.add("overlay-view");
  document.documentElement.classList.add("overlay-view");
}

createRoot(document.getElementById("root")).render(<StrictMode>{view}</StrictMode>);
