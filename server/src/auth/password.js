// bcryptjs is a pure-JavaScript bcrypt: the same algorithm and hash format as the native
// "bcrypt" package, without a C++ build step (which often fails on Windows).
import bcrypt from 'bcryptjs';
import { config } from '../config.js';

export function hashPassword(plain) {
  return bcrypt.hash(plain, config.bcryptCost);
}

export function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

// When someone signs in with an email that does not exist, we still run one bcrypt comparison
// against this throwaway hash. Otherwise "unknown email" would answer noticeably faster than
// "wrong password", and the response time would reveal which emails have accounts.
let dummyHashPromise;
export function dummyPasswordHash() {
  dummyHashPromise ??= bcrypt.hash('not-a-real-password', config.bcryptCost);
  return dummyHashPromise;
}
