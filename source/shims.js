import { sha256 } from "@noble/hashes/sha2.js"; import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
export const createHash = () => { const h = sha256.create(); return { update(x) { h.update(typeof x === "string" ? utf8ToBytes(x) : x); return this; }, digest() { return bytesToHex(h.digest()); } }; };
