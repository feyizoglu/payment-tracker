// The shared look of the game screens. They always sit inside `.dark`, so the gray classes
// have their dark values here.

/** A whole screen: its last action sits at the bottom. */
export const screen = "flex flex-1 flex-col gap-4";

const base = "min-h-[54px] rounded-[14px] px-4 py-3 text-[17px] font-semibold transition";

export const action = {
  primary: `${base} bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-600`,
  /** On a player's or team's colour. */
  dark: `${base} bg-[#0B1020] text-white hover:bg-[#1F2937] disabled:border-2 disabled:border-[#111827] disabled:bg-transparent disabled:text-[#111827]`,
  outline: `${base} border border-gray-300 text-gray-700 hover:bg-gray-100`,
  /** The way out under a primary action. */
  quiet: "min-h-12 rounded-[14px] px-4 py-2 text-[17px] font-semibold text-gray-700 transition hover:bg-gray-100",
};

export const panel = "rounded-[14px] bg-gray-100";

/** A row of choices, and one choice in it. */
export const choices = "flex flex-wrap gap-2";
export const choice = (active: boolean) =>
  `min-h-11 flex-auto rounded-xl border px-3 text-[15px] font-semibold transition disabled:opacity-40 ${
    active ? "border-white bg-white text-[#111827]" : "border-[#6B7280] text-gray-700 hover:bg-gray-100"
  }`;
export const choiceLabel = "text-sm text-gray-500";
