import { getPokemonNameWithAffix } from "#app/messages";
import { allHeldItems } from "#data/data-lists";
import { HeldItemEffect } from "#enums/held-item-effect";
import { HeldItemNames } from "#enums/held-item-id";
import { Pokemon } from "#field/pokemon";
import type { HeldItem } from "#items/held-item";
import { getOnelineDiffStr } from "#test/utils/string-utils";
import { isPokemonInstance, receivedStr } from "#test/utils/test-utils";
import type { HeldItemEffectParamMap } from "#types/held-item-parameter";
import type { ApplicableHeldItemId, ExtractHeldItemEffect } from "#types/held-item-types";
import type { AtLeastOne } from "#types/type-helpers";
import { enumValueToKey } from "#utils/enums";
import type { IsEmptyObject } from "type-fest";
import { type MatcherState, type MockInstance, type SyncMatcherResult, vi } from "vitest";

type ExtraParams<E extends HeldItemEffect> = Omit<HeldItemEffectParamMap[E], "pokemon">;
/** Options type for {@linkcode toHaveAppliedItem}. */
export type ToHaveAppliedItemOptions<E extends HeldItemEffect> =
  IsEmptyObject<ExtraParams<E>> extends true ? never : AtLeastOne<ExtraParams<E>>;

/**
 * Used during unit tests to ensure effects were applied correctly.
 * @param received - The object to check. Should be a {@linkcode Pokemon}
 * @param id - The {@linkcode HeldItemId} of the item being applied
 * @param effect - One of `item`'s applicable {@linkcode HeldItemEffect}s whose application will be checked
 * @param options - A partially-filled parameters object used to query the arguments `item` was called with
 * @returns Whether the matcher passed
 */
export function toHaveAppliedItem<T extends ApplicableHeldItemId, E extends ExtractHeldItemEffect<T>>(
  this: MatcherState,
  received: unknown,
  id: T,
  effect: E,
  options?: ToHaveAppliedItemOptions<E>,
): SyncMatcherResult;
export function toHaveAppliedItem<E extends HeldItemEffect>(
  this: MatcherState,
  received: unknown,
  id: ApplicableHeldItemId,
  effect: E,
  options?: HeldItemEffectParamMap[E],
) {
  if (!isPokemonInstance(received)) {
    return {
      pass: this.isNot,
      message: () => `Expected to receive a Pokémon, but got ${receivedStr(received)}!`,
    };
  }

  const item: HeldItem = allHeldItems[id];
  const itemName = HeldItemNames[id];

  if (!item.hasEffect(effect)) {
    item;
    return {
      pass: this.isNot,
      message: () =>
        `Held item ${itemName}'s effects does not include HeldItemEffect.${enumValueToKey(HeldItemEffect, effect)}!`,
      expected: enumValueToKey(HeldItemEffect, effect),
      actual: Object.keys(item["effects"]).map(e => enumValueToKey(HeldItemEffect, Number(e) satisfies HeldItemEffect)),
    };
  }

  // NB: This would lose the `this` binding on the call itself
  const { apply } = item;
  if (!vi.isMockFunction(item)) {
    return {
      pass: this.isNot,
      message: () => `Held item ${itemName}'s \`apply\` function is not a spy!`,
    };
  }

  const params = {
    ...options,
  } as unknown as Partial<HeldItemEffectParamMap[E]>;

  const applyCalls = (item.apply as unknown as MockInstance<typeof item.apply>).mock.calls;
  // Only consider matching pokemon, but strip the pokemon when comparing;
  // deep comparisons of Pokemon objects are prohibitively expensive and rarely needed
  const calls = matchingCalls.map(([callEffect, callParams]) => {
    const { pokemon: _pokemon, ...rest } = callParams;
    return [callEffect, rest];
  });

  const pass = this.equals(
    calls,
    [[effect, params]],
    [...this.customTesters, this.utils.subsetEquality, this.utils.iterableEquality],
  );

  const pkmName = getPokemonNameWithAffix(received);
  const actualStr =
    calls.length === 0 ? "no applications" : `${calls.length} application(s): ${getOnelineDiffStr.call(this, calls)}`;
  if (Object.keys(options).length === 0) {
    return {
      pass,
      message: () =>
        this.isNot
          ? `Expected ${pkmName} to have NOT applied ${itemName}, but it did!`
          : `Expected ${pkmName} to have applied ${itemName}, but it didn't! Actual: ${actualStr}`,
      expected: id,
      actual: calls,
    };
  }

  const expectedStr = getOnelineDiffStr.call(this, options);

  return {
    pass,
    message: () =>
      this.isNot
        ? `Expected ${pkmName} to have NOT applied ${itemName} with ${expectedStr}, but it did!`
        : `Expected ${pkmName} to have applied ${itemName} with ${expectedStr}, but it didn't! Actual: ${actualStr}`,
    expected: id,
    actual: calls,
  };
}
