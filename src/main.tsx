import { watchNotifications } from './lib/notifOpen';
import { captureInvite } from './lib/invite';
import { trackScreenAngle } from "./lib/screenAngle";
import { startVisitStats } from "./lib/visitStats";
import { startErrorLog } from "./lib/errorLog";
import { startUsageLog } from "./lib/usageLog";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

captureInvite();
watchNotifications();
startVisitStats();
startErrorLog();
startUsageLog();
createRoot(document.getElementById("root")!).render(<App />);

trackScreenAngle();
