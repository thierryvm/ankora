"use client";

import dynamic from "next/dynamic";

// Each visitor downloads one of the two screens, never both. They are still rendered by the server.
export const AnkoraApp = dynamic(() => import("./AnkoraApp").then((m) => m.AnkoraApp));
export const LandingAndAuth = dynamic(() =>
  import("./LandingAndAuth").then((m) => m.LandingAndAuth)
);
