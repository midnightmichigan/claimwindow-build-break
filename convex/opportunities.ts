import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
export const list = query({ args: {}, handler: async (ctx) => ctx.db.query("opportunities").collect() });
export const add = mutation({
  args: { name: v.string(), prizeCash: v.number(), fee: v.number(), deadline: v.string(),
    requiresHumanVideo: v.boolean(), inPerson: v.boolean(), aiBanned: v.boolean(), geoEligible: v.boolean() },
  handler: async (ctx, a) => ctx.db.insert("opportunities", a),
});
