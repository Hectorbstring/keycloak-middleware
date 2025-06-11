import { z } from "zod";

export const createTenantSchema = z.object({
  shortName: z.string().min(2, "Nome curto muito curto"),
  legalName: z.string().min(2, "Nome legal inválido"),
  domain: z.string().min(2, "Domínio inválido"),
});
