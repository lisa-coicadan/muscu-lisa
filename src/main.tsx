import { watchNotifications } from './lib/notifOpen';
import { trackScreenAngle } from "./lib/screenAngle";
import { startVisitStats } from "./lib/visitStats";
import { startErrorLog } from "./lib/errorLog";
import { startUsageLog } from "./lib/usageLog";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

watchNotifications();
startVisitStats();
startErrorLog();
startUsageLog();
createRoot(document.getElementById("root")!).render(<App />);

trackScreenAngle();
