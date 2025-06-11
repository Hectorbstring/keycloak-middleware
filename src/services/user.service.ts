// src/services/user.service.ts
import prisma from "../database";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { UserRole } from "@prisma/client";

const JWT_SECRET = process.env.JWT_SECRET || "secret_key";

// Criação do usuário com JWT
async function createUserWithToken(
  email: string,
  password: string,
  role: UserRole,
  tenantId?: string
) {
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    throw new Error("Usuário já existe.");
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: {
      email,
      password,
      isVerified: false,
      role,
      tenantId,
      // Se adicionares o campo password ao modelo, usa:
      // password: hashedPassword,
    },
  });

  const token = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    },
    JWT_SECRET,
    { expiresIn: "1h" }
  );

  return { user, token };
}

export { createUserWithToken };
