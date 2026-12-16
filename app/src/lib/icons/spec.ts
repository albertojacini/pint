// The shape of a Provision icon (gov_provisions.icon). What may go in it is
// the vocabulary (./vocabulary.mjs); edits.mjs checks a spec against it before
// it is written.

export type IconMark = { glyph: string } | { text: string }

export type ProvisionIconSpec =
  | {
      mark: IconMark
      /** Only to tell siblings apart; one of the vocabulary's badges. */
      badge?: IconMark
      /** The thing's own color, overriding the root Category's (metro lines). */
      tone?: string
    }
  | { logo: string }
