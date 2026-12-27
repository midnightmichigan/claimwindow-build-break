import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
export default defineSchema({
  opportunities: defineTable({
    name: v.string(), prizeCash: v.number(), fee: v.number(),
    deadline: v.string(), requiresHumanVideo: v.boolean(),
    inPerson: v.boolean(), aiBanned: v.boolean(), geoEligible: v.boolean(),
  }),
});
