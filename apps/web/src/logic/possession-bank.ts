/**
 * Possession riddle bank: the 60 riddles of Appendix A in
 * .kiro/specs/possession/requirements.md, transcribed verbatim and in order.
 * Answers are lowercase, every field is ASCII.
 */

import type { Tier } from './possession-levels';

export type Category =
  | 'death'
  | 'creatures'
  | 'body'
  | 'night'
  | 'sound'
  | 'time'
  | 'objects'
  | 'nature';

export interface Riddle {
  /** "E1".."E25", "M1".."M20", "H1".."H15" */
  readonly id: string;
  readonly tier: Tier;
  readonly category: Category;
  readonly primaryAnswer: string;
  readonly alternatives: readonly string[];
  /** Riddle_Text, ASCII. */
  readonly text: string;
}

function tierOf(id: string): Tier {
  return id.startsWith('E') ? 'easy' : id.startsWith('M') ? 'medium' : 'hard';
}

function r(
  id: string,
  category: Category,
  primaryAnswer: string,
  alternatives: readonly string[],
  text: string,
): Riddle {
  return { id, tier: tierOf(id), category, primaryAnswer, alternatives, text };
}

export const RIDDLE_BANK: readonly Riddle[] = [
  r('E1', 'death', 'candle', ['candles'], 'I grow shorter the longer I live. Your breath can kill me.'),
  r('E2', 'creatures', 'witch', ['witches'], 'A pointed hat, a broom and a black cat. Who am I?'),
  r('E3', 'death', 'grave', ['tomb'], 'Dig me deep and fill me with the dead.'),
  r('E4', 'body', 'skeleton', ['bones', 'bone'], 'I hold up your flesh and stay when it is gone.'),
  r('E5', 'night', 'shadow', ['shadows'], 'I follow you in the light and vanish in the dark.'),
  r('E6', 'night', 'moon', ['full moon'], 'I rise at night and paint the graves silver.'),
  r('E7', 'night', 'darkness', ['dark'], 'The more of me there is, the less you see.'),
  r('E8', 'night', 'fog', ['mist'], 'A grey cloud that lies on the ground and hides the path.'),
  r('E9', 'body', 'heart', ['heartbeat'], 'I beat in your chest until the day you die.'),
  r('E10', 'body', 'blood', [], 'I am red, I run inside you, and vampires drink me.'),
  r('E11', 'body', 'skull', [], 'The bony head left behind when the face is gone.'),
  r('E12', 'body', 'lungs', ['lung'], 'Two bags in your chest that fill with air.'),
  r('E13', 'sound', 'echo', ['echoes'], 'I answer every scream, yet I have no mouth.'),
  r('E14', 'sound', 'silence', [], 'Say a single word and I am broken.'),
  r('E15', 'sound', 'whisper', ['whispers'], 'A sound so soft that only the nearest ear hears me.'),
  r('E16', 'time', 'clock', [], 'I have a face and two hands, and I count your hours.'),
  r('E17', 'time', 'midnight', [], 'Twelve strikes, the darkest hour, when one day dies.'),
  r('E18', 'creatures', 'bat', ['bats'], 'I hang upside down by day and fly blind at night.'),
  r('E19', 'creatures', 'spider', ['spiders'], 'Eight legs. I weave a trap and wait for flies.'),
  r('E20', 'creatures', 'crow', ['raven'], 'A black bird that croaks over the battlefield.'),
  r('E21', 'creatures', 'wolf', ['werewolf'], 'I howl at the full moon from the forest.'),
  r('E22', 'creatures', 'moth', ['moths'], 'I am drawn to the flame and die in it.'),
  r('E23', 'objects', 'mirror', [], 'I show your face, but I have none of my own.'),
  r('E24', 'objects', 'key', ['keys'], 'Turn me in the lock and the crypt is open.'),
  r('E25', 'objects', 'door', ['gate'], 'I creak open on rusty hinges to let the dead walk in.'),
  r('M1', 'death', 'coffin', ['casket'], 'The buyer never uses me. The user never sees me.'),
  r('M2', 'body', 'footsteps', ['footstep', 'steps', 'footprints'], 'The more you take, the more you leave behind.'),
  r('M3', 'nature', 'cloud', ['clouds', 'storm', 'raincloud'], 'I fly without wings, cry without eyes and darken the sky.'),
  r('M4', 'sound', 'secret', ['secrets'], 'Share me and I am gone. Keep me and I live.'),
  r('M5', 'objects', 'bottle', ['vial', 'flask'], 'I have a neck but no head, and I hold the poison.'),
  r('M6', 'nature', 'fire', ['flame', 'flames'], 'Feed me and I live. Give me water and I die.'),
  r('M7', 'time', 'tomorrow', [], 'I am always coming, but I never arrive.'),
  r('M8', 'death', 'nothing', [], 'The poor have me, the rich need me, and if you eat me you die.'),
  r('M9', 'objects', 'reflection', ['reflections'], 'I can be seen in water, but I never get wet.'),
  r('M10', 'time', 'man', ['human', 'person', 'people'], 'Four legs at dawn, two at noon, three at dusk. What am I?'),
  r('M11', 'nature', 'river', ['stream'], 'I run but never walk. I have a mouth but never talk.'),
  r('M12', 'night', 'stars', ['star', 'moon'], 'I come out at night without being called and hide by day.'),
  r('M13', 'death', 'ghost', ['spirit', 'phantom', 'spectre', 'specter'], 'I wear a white sheet, I have no feet, and I walk through walls.'),
  r('M14', 'objects', 'jackolantern', ['jack o lantern', 'pumpkin', 'lantern'], 'I am carved from a pumpkin and grin with a candle inside.'),
  r('M15', 'objects', 'comb', [], "I have teeth but never bite, and I part the dead's hair."),
  r('M16', 'sound', 'screech', ['screeching'], 'I carry secrets through the air with a scream.'),
  r('M17', 'objects', 'sponge', [], 'I am full of holes, yet I still hold water.'),
  r('M18', 'objects', 'map', [], 'I have cities but no houses, and forests but no trees.'),
  r('M19', 'body', 'breath', ['breathing'], 'Lighter than a feather, yet no one can hold me for long.'),
  r('M20', 'sound', 'promise', ['vow', 'oath', 'heart'], 'I can be broken without being touched or seen.'),
  r('H1', 'death', 'hole', ['holes'], 'Put me in a coffin and it gets lighter.'),
  r('H2', 'death', 'coin', ['coins', 'penny'], 'A head and a tail but no body. Two pay the ferryman.'),
  r('H3', 'objects', 'stamp', ['postage stamp'], 'I travel the world while staying in a corner.'),
  r('H4', 'objects', 'lead', ['pencil', 'graphite'], 'Taken from a mine, shut in a wooden case, used by nearly all.'),
  r('H5', 'death', 'needle', [], 'I have one eye but cannot see, and I sew the burial shroud.'),
  r('H6', 'nature', 'egg', ['eggs'], 'No door, no window, white walls all round, and gold inside.'),
  r('H7', 'body', 'nails', ['fingernails', 'nail', 'claws'], "Grown or bought, painted or bare. A witch's are long and black."),
  r('H8', 'objects', 'book', ['diary', 'journal'], 'I have a spine but no bones, and I keep your story after you die.'),
  r('H9', 'sound', 'name', ['your name'], 'It is yours, yet others use it far more than you do.'),
  r('H10', 'body', 'neither', ['same', 'equal', 'both', 'none'], 'Which is heavier, a ton of bones or a ton of feathers?'),
  r('H11', 'nature', 'mushroom', ['toadstool', 'fungus', 'fungi'], 'I wear a cap but have no head, and I grow in the damp dark.'),
  r('H12', 'time', 'future', ['tomorrow'], 'I am always in front of you, but you can never see me.'),
  r('H13', 'nature', 'charcoal', ['coal'], 'Black when bought, red when used, grey when thrown away.'),
  r('H14', 'death', 'bandage', ['bandages', 'linen', 'wrappings'], 'I bind the mummy from head to foot, white and long.'),
  r('H15', 'death', 'cemetery', ['graveyard', 'churchyard'], 'Where every road ends and every name is carved in stone.'),
];

/** Riddles of one Tier, in bank order. */
export function riddlesByTier(tier: Tier): readonly Riddle[] {
  return RIDDLE_BANK.filter((riddle) => riddle.tier === tier);
}

/** The riddle with this ID, or null when none exists. */
export function riddleById(id: string): Riddle | null {
  return RIDDLE_BANK.find((riddle) => riddle.id === id) ?? null;
}
