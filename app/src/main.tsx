import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { isDesktop, isMac } from "./lib/platform";

if (isDesktop) document.documentElement.classList.add("desktop");
if (isDesktop && isMac) document.documentElement.classList.add("mac"); // translucent window, traffic lights

createRoot(document.getElementById("root")!).render(<App />);
