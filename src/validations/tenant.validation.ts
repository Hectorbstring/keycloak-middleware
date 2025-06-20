import { z } from "zod";

export const createTenantSchema = z.object({
  shortName: z.string().min(2, "Name too short"),
  legalName: z.string().min(2, "Legal name invalid!"),
  domain: z.string().min(2, "Invalid Domain"),
});
