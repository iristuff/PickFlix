import "@fontsource-variable/roboto";
import "@fontsource-variable/roboto-condensed";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/layout.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ApiError } from "./lib/api";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Retry network blips and a sleeping server; never retry real 4xx answers.
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 4,
      retryDelay: (n) => Math.min(8000, 1000 * 2 ** n),
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
);
