import { watchNotifications } from './lib/notifOpen';
import { trackScreenAngle } from "./lib/screenAngle";
import { startVisitStats } from "./lib/visitStats";
import { startErrorLog } from "./lib/errorLog";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

watchNotifications();
startVisitStats();
startErrorLog();
createRoot(document.getElementById("root")!).render(<App />);

trackScreenAngle();
