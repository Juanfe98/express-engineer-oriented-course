// Challenge 2: JWT Security Audit
// Docs: docs/module-14-interview-challenges.md#challenge-2-jwt-security-audit
//
// This file contains exactly 5 security bugs. Find them all.
// For each bug: describe the vulnerability, the attack vector, and provide the fix.

import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

const SECRET = process.env.JWT_SECRET || 'supersecret';       // line 11

const users = new Map(); // email → { id, email, hash, role }

export async function register(email, password) {
  if (users.has(email)) throw new Error('Email already registered');

  const hash = await bcrypt.hash(password, 8);                // line 18
  const user = { id: crypto.randomUUID(), email, hash, role: 'member' };
  users.set(email, user);

  return { token: createToken(user) };
}

export function createToken(user) {
  return jwt.sign(                                             // line 26
    { sub: user.id, email: user.email, role: user.role },
    SECRET
  );
}

export async function login(email, password) {
  const user = users.get(email);
  if (!user) {                                                 // line 34
    throw new Error('Invalid email or password');
  }

  const valid = await bcrypt.compare(password, user.hash);
  if (!valid) throw new Error('Invalid email or password');

  return { token: createToken(user) };
}

export function verifyToken(token) {
  return jwt.verify(token, SECRET);                           // line 44
}

export async function changePassword(userId, oldPassword, newPassword) {
  const user = [...users.values()].find(u => u.id === userId);
  if (!user) throw new Error('User not found');

  if (oldPassword === newPassword) {                          // line 51
    throw new Error('New password must differ from old');
  }

  const valid = await bcrypt.compare(oldPassword, user.hash);
  if (!valid) throw new Error('Wrong password');

  user.hash = await bcrypt.hash(newPassword, 8);
}
