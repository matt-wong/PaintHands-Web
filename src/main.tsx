import React from "react";
import ReactDOM from "react-dom/client";
import SignIn from "./SignIn";
// The pixel font for the 8-bit buttons, served with the app rather than from
// Google Fonts (latin letters only, to keep it small)
import "@fontsource/press-start-2p/latin-400.css";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <SignIn />
  </React.StrictMode>,
);
