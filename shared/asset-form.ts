import { goldUnit, isGoldType } from "./economy";
import { amountInput, parseAmount, parseQuantity } from "./money";
import type { Asset, Currency } from "./types";

// Pure form logic for the asset create/edit screens, kept out of the .tsx so the node
// vitest setup can cover it — same split as payment-form.ts.

export interface AssetFormState {
  bankName: string;
  currency: Currency;
  amount: string;
  teamId: string; // '' = personal
  targetUserId: string; // '' = myself
}

export interface AssetEditState {
  bankName: string;
  amount: string;
  currency: Currency; // read-only: decides how the amount is read
}

export interface AssetMessages {
  fillRequired: string;
  amountPositive: string;
}

export function emptyAssetForm(overrides: Partial<AssetFormState> = {}): AssetFormState {
  return {
    bankName: "",
    currency: "USD",
    amount: "",
    teamId: "",
    targetUserId: "",
    ...overrides,
  };
}

export function assetEditState(asset: Asset): AssetEditState {
  return { bankName: asset.bank_name, amount: amountInput(asset.amount), currency: asset.currency };
}

// Weighed in grams; the other gold types are coins, counted in pieces.
function isWeighedGold(currency: Currency): boolean {
  return isGoldType(currency) && goldUnit(currency) === "gr";
}

export function readAmount(state: { amount: string; currency: Currency }): number {
  return isWeighedGold(state.currency) ? parseQuantity(state.amount) : parseAmount(state.amount);
}

export function validateAssetForm(state: AssetFormState, messages: AssetMessages): string | null {
  if (!state.bankName.trim()) return messages.fillRequired;

  const amount = readAmount(state);
  if (!Number.isFinite(amount) || amount <= 0) return messages.amountPositive;

  return null;
}

// 0 is fine here, unlike for a new asset: an account can be emptied and still be kept.
export function validateAssetEdit(
  state: AssetEditState,
  messages: { fillRequired: string; amountZeroOrMore: string }
): string | null {
  if (!state.bankName.trim()) return messages.fillRequired;

  const amount = readAmount(state);
  if (!Number.isFinite(amount) || amount < 0) return messages.amountZeroOrMore;

  return null;
}

// POST body. `target_user_id` only travels with a team — the API 400s otherwise.
export function assetFormToBody(state: AssetFormState): Record<string, unknown> {
  const teamId = state.teamId || null;
  return {
    bank_name: state.bankName.trim(),
    currency: state.currency,
    amount: readAmount(state),
    team_id: teamId,
    target_user_id: teamId && state.targetUserId ? state.targetUserId : undefined,
  };
}

// PATCH body. Currency and team are deliberately absent: the web modal does not let
// them change either, and re-denominating an existing asset would silently rewrite its
// value rather than convert it.
export function assetEditToBody(state: AssetEditState): Record<string, unknown> {
  return { bank_name: state.bankName.trim(), amount: readAmount(state) };
}

// The unit hint shown next to the amount field: grams/pieces for gold, nothing for fiat
// (the currency symbol already says what the number means).
export function amountUnitHint(currency: Currency, goldGramsLabel: string, piecesLabel: string): string | undefined {
  if (!isGoldType(currency)) return undefined;
  return isWeighedGold(currency) ? goldGramsLabel : piecesLabel;
}
