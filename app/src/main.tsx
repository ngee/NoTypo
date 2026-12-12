import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { isDesktop } from "./lib/platform";

if (isDesktop) document.documentElement.classList.add("desktop");

createRoot(document.getElementById("root")!).render(<App />);
