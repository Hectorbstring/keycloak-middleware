import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import camelcaseKeys from "camelcase-keys";

/**
 * Normaliza as chaves do corpo da requisição para camelCase.
 * Ex: FullName → fullname, PassWord → password
 */
export function normalizeUserData(data: Record<string, any>) {
  return camelcaseKeys(data, { deep: true });
}

// src/utils/auth.ts

export function validateServiceToken(token: string): boolean {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'defaultsecret');
    return typeof decoded === 'object' && decoded.role === "service_account";
  } catch {
    return false;
  }
}


const JWT_SECRET = process.env.JWT_SECRET || 'super-secret'; // use variáveis de ambiente em produção

export function generateToken(payload: object): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
}

export function verifyToken(token: string): any {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    throw new Error('Invalid or Expired Token');
  }
}

export async function hashPassword(password: string): Promise<string> {
  return await bcrypt.hash(password, 10);
}

export async function comparePasswords(password: string, hash: string): Promise<boolean> {
  return await bcrypt.compare(password, hash);
}
