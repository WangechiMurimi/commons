import { Outlet } from "react-router";
import { MySpacesPanel } from "./MySpacesPanel";

/** Pages reached from Spaces show My spaces beside them on desktop. */
export function SpacesLayout() {
  return (
    <>
      <MySpacesPanel />
      <Outlet />
    </>
  );
}
