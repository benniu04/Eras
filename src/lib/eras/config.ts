export const ERA_CONFIG = {
  /** Cosine similarity below which a week counts as "different" from the current era. */
  splitThreshold: 0.35,
  /** How many different weeks in a row it takes to start a new era. */
  confirmWeeks: 2,
  /** Eras shorter than this (in active weeks) merge into their most similar neighbor. */
  minEraWeeks: 3,
  /** Each week the era's centroid decays by this factor, so eras can drift slowly. */
  centroidDecay: 0.85,
  /** A single album above this share of an era's plays makes it a "one album" era. */
  oneAlbumShare: 0.35,
  /**
   * For this many days from the start of all history, "new to you" can't be known: artists first
   * heard then aren't "discoveries", and eras starting then have no new-artist share.
   */
  discoveryGraceDays: 28,
  /** An artist only "defines" an era if they have at least this share of its plays. */
  discoveryMinShare: 0.1,
};

export type EraConfig = typeof ERA_CONFIG;
