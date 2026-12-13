// Which dice this build of Nimble Bear rolls with (user request 2026-12-13: two versions to compare at the table).
//   "built-in": rolls stay in Nimble Bear's own window, with its own dice, and other players' rolls show as a roll
//               card over the map (background script). Nimble Bear Lab.
//   "dice-plus": rolls are thrown in the Dice+ tray on the map when Dice+ is in the room, as Nimble Bear did up to
//               v1.2.3; no dice in the window and no roll cards.
// This one line is the only difference in behaviour between the two versions (see CLAUDE.md "Two versions").
export type DiceRoller = "built-in" | "dice-plus";
export const DICE_ROLLER: DiceRoller = "dice-plus";
