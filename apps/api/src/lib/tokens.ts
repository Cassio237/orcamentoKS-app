import { createHash, randomBytes } from 'node:crypto';

/** Token aleatório de 256 bits, seguro para URL. */
export const gerarToken = () => randomBytes(32).toString('base64url');

/** Guardamos só o hash: se o banco vazar, os tokens não servem para nada. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
