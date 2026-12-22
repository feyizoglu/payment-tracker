import { createContext } from "react";

// Icons take a colour value, so gameDarkVars cannot reach them. The game screens, dark whatever
// the app theme is, set this beside it.
export const DarkIcons = createContext(false);
