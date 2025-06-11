// controllers/tenant.controller.ts
import { Request, Response } from "express";
import { createTenant } from "../services/tenant.service";

export async function createTenantHandler(req: Request, res: Response) {
  try {
    const {
      shortName,
      domain,
      legalName,
      email,
      contact,
      country,
      taxID,
      clientSecretHash
    } = req.body;

    const { saveTenant } = await createTenant(
      shortName,
      domain,
      legalName,
      email,
      contact,
      country,
      taxID,
      clientSecretHash
    );

    res.status(201).json(saveTenant);
  } catch (err: any) {
    console.error("Erro ao criar tenant:", err);
    res.status(500).json({ error: err.message });
  }
}
