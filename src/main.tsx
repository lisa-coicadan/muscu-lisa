import { watchNotifications } from './lib/notifOpen';
import { trackScreenAngle } from "./lib/screenAngle";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

watchNotifications();
createRoot(document.getElementById("root")!).render(<App />);

trackScreenAngle();
