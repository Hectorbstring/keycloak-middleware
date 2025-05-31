import { generateApiKey, hashApiKeyPBKDF2, verifyApiKeyPBKDF2, verifyApiKeyArgon2 } from '../src/utils/apiKey.utils';

  
  describe('API Key Utilities', () => {
    const environment = 'test';
  
    it('should generate an API key in the expected format', () => {
      const apiKey = generateApiKey(environment);
      expect(apiKey).toMatch(/^sk-test-[\w\-]+$/);
      expect(apiKey.length).toBeGreaterThan(10);
    });
  
    it('should correctly hash and verify API key using PBKDF2', () => {
      const apiKey = generateApiKey(environment);
      const { hash, salt } = hashApiKeyPBKDF2(apiKey);
      const isValid = verifyApiKeyPBKDF2(apiKey, hash, salt);
      const isInvalid = verifyApiKeyPBKDF2('wrong-key', hash, salt);
      expect(isValid).toBe(true);
      expect(isInvalid).toBe(false);
    });
  
    it('should correctly hash and verify API key using Argon2', async () => {
      const apiKey = generateApiKey(environment);
  
      // You must import `argon2` directly for hashing since `argon2id` is not defined in your code
      const argon2 = await import('argon2');
      const hashed = await argon2.hash(apiKey, {
        type: argon2.argon2id,
        timeCost: 3,
        memoryCost: 65536,
        parallelism: 4,
        hashLength: 32,
      });
  
      const isValid = await verifyApiKeyArgon2(apiKey, hashed);
      const isInvalid = await verifyApiKeyArgon2('wrong-key', hashed);
  
      expect(isValid).toBe(true);
      expect(isInvalid).toBe(false);
    });
  });
  