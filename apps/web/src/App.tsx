import { lazy, Suspense } from "react";
import { createBrowserRouter, Link, RouterProvider } from "react-router";
import { Shell } from "./components/Shell";
import { Empty } from "./components/bits";
import { loadRoom } from "./lib/routes";
import { HomePage } from "./pages/Home";

const RoomPage = lazy(() => loadRoom().then((m) => ({ default: m.RoomPage })));
const MePage = lazy(() => import("./pages/Me").then((m) => ({ default: m.MePage })));
const GroupPage = lazy(() => import("./pages/Group").then((m) => ({ default: m.GroupPage })));

function Lazy({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="page skeleton" style={{ height: 420 }} />}>{children}</Suspense>;
}

function NotFound() {
  return (
    <div className="page">
      <Empty title="This reel is blank">
        <p>Nothing showing at this address.</p>
        <Link to="/" className="btn btn--primary">
          Back to the lobby
        </Link>
      </Empty>
    </div>
  );
}

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: "/", element: <HomePage /> },
      {
        path: "/r/:code",
        element: (
          <Lazy>
            <RoomPage />
          </Lazy>
        ),
      },
      {
        path: "/me",
        element: (
          <Lazy>
            <MePage />
          </Lazy>
        ),
      },
      {
        path: "/me/groups/:groupId",
        element: (
          <Lazy>
            <GroupPage />
          </Lazy>
        ),
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
