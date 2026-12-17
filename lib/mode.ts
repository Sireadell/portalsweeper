// How rewards work. Default is points kept in the app. AWARD_MODE=shard pays the on-chain SHARD token, AWARD_MODE=portal the old Portal award.
export const awardMode = (): "points" | "shard" | "portal" => (process.env.AWARD_MODE === "shard" ? "shard" : process.env.AWARD_MODE === "portal" ? "portal" : "points");
// Redeems send a real transaction from the game wallet and lock real coins, so they stay off until REDEEM_ENABLED=1.
export const redeemEnabled = () => process.env.REDEEM_ENABLED === "1";
export const pointsMode = () => awardMode() === "points";
