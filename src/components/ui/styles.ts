export const card = "overflow-hidden rounded-[14px] border border-gray-200 bg-surface";

const base = "flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:cursor-not-allowed";
const waiting = "disabled:bg-gray-200 disabled:text-gray-600";
export const button = {
  primary: `${base} ${waiting} bg-blue-600 text-white hover:bg-blue-700`,
  green: `${base} ${waiting} bg-green-700 text-white hover:bg-green-800`,
  danger: `${base} ${waiting} bg-red-700 text-white hover:bg-red-800`,
  outline: `${base} border border-gray-300 bg-surface text-gray-700 hover:bg-gray-50 disabled:opacity-60`,
};
// Page toolbars and dialogs.
export const toolSize = "h-11 px-4 text-[15px]";
export const dialogSize = "h-[52px] px-4 text-base";

export const label = "flex flex-col gap-1.5 text-sm font-medium text-gray-700";
const field =
  "w-full border border-gray-400 bg-surface text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-600";
export const input = `${field} h-[52px] rounded-xl px-3.5 text-base font-normal`;
export const amountInput = `${field} h-[52px] rounded-xl px-3.5 text-xl font-semibold`;
export const smallInput = `${field} h-11 rounded-[10px] px-3 text-[15px] font-normal`;
